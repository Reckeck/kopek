//! File-level code of the v2 archive container (the pure format is in
//! `kopek_crypto::archive`): create, open, read. Nothing calls it from the app
//! yet.
//!
//! Where it lives: the format crate has no file I/O, so the file-level
//! `Archive` sits here in `kopek-vault` next to `vault_io`, as the spec's
//! "Interfaces" place it, behind the [`ArchiveIo`] seam so the crash tests can
//! put a fault-injecting file in its place.
//!
//! Errors (OQ-A7, fixed here): a wrong password, a damaged slot region or any
//! tampered frame is `Error::Secret`; a file of another version or with unknown
//! flags is `Error::Unsupported`; an archive whose keys opened but that has no
//! valid INDEX anywhere is `Error::Deserialize` (the existing corruption class,
//! no new public variant).

mod compact;
mod entry_read;
mod file_id;
mod image;
pub mod io;
mod locate;
mod recover;
mod rewrite;
mod sealing;
mod stage;
mod write;
mod write_mode;

#[cfg(test)]
mod commit_tests;
#[cfg(test)]
mod compact_tests;
#[cfg(test)]
pub mod fault;
#[cfg(test)]
mod fuzz_tests;
#[cfg(test)]
mod limit_tests;
#[cfg(test)]
mod locate_tests;
#[cfg(test)]
mod parts_tests;
#[cfg(test)]
mod recover_tests;
#[cfg(test)]
mod rewrite_tests;
#[cfg(test)]
mod secrets_tests;
#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;

use std::collections::BTreeMap;
use std::fs::File;
use std::path::{Path, PathBuf};

use zeroize::Zeroizing;

use self::image::NewArchive;
use self::io::ArchiveIo;
use self::locate::{Located, locate_index};
use self::sealing::Sealing;
use self::stage::Pending;
pub use self::write::{CommitInfo, Stats};
pub use self::write_mode::WriteMode;
use crate::vault_io::local::{atomic_write_with, replace_with, sweep_leftovers};
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    ArchiveHeader, ArchiveKeys, EntryInfo, HEADER_LEN, Index, SLOT_LEN, SLOTS_OFFSET,
    check_entry_id, open_slots,
};
use kopek_crypto::derive_key;
use kopek_crypto::kdf_profile::KdfParams;

/// What unlocks an archive: a password, or nothing (a KDF_NONE archive).
#[derive(Clone, Copy)]
pub enum Creds<'a> {
    Password(&'a [u8]),
    None,
}

impl std::fmt::Debug for Creds<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Password(_) => f.write_str("Creds::Password(…)"),
            Self::None => f.write_str("Creds::None"),
        }
    }
}

impl Creds<'_> {
    fn password(&self) -> Option<&[u8]> {
        match self {
            Self::Password(password) => Some(password),
            Self::None => None,
        }
    }
}

/// How an archive is opened. `Write` is for the holder of the vault's lock
/// only: it may truncate a garbage tail (after saving it) and commit.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OpenMode {
    ReadOnly,
    Write,
}

/// An open archive: the committed state, plus the changes staged for the next
/// commit.
pub struct Archive<I: ArchiveIo = File> {
    io: I,
    header: ArchiveHeader,
    header_bytes: [u8; HEADER_LEN],
    sealing: Sealing,
    index: Index,
    committed_len: u64,
    /// Where the newest INDEX frame starts.
    index_offset: u64,
    /// Where the frames start (after the slot region).
    frames_start: u64,
    mode: OpenMode,
    pending: BTreeMap<String, Pending>,
    /// The lowest generation a commit may still use: attempts that failed after
    /// reaching the file have used the ones below.
    generation_floor: u64,
    /// The file's path, when it has one (compaction replaces it).
    path: Option<PathBuf>,
    write_mode: WriteMode,
    /// The largest payload one frame takes; above it `put` makes parts.
    single_payload_max: usize,
    /// How a `Rewrite` commit is done; only a real file has one.
    rewriter: Option<fn(&mut Self) -> Result<CommitInfo>>,
}

/// Only the shape of the archive: no key, no staged payload, no entry id.
impl<I: ArchiveIo> std::fmt::Debug for Archive<I> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Archive")
            .field("mode", &self.mode)
            .field("generation", &self.index.generation)
            .field("entries", &self.index.entries.len())
            .field("pending", &self.pending.len())
            .finish_non_exhaustive()
    }
}

/// Which tag the compaction temp files carry (`.<name>.compact.<pid>.<rand>.tmp`).
const COMPACT_TAG: &str = ".compact.";

impl Archive<File> {
    /// Writes a new archive to `path` (temp file, fsync, rename) and opens it
    /// for writing. Refuses an existing file. `kdf` is ignored without a
    /// password; `doc_schema` is the caller's opaque schema number.
    pub fn create(path: &Path, creds: Creds<'_>, kdf: KdfParams, doc_schema: u32) -> Result<Self> {
        Self::create_replacing(path, creds, kdf, doc_schema, replace_with)
    }

    /// [`Archive::create`] with `replace(tmp, path)` as the rename that
    /// publishes the file (the crash tests stop it).
    pub(super) fn create_replacing(
        path: &Path,
        creds: Creds<'_>,
        kdf: KdfParams,
        doc_schema: u32,
        replace: impl FnOnce(&Path, &Path) -> Result<()>,
    ) -> Result<Self> {
        if path.exists() {
            return Err(Error::AlreadyExists(path.display().to_string()));
        }
        let new = image::build(creds.password(), kdf, doc_schema)?;
        atomic_write_with(path, &new.bytes, replace)?;
        let file = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(path)?;
        let mut archive = Self::from_new(file, new);
        archive.path = Some(path.to_owned());
        archive.rewriter = Some(Self::commit_rewriting);
        archive.write_mode = write_mode::probe_write_mode(&mut archive.io)?;
        Ok(archive)
    }

