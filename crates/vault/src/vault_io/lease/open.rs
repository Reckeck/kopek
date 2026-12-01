//! Opening the vault file for the lease: read+write when the medium allows,
//! read-only (and then strictly `pread`-only) when it does not.

use std::fs::OpenOptions;
use std::io;
use std::path::Path;

use super::claim::{LeaseFile, LeaseSettings, read_at};
use super::{LEASE_LEN, LEASE_OFFSET, LeaseRead, decode};

/// Why a vault can only be read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReadOnlyReason {
    /// The file or the medium refuses writes: nothing could ever be flushed.
    MediaReadOnly,
}

pub enum OpenedLease {
    /// Opened read+write: [`LeaseFile::acquire`] may follow.
    Writable(LeaseFile),
    ReadOnly(ReadOnlyReason),
}

/// `EROFS`, `EACCES`, `EPERM` and their kin: the open is refused, not broken.
fn refuses_writes(err: &io::Error) -> bool {
    err.kind() == io::ErrorKind::PermissionDenied
        || err.kind() == io::ErrorKind::ReadOnlyFilesystem
        || matches!(err.raw_os_error(), Some(1 | 13 | 30))
}

/// D10 step 3: a refused read+write open is read-only access, not an error.
pub fn open_for_write(path: &Path, settings: LeaseSettings) -> io::Result<OpenedLease> {
    match OpenOptions::new().read(true).write(true).open(path) {
        Ok(file) => Ok(OpenedLease::Writable(LeaseFile::new(file, settings))),
        Err(err) if refuses_writes(&err) => {
            Ok(OpenedLease::ReadOnly(ReadOnlyReason::MediaReadOnly))
        }
        Err(err) => Err(err),
    }
}

/// Reads the block of a vault through a read-only handle, to show who holds it.
pub fn peek(path: &Path) -> io::Result<LeaseRead> {
    let file = OpenOptions::new().read(true).open(path)?;
    let mut bytes = [0u8; LEASE_LEN];
    read_at(&file, &mut bytes, LEASE_OFFSET)?;
    Ok(decode(&bytes))
}

#[cfg(all(test, unix))]
mod tests;
