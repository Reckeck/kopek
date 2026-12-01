//! `Rewrite` mode (D8): a commit is a compaction that also carries the staged
//! changes: the live frames are copied, the new ones appended, the INDEX of the
//! next generation closes the temp file, which replaces the vault by rename.
//! Nothing is written in place, so nothing needs append or truncate.

use std::fs::{File, OpenOptions};

use super::io::ArchiveIo;
use super::{Archive, CommitInfo};
use kopek_base::Result;

impl Archive<File> {
    pub(super) fn commit_rewriting(&mut self) -> Result<CommitInfo> {
        self.commit_rewriting_with(|file| file)
    }

    /// [`Archive::commit_rewriting`] writing the temp file through `wrap` (the
    /// crash tests put a fault-injecting file there).
    pub(super) fn commit_rewriting_with<D: ArchiveIo>(
        &mut self,
        wrap: impl FnOnce(File) -> D,
    ) -> Result<CommitInfo> {
        self.require_write_mode()?;
        let mut next = self.index.clone();
        let mut staged = self.seal_pending(&mut next)?;
        if !staged.changed {
            self.pending.clear();
            return Ok(self.commit_info(0));
        }
        let frames_written = staged.sealed.iter().map(|sealed| sealed.frames.len()).sum();
        self.rewrite_file(next, &mut staged.sealed, wrap, |tmp| {
            OpenOptions::new().read(true).write(true).open(tmp)
        })?;
        self.pending.clear();
        Ok(self.commit_info(frames_written))
    }
}
