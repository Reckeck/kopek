//! Committing staged changes: in `Append` mode the new frames are appended after
//! the file's end, forced out, and only then the INDEX frame and FOOTER that
//! make them the committed state (D7). A crash before the FOOTER is whole
//! leaves the old state; the stray frames are garbage that compaction or the
//! next write-mode open removes. `Rewrite` mode (D8, `rewrite.rs`) writes the
//! whole archive anew instead.

use super::Archive;
use super::image::commit_tail;
use super::io::ArchiveIo;
use super::stage::live_bytes;
use super::write_mode::WriteMode;
use kopek_base::{Error, Result};

/// What a commit did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CommitInfo {
    pub generation: u64,
    pub committed_len: u64,
    /// Entry frames written (0: nothing changed, nothing written).
    pub frames_written: usize,
}

/// Sizes of the committed state.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stats {
    pub live_bytes: u64,
    pub garbage_bytes: u64,
    pub generation: u64,
    pub committed_len: u64,
}

impl<I: ArchiveIo> Archive<I> {
    pub fn stats(&self) -> Stats {
        Stats {
            live_bytes: self.index.live_bytes,
            garbage_bytes: self.index.garbage_bytes,
            generation: self.index.generation,
            committed_len: self.committed_len,
        }
    }

    /// Makes the staged changes the committed state, the way the write mode
    /// says. On an error nothing is committed and the changes stay staged for
    /// a retry; the seq and generation numbers an attempt that reached the file
    /// used are never issued again.
    pub fn commit(&mut self) -> Result<CommitInfo> {
        match (self.write_mode, self.rewriter) {
            (WriteMode::Append, _) => self.commit_in_place(),
            (WriteMode::Rewrite, Some(rewrite)) => rewrite(self),
            (WriteMode::Rewrite, None) => Err(Error::Unsupported),
        }
    }

    /// Writes the staged frames, forces them out, then writes the INDEX frame
    /// and FOOTER and forces those out. Every frame is sealed and size-checked
    /// before the first write.
    pub(super) fn commit_in_place(&mut self) -> Result<CommitInfo> {
        self.require_write_mode()?;
        let mut next = self.index.clone();
        let mut staged = self.seal_pending(&mut next)?;
        if !staged.changed {
            self.pending.clear();
            return Ok(self.commit_info(0));
        }
        let mut cursor = self.io.file_len()?;
        let mut frames_written = 0;
        for sealed in &mut staged.sealed {
            sealed.place(&mut cursor);
            frames_written += sealed.frames.len();
            next.entries.insert(sealed.id.clone(), sealed.info.clone());
        }
        next.prev_index = self.index_offset;
        next.generation = self.next_generation()?;
        next.live_bytes = live_bytes(&next);
        next.garbage_bytes = (cursor - self.frames_start).saturating_sub(next.live_bytes);
        let tail = commit_tail(&self.header_bytes, &self.sealing, &next, cursor)?;
        self.burn_numbers(next.next_seq, next.generation)?;
        for sealed in &staged.sealed {
            for (offset, frame) in sealed.placed() {
                self.io.write_at(frame, offset)?;
            }
        }
        if frames_written > 0 {
            self.io.sync()?;
        }
        self.io.write_at(&tail, cursor)?;
        self.io.sync()?;
        self.index = next;
        self.index_offset = cursor;
        self.committed_len = cursor + tail.len() as u64;
        self.pending.clear();
        Ok(self.commit_info(frames_written))
    }

    /// The generation the next commit or compaction writes: never one an
    /// earlier attempt may have put in the file.
    pub(super) fn next_generation(&self) -> Result<u64> {
        Ok(self.index.next_generation()?.max(self.generation_floor))
    }

    /// Called before the first write of an attempt: `next_seq` and `generation`
    /// may be on the disk from now on, so a retry starts above them.
    pub(super) fn burn_numbers(&mut self, next_seq: u64, generation: u64) -> Result<()> {
        self.generation_floor = generation
            .checked_add(1)
            .ok_or_else(|| Error::InvalidInput("generation overflow".into()))?;
        self.index.next_seq = self.index.next_seq.max(next_seq);
        Ok(())
    }

    pub(super) fn commit_info(&self, frames_written: usize) -> CommitInfo {
        CommitInfo {
            generation: self.index.generation,
            committed_len: self.committed_len,
            frames_written,
        }
    }
}
