//! The instance lock of a vault: an OS advisory lock on the sidecar
//! `<vault>.lock`. This file is the only place that opens that path.

use std::collections::BTreeMap;
use std::fs::{File, OpenOptions, TryLockError};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError, Weak};

use kopek_base::{Error, Result};

use super::local::is_unsupported_call;

/// Which backend guards the vault, best first.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LockMode {
    /// `flock(2)` on Unix, `LockFileEx` on Windows.
    Flock,
    /// A whole-file POSIX record lock (`fcntl F_SETLK`), where `flock` is not implemented.
    RecordLock,
    /// The file system has no usable lock: nothing is held.
    Unguarded,
}

/// Keeps a vault open in one app instance at a time.
///
/// The OS releases the lock when the process ends, so a crash leaves nothing
/// stale and the file content is never read. The owning process may open the
/// vault again (re-unlock, tests); the lock is released when the last handle
/// is dropped.
#[derive(Debug)]
pub struct VaultLock {
    _held: Option<Arc<LockedFile>>,
    mode: LockMode,
}

/// The open lock file. Closing it is not enough to release a `flock`: a child process
/// that is being started holds a copy of the descriptor until its `exec`, and the lock
/// lives as long as any copy. Unlocking releases it for all of them at once.
#[derive(Debug)]
struct LockedFile(File);

impl Drop for LockedFile {
    fn drop(&mut self) {
        // Where `flock` is missing this fails, and closing the file drops the record lock.
        let _ = self.0.unlock();
    }
}

struct HeldEntry {
    file: Weak<LockedFile>,
    mode: LockMode,
}

/// The locks this process holds, so it can share one instead of locking the
/// same file twice (two open file descriptions of one file exclude each other,
/// and POSIX record locks do not exclude two threads of one process at all).
static HELD: Mutex<BTreeMap<PathBuf, HeldEntry>> = Mutex::new(BTreeMap::new());

/// What follows the vault's file name in the name of its lock file.
pub const LOCK_SUFFIX: &str = ".lock";

/// The key of a lock file in [`HELD`]: its directory made canonical, so two
/// spellings of one path share a lock. The raw path when that fails.
fn held_key(lock_file: &Path) -> PathBuf {
    let Some(name) = lock_file.file_name() else {
        return lock_file.to_path_buf();
    };
    let parent = match lock_file.parent() {
        Some(dir) if !dir.as_os_str().is_empty() => dir,
        _ => Path::new("."),
    };
    std::fs::canonicalize(parent).map_or_else(|_| lock_file.to_path_buf(), |dir| dir.join(name))
}

/// What taking the lock came to.
#[derive(Debug, PartialEq, Eq)]
enum LockOutcome {
    Held,
    Busy,
    /// The filesystem has no locks at all (`ENOSYS`, `EOPNOTSUPP`).
    Unsupported,
    Failed(String),
}

fn lock_outcome(result: std::result::Result<(), TryLockError>) -> LockOutcome {
    match result {
        Ok(()) => LockOutcome::Held,
        Err(TryLockError::WouldBlock) => LockOutcome::Busy,
        Err(TryLockError::Error(err)) => {
            if is_unsupported_call(&err) {
                LockOutcome::Unsupported
            } else {
                LockOutcome::Failed(err.to_string())
            }
        }
    }
}

/// A whole-file POSIX record lock (`fcntl F_SETLK`), the fallback where `flock` is not implemented.
#[cfg(unix)]
fn lock_outcome_of_record_lock(file: &File) -> LockOutcome {
    use rustix::fs::{FlockOperation, fcntl_lock};
    use rustix::io::Errno;
    match fcntl_lock(file, FlockOperation::NonBlockingLockExclusive) {
        Ok(()) => LockOutcome::Held,
        Err(Errno::AGAIN | Errno::ACCESS) => LockOutcome::Busy,
        Err(errno) => {
            let err = std::io::Error::from(errno);
            if is_unsupported_call(&err) {
                LockOutcome::Unsupported
            } else {
                LockOutcome::Failed(err.to_string())
            }
        }
    }
}

#[cfg(not(unix))]
fn lock_outcome_of_record_lock(_file: &File) -> LockOutcome {
    LockOutcome::Unsupported
}

/// The backend ladder: `flock` (skipped when `start` is below it), then the
/// record lock, then unguarded. `Busy` anywhere is the one refusal.
fn climb(
    vault: &Path,
    start: LockMode,
    flock: impl FnOnce() -> LockOutcome,
    record: impl FnOnce() -> LockOutcome,
) -> Result<LockMode> {
    let busy = || Error::VaultBusy(vault.display().to_string());
    let outcome_flock = match start {
        LockMode::Flock => flock(),
        _ => LockOutcome::Unsupported,
    };
    match outcome_flock {
        LockOutcome::Held => Ok(LockMode::Flock),
        LockOutcome::Busy => Err(busy()),
        LockOutcome::Failed(message) => Err(Error::Io(message)),
        // No flock here (the Flatpak document portal): a POSIX record lock does the same
        // job; where that is missing too the vault opens unguarded rather than not at all.
        LockOutcome::Unsupported => match record() {
            LockOutcome::Held => Ok(LockMode::RecordLock),
            LockOutcome::Busy => Err(busy()),
            LockOutcome::Unsupported => Ok(LockMode::Unguarded),
            LockOutcome::Failed(message) => Err(Error::Io(message)),
        },
    }
}

impl VaultLock {
    /// A lock that holds nothing: for a sandbox copy of a vault that never
    /// touches the file.
    pub fn detached() -> Self {
        Self {
            _held: None,
            mode: LockMode::Unguarded,
        }
    }

    /// The backend that guards this vault.
    pub fn mode(&self) -> LockMode {
        self.mode
    }

    /// Takes the lock of `vault` or fails with `Error::VaultBusy`.
    pub fn acquire(vault: &Path) -> Result<Self> {
        Self::acquire_from(vault, LockMode::Flock)
    }

    /// [`acquire`](Self::acquire) starting the ladder at `start`: a lower
    /// backend can be forced (tests, and file systems known to lack `flock`).
    pub(crate) fn acquire_from(vault: &Path, start: LockMode) -> Result<Self> {
        if start == LockMode::Unguarded {
            return Ok(Self::detached());
        }
        let mut name = vault.file_name().unwrap_or_default().to_os_string();
        name.push(LOCK_SUFFIX);
        let path = vault.with_file_name(name);
        let key = held_key(&path);
        let mut held = HELD.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some((shared, mode)) = held
            .get(&key)
            .and_then(|entry| Some((entry.file.upgrade()?, entry.mode)))
        {
            return Ok(Self {
                _held: Some(shared),
                mode,
            });
        }
        let file = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(&path)
            .map_err(|err| Error::Io(err.to_string()))?;
        // The record lock is dropped when any descriptor of the file closes in this
        // process: the lock file is opened nowhere else, and `HELD` keeps this one.
        let mode = climb(
            vault,
            start,
            || lock_outcome(file.try_lock()),
            || lock_outcome_of_record_lock(&file),
        )?;
        if mode == LockMode::Unguarded {
            return Ok(Self::detached());
        }
        let file = Arc::new(LockedFile(file));
        held.retain(|_, entry| entry.file.strong_count() > 0);
        held.insert(
            key,
            HeldEntry {
                file: Arc::downgrade(&file),
                mode,
            },
        );
        Ok(Self {
            _held: Some(file),
            mode,
        })
    }
}

#[cfg(test)]
mod tests;
