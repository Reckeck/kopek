//! How the writer puts a commit into the file (D8). In-place append plus
//! `ftruncate` is what the format is built for; the Flatpak document portal
//! (a FUSE file) was not checked to allow it, so a write open probes it once
//! and falls back to rewriting the whole archive through temp + rename, the
//! path that is known to work there. The format is the same either way.

use std::io::ErrorKind;

use super::io::ArchiveIo;
use kopek_base::{Error, Result};

/// The write strategy of an open archive.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WriteMode {
    /// Frames are appended after the committed end; garbage is cut in place.
    Append,
    /// Every commit writes the whole archive to a temp file and renames it.
    Rewrite,
}

/// Appends one byte, forces it out and truncates it back. A refusal of the
/// append that means "this file does not do that" (`ENOSYS` and `EOPNOTSUPP`
/// read as `Unsupported`, `EPERM` and `EACCES` as `PermissionDenied`) picks
/// `Rewrite`; any other failure of it (a full disk, `ENOSPC`/`EDQUOT`, refuses
/// a write open) is a real I/O error. A file that grows but cannot be cut back
/// also picks `Rewrite`: the stray byte is gone with the first rewrite commit.
/// A crash in the middle leaves one stray byte after the committed end, which
/// the next write open cuts like any torn tail.
pub(super) fn probe_write_mode<I: ArchiveIo>(io: &mut I) -> Result<WriteMode> {
    let len = io.file_len()?;
    match append_one_byte(io, len) {
        Ok(()) => {}
        Err(err) if refuses_in_place(&err) => return Ok(WriteMode::Rewrite),
        Err(err) => return Err(Error::Io(err.to_string())),
    }
    match io.set_len(len).and_then(|()| io.sync()) {
        Ok(()) => Ok(WriteMode::Append),
        Err(_) => Ok(WriteMode::Rewrite),
    }
}

/// The error says the file does not do in-place changes at all.
pub(super) fn refuses_in_place(err: &std::io::Error) -> bool {
    matches!(
        err.kind(),
        ErrorKind::Unsupported | ErrorKind::PermissionDenied
    )
}

fn append_one_byte<I: ArchiveIo>(io: &mut I, len: u64) -> std::io::Result<()> {
    io.write_at(&[0], len)?;
    io.sync()
}
