//! Write-mode open: bytes after the committed end are saved to a side file,
//! then cut off (OQ-A8). A corrupt newest INDEX makes the reader fall back to
//! an older generation, and the newer frames behind it may still be wanted.

use std::fs::OpenOptions;
use std::io::Write;
use std::path::{Path, PathBuf};

use super::io::ArchiveIo;
use super::write_mode::{WriteMode, probe_write_mode, refuses_in_place};
use super::{Archive, Creds, OpenMode};
use crate::vault_io::local::sync_parent_dir;
use kopek_base::{Error, Result};

/// Smaller than one frame (length field + nonce): the torn remainder of a
/// failed commit, not worth keeping.
const MIN_KEPT_TAIL: u64 = 28;
const CHUNK: u64 = 1 << 20;

impl<I: ArchiveIo> Archive<I> {
    /// [`Archive::open`] with `OpenMode::Write` on any file. `save_tail(io,
    /// from, to)` keeps the bytes `[from, to)` somewhere safe; when it fails
    /// the truncation is skipped and the open goes on (the garbage stays).
    pub fn open_write_io(
        io: I,
        creds: Creds<'_>,
        save_tail: impl FnOnce(&I, u64, u64) -> Result<()>,
    ) -> Result<Self> {
        let mut archive = Self::open_io(io, creds)?;
        archive.mode = OpenMode::Write;
        archive.write_mode = if archive.drop_tail(save_tail)? {
            WriteMode::Rewrite
        } else {
            probe_write_mode(&mut archive.io)?
        };
        Ok(archive)
    }

    /// Saves and cuts the bytes after the committed end. `true` when the file
    /// refused the cut as one that cannot be changed in place (no probe needed).
    fn drop_tail(&mut self, save_tail: impl FnOnce(&I, u64, u64) -> Result<()>) -> Result<bool> {
        let file_len = self.io.file_len()?;
        if file_len <= self.committed_len {
            return Ok(false);
        }
        let worth_keeping = file_len - self.committed_len >= MIN_KEPT_TAIL
            && !is_blank(&self.io, self.committed_len, file_len)?;
        if worth_keeping && save_tail(&self.io, self.committed_len, file_len).is_err() {
            return Ok(false);
        }
        // A failed cut leaves the garbage; the next commit appends after it.
        match self.io.set_len(self.committed_len) {
            Ok(()) => {
                let _ = self.io.sync();
                Ok(false)
            }
            Err(err) => Ok(refuses_in_place(&err)),
        }
    }
}

fn is_blank<I: ArchiveIo>(io: &I, from: u64, to: u64) -> Result<bool> {
    for_each_chunk(io, from, to, |chunk| {
        Ok(chunk.iter().all(|byte| *byte == 0))
    })
}

/// Feeds `[from, to)` to `each` in chunks until it says `false`; whether it
/// never did.
fn for_each_chunk<I: ArchiveIo>(
    io: &I,
    from: u64,
    to: u64,
    mut each: impl FnMut(&[u8]) -> Result<bool>,
) -> Result<bool> {
    let mut at = from;
    while at < to {
        let len = (to - at).min(CHUNK);
        let mut chunk = vec![0u8; usize::try_from(len).map_err(|_| Error::Secret)?];
        io.read_at(&mut chunk, at)?;
        if !each(&chunk)? {
            return Ok(false);
        }
        at += len;
    }
    Ok(true)
}

/// `<vault>.recovered`, or `.recovered.1`, `.recovered.2` ... when taken.
fn side_path(vault: &Path, number: u32) -> PathBuf {
    let mut name = vault.file_name().unwrap_or_default().to_os_string();
    name.push(".recovered");
    if number > 0 {
        name.push(format!(".{number}"));
    }
    vault.with_file_name(name)
}

/// Copies `[from, to)` of `io` to a side file next to `vault` that did not
/// exist before (`create_new`), and forces it out. A failed copy removes it.
pub(super) fn save_tail<I: ArchiveIo>(io: &I, vault: &Path, from: u64, to: u64) -> Result<()> {
    let (path, mut file) = (0u32..1000)
        .find_map(|number| {
            let path = side_path(vault, number);
            match OpenOptions::new().write(true).create_new(true).open(&path) {
                Ok(file) => Some(Ok((path, file))),
                Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => None,
                Err(err) => Some(Err(Error::from(err))),
            }
        })
        .unwrap_or_else(|| Err(Error::Io("too many .recovered files".into())))?;
    let copied = for_each_chunk(io, from, to, |chunk| {
        Ok(file.write_all(chunk).map(|()| true)?)
    })
    .and_then(|_| file.sync_all().map_err(Error::from));
    if copied.is_ok() {
        sync_parent_dir(&path);
    }
    if copied.is_err() {
        drop(file);
        let _ = std::fs::remove_file(&path);
    }
    copied
}
