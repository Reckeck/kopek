//! Staging and committing changes: new frames are appended after the file's
//! end, forced out, and only then the INDEX frame and FOOTER that make them
//! the committed state (D7). A crash before the FOOTER is whole leaves the old
//! state; the stray frames are garbage that compaction or the next write-mode
//! open removes.

use zeroize::Zeroizing;

use super::image::commit_tail;
use super::io::ArchiveIo;
use super::{Archive, OpenMode};
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    Codec, EntryInfo, FrameAad, Index, KeyClass, MAX_FRAME_LEN, check_entry_id,
};

/// A change waiting for the next commit.
pub(super) enum Pending {
    Put {
        payload: Zeroizing<Vec<u8>>,
        codec: Codec,
    },
    Remove,
}

/// What a commit did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CommitInfo {
    pub generation: u64,
    pub committed_len: u64,
    /// Entry frames appended (0: nothing changed, nothing written).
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
    /// Stages `payload` as entry `id`; `codec` is the caller's compression hint.
    pub fn put(&mut self, id: &str, payload: &[u8], codec: Codec) -> Result<()> {
        self.require_write_mode()?;
        check_entry_id(id)?;
        if payload.len() > MAX_FRAME_LEN {
            return Err(Error::InvalidInput("entry too large".into()));
        }
        self.pending.insert(
            id.to_owned(),
            Pending::Put {
                payload: Zeroizing::new(payload.to_vec()),
                codec,
            },
        );
        Ok(())
    }

    /// Stages the removal of entry `id` (no tombstone: the next INDEX lacks it).
    pub fn remove(&mut self, id: &str) -> Result<()> {
        self.require_write_mode()?;
        check_entry_id(id)?;
        self.pending.insert(id.to_owned(), Pending::Remove);
        Ok(())
    }

    /// Whether staged changes wait for a commit.
    pub fn has_pending(&self) -> bool {
        !self.pending.is_empty()
    }

    pub fn stats(&self) -> Stats {
        Stats {
            live_bytes: self.index.live_bytes,
            garbage_bytes: self.index.garbage_bytes,
            generation: self.index.generation,
            committed_len: self.committed_len,
        }
    }

    /// Writes the staged frames, forces them out, then writes the INDEX frame
    /// and FOOTER and forces those out. On an error nothing is committed and
    /// the changes stay staged for a retry.
    pub fn commit(&mut self) -> Result<CommitInfo> {
        self.require_write_mode()?;
        let mut next = self.index.clone();
        let mut cursor = self.io.file_len()?;
        let mut frames_written = 0;
        let mut changed = false;
        for (id, change) in &self.pending {
            match change {
                Pending::Remove => changed |= next.entries.remove(id).is_some(),
                Pending::Put { payload, codec } => {
                    let seq = next.allocate_seq()?;
                    let aad = FrameAad {
                        header: &self.header_bytes,
                        seq,
                        id,
                    };
                    let frame = self.sealing.seal(&KeyClass::Entry, &aad, *codec, payload)?;
                    self.io.write_at(&frame, cursor)?;
                    next.entries.insert(
                        id.clone(),
                        EntryInfo {
                            seq,
                            offset: cursor,
                            len: u32::try_from(frame.len())
                                .map_err(|_| Error::InvalidInput("frame too large".into()))?,
                            raw_len: payload.len() as u64,
                            codec: *codec,
                            parts: Vec::new(),
                        },
                    );
                    cursor += frame.len() as u64;
                    frames_written += 1;
                    changed = true;
                }
            }
        }
        if !changed {
            self.pending.clear();
            return Ok(self.commit_info(0));
        }
        if frames_written > 0 {
            self.io.sync()?;
        }
        next.prev_index = self.index_offset;
        next.generation = self.index.next_generation()?;
        next.live_bytes = live_bytes(&next);
        next.garbage_bytes = (cursor - self.frames_start).saturating_sub(next.live_bytes);
        let tail = commit_tail(&self.header_bytes, &self.sealing, &next, cursor)?;
        self.io.write_at(&tail, cursor)?;
        self.io.sync()?;
        self.index = next;
        self.index_offset = cursor;
        self.committed_len = cursor + tail.len() as u64;
        self.pending.clear();
        Ok(self.commit_info(frames_written))
    }

    fn commit_info(&self, frames_written: usize) -> CommitInfo {
        CommitInfo {
            generation: self.index.generation,
            committed_len: self.committed_len,
            frames_written,
        }
    }

    fn require_write_mode(&self) -> Result<()> {
        if self.mode == OpenMode::Write {
            Ok(())
        } else {
            Err(Error::InvalidInput("archive is open read-only".into()))
        }
    }
}

/// Bytes of the frames `index` names.
pub(super) fn live_bytes(index: &Index) -> u64 {
    index
        .entries
        .values()
        .map(|entry| {
            u64::from(entry.len)
                + entry
                    .parts
                    .iter()
                    .map(|part| u64::from(part.len))
                    .sum::<u64>()
        })
        .sum()
}
