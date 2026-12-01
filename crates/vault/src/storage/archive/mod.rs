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

mod image;
pub mod io;
mod locate;
mod sealing;

#[cfg(test)]
pub mod fault;
#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;

use std::fs::File;
use std::path::Path;

use zeroize::Zeroizing;

use self::io::ArchiveIo;
use self::locate::{locate_index, read_frame};
use self::sealing::Sealing;
use crate::vault_io::local::atomic_write;
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    ArchiveHeader, ArchiveKeys, EntryInfo, FrameAad, HEADER_LEN, Index, KeyClass, SLOT_LEN,
    SLOTS_OFFSET, check_entry_id, open_slots,
};
use kopek_crypto::derive_key;
use kopek_crypto::kdf_profile::KdfParams;

/// What unlocks an archive: a password, or nothing (a KDF_NONE archive).
#[derive(Clone, Copy)]
pub enum Creds<'a> {
    Password(&'a [u8]),
    None,
}

impl Creds<'_> {
    fn password(&self) -> Option<&[u8]> {
        match self {
            Self::Password(password) => Some(password),
            Self::None => None,
        }
    }
}

/// An open archive: the committed state read at open time.
pub struct Archive<I: ArchiveIo = File> {
    io: I,
    header: ArchiveHeader,
    header_bytes: [u8; HEADER_LEN],
    sealing: Sealing,
    index: Index,
    committed_len: u64,
}

impl Archive<File> {
    /// Writes a new archive to `path` (temp file, fsync, rename) and opens it.
    /// Refuses an existing file. `kdf` is ignored without a password.
    pub fn create(path: &Path, creds: Creds<'_>, kdf: KdfParams) -> Result<Self> {
        if path.exists() {
            return Err(Error::AlreadyExists(path.display().to_string()));
        }
        let new = image::build(creds.password(), kdf)?;
        atomic_write(path, &new.bytes)?;
        let file = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(path)?;
        Ok(Self::from_parts(
            file,
            new.header,
            new.sealing,
            new.index,
            new.bytes.len() as u64,
        ))
    }

    /// Opens the committed state of the archive at `path`; never writes.
    pub fn open(path: &Path, creds: Creds<'_>) -> Result<Self> {
        let file = File::open(path).map_err(|err| {
            if err.kind() == std::io::ErrorKind::NotFound {
                Error::NotFound(path.display().to_string())
            } else {
                Error::Io(err.to_string())
            }
        })?;
        Self::open_io(file, creds)
    }
}

impl<I: ArchiveIo> Archive<I> {
    /// [`Archive::open`] on any file: header, slots, then the INDEX (the last
    /// FOOTER, or the newest valid one found by scanning backwards).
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
        Ok(Self::from_parts(
            io,
            header,
            sealing,
            located.index,
            located.committed_len,
        ))
    }

    fn from_parts(
        io: I,
        header: ArchiveHeader,
        sealing: Sealing,
        index: Index,
        committed_len: u64,
    ) -> Self {
        Self {
            header_bytes: header.bytes(),
            io,
            header,
            sealing,
            index,
            committed_len,
        }
    }

    /// The payload of entry `id`, or `None` when the archive has no such entry.
    /// Reads exactly one frame and verifies it.
    pub fn get(&self, id: &str) -> Result<Option<Vec<u8>>> {
        check_entry_id(id)?;
        let Some(info) = self.index.entries.get(id) else {
            return Ok(None);
        };
        if !info.parts.is_empty() {
            return Err(Error::Unsupported);
        }
        let frame = read_frame(&self.io, info.offset, info.len, self.committed_len)?;
        let aad = FrameAad {
            header: &self.header_bytes,
            seq: info.seq,
            id,
        };
        let raw_len = usize::try_from(info.raw_len).map_err(|_| Error::Secret)?;
        self.sealing
            .open(&KeyClass::Entry, &aad, &frame, raw_len)
            .map(Some)
    }

    /// The committed entries by id.
    pub fn entries(&self) -> impl Iterator<Item = (&str, &EntryInfo)> {
        self.index
            .entries
            .iter()
            .map(|(id, info)| (id.as_str(), info))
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