    /// Opens the committed state of the archive at `path`. `ReadOnly` opens the
    /// file read-only at the OS level and never writes. `Write` also sweeps
    /// compaction leftovers and, when bytes follow the committed end, copies
    /// them to `<vault>.recovered` and truncates (OQ-A8).
    pub fn open(path: &Path, creds: Creds<'_>, mode: OpenMode) -> Result<Self> {
        let mut options = std::fs::OpenOptions::new();
        options.read(true).write(mode == OpenMode::Write);
        let file = options.open(path).map_err(|err| {
            if err.kind() == std::io::ErrorKind::NotFound {
                Error::NotFound(path.display().to_string())
            } else {
                Error::Io(err.to_string())
            }
        })?;
        let mut archive = match mode {
            OpenMode::ReadOnly => Self::open_io(file, creds)?,
            OpenMode::Write => {
                sweep_leftovers(path, COMPACT_TAG);
                Self::open_write_io(file, creds, |io, from, to| {
                    recover::save_tail(io, path, from, to)
                })?
            }
        };
        archive.path = Some(path.to_owned());
        archive.rewriter = Some(Self::commit_rewriting);
        Ok(archive)
    }
}

impl<I: ArchiveIo> Archive<I> {
    /// [`Archive::open`] read-only on any file: header, slots, then the INDEX
    /// (the last FOOTER, or the newest valid one found by scanning backwards).
    pub fn open_io(io: I, creds: Creds<'_>) -> Result<Self> {
        let file_len = io.file_len()?;
        if file_len < HEADER_LEN as u64 {
            return Err(Error::Unsupported);
        }
        let mut head = [0u8; HEADER_LEN];
        io.read_at(&mut head, 0)?;
        let header = ArchiveHeader::parse(&head)?;
        let (sealing, frames_start) = unlock(&io, &header, creds, file_len)?;
        let located = locate_index(&io, &header.bytes(), &sealing, frames_start)?;
        Ok(Self::from_parts(io, header, sealing, frames_start, located))
    }

    fn from_parts(
        io: I,
        header: ArchiveHeader,
        sealing: Sealing,
        frames_start: u64,
        located: Located,
    ) -> Self {
        Self {
            header_bytes: header.bytes(),
            io,
            header,
            sealing,
            index: located.index,
            committed_len: located.committed_len,
            index_offset: located.index_offset,
            frames_start,
            mode: OpenMode::ReadOnly,
            pending: BTreeMap::new(),
            generation_floor: 0,
            path: None,
            write_mode: WriteMode::Append,
            single_payload_max: stage::MAX_SINGLE_PAYLOAD,
            rewriter: None,
        }
    }

    /// A just-built archive whose bytes are already in `io`, open for writing.
    fn from_new(io: I, new: NewArchive) -> Self {
        let located = Located {
            committed_len: new.bytes.len() as u64,
            index_offset: new.index_offset,
            index: new.index,
        };
        let mut archive = Self::from_parts(io, new.header, new.sealing, new.frames_start, located);
        archive.mode = OpenMode::Write;
        archive
    }

    /// The payload of entry `id`, or `None` when the archive has no such entry.
    /// Reads exactly one frame and verifies it.
    pub fn get(&self, id: &str) -> Result<Option<Zeroizing<Vec<u8>>>> {
        check_entry_id(id)?;
        let Some(info) = self.index.entries.get(id) else {
            return Ok(None);
        };
        self.entry_payload(&self.io, id, info, self.committed_len)
            .map(Some)
    }

    /// The committed entries by id.
    pub fn entries(&self) -> impl Iterator<Item = (&str, &EntryInfo)> {
        self.index
            .entries
            .iter()
            .map(|(id, info)| (id.as_str(), info))
    }

    /// How commits are written (probed when the archive was opened for writing).
    pub fn write_mode(&self) -> WriteMode {
        self.write_mode
    }

    pub fn generation(&self) -> u64 {
        self.index.generation
    }

    pub fn doc_schema(&self) -> u32 {
        self.index.doc_schema
    }

    pub fn file_id(&self) -> [u8; 16] {
        self.header.file_id
    }

    /// Bytes `[0, committed_len)` are a consistent archive (a mirror copies that much).
    pub fn committed_len(&self) -> u64 {
        self.committed_len
    }
}

/// The sealing of `header`'s archive and where its frames start. A password
/// for a plain archive is `Unsupported`; none for an encrypted one, a wrong
/// one and a damaged slot region are all `Secret` (no oracle).
fn unlock<I: ArchiveIo>(
    io: &I,
    header: &ArchiveHeader,
    creds: Creds<'_>,
    file_len: u64,
) -> Result<(Sealing, u64)> {
    match (header.is_plain(), creds.password()) {
        (true, None) => Ok((Sealing::Plain, SLOTS_OFFSET)),
        (true, Some(_)) => Err(Error::Unsupported),
        (false, None) => Err(Error::Secret),
        (false, Some(password)) => {
            let region_len = usize::from(header.slot_count) * SLOT_LEN;
            let frames_start = SLOTS_OFFSET + region_len as u64;
            if file_len < frames_start {
                return Err(Error::Secret);
            }
            let mut region = vec![0u8; region_len];
            io.read_at(&mut region, SLOTS_OFFSET)?;
            let kek = Zeroizing::new(derive_key(password, &header.salt, &header.kdf)?);
            let dek = open_slots(&kek, header, &region)?;
            Ok((
                Sealing::Encrypted(ArchiveKeys::from_dek(&dek)?),
                frames_start,
            ))
        }
    }
}
