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

/// Appends one byte, forces it out and truncates it back. A refusal that
/// means "this file does not do that" (`ENOSYS` and `EOPNOTSUPP` read as
/// `Unsupported`, `EPERM` as `PermissionDenied`) picks `Rewrite`; any other
/// failure is a real I/O error. A crash in the middle leaves one stray byte
/// after the committed end, which the next write open cuts like any torn tail.
pub(super) fn probe_write_mode<I: ArchiveIo>(io: &mut I) -> Result<WriteMode> {
    match try_append_and_truncate(io) {
        Ok(()) => Ok(WriteMode::Append),
        Err(err)
            if matches!(
                err.kind(),
                ErrorKind::Unsupported | ErrorKind::PermissionDenied
            ) =>
        {
            Ok(WriteMode::Rewrite)
        }
        Err(err) => Err(Error::Io(err.to_string())),
    }
}

fn try_append_and_truncate<I: ArchiveIo>(io: &mut I) -> std::io::Result<()> {
    let len = io.file_len()?;
    io.write_at(&[0], len)?;
    io.sync()?;
    io.set_len(len)?;
    io.sync()
}
