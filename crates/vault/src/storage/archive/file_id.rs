//! Which file a handle or a path is: device and inode on Unix. Compaction
//! uses it to be sure the temp file it renames over the vault is the one it
//! wrote and verified, not something put at that path in between.

use std::fs::File;
use std::path::Path;

/// The identity of a file; where the platform gives none, every file is the
/// same one (the check passes).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct FileId(Option<(u64, u64)>);

impl FileId {
    pub(super) fn of_handle(file: &File) -> std::io::Result<Self> {
        file.metadata().map(|meta| Self::of_metadata(&meta))
    }

    /// The file at `path` itself: a symlink is not followed.
    pub(super) fn of_path(path: &Path) -> std::io::Result<Self> {
        std::fs::symlink_metadata(path).map(|meta| Self::of_metadata(&meta))
    }

    #[cfg(unix)]
    fn of_metadata(meta: &std::fs::Metadata) -> Self {
        use std::os::unix::fs::MetadataExt;
        Self(Some((meta.dev(), meta.ino())))
    }

    #[cfg(not(unix))]
    fn of_metadata(_meta: &std::fs::Metadata) -> Self {
        Self(None)
    }
}
