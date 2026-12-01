//! Staging and committing changes: new frames are appended after the file's
//! end, forced out, and only then the INDEX frame and FOOTER that make them
//! the committed state (D7). A crash before the FOOTER is whole leaves the old
//! state; the stray frames are garbage that compaction or the next write-mode
//! open removes.

use zeroize::Zeroizing;

use super::image::commit_tail;
use super::io::ArchiveIo;
use super::locate::MAX_WHOLE_FRAME;
use super::{Archive, OpenMode};
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    Codec, EntryInfo, FrameAad, Index, KeyClass, MAX_FRAME_LEN, check_entry_id,
};

/// The frame cap less an encrypted frame's fixed part (length field, nonce, tag,
/// codec byte, stored length: 49 bytes), the largest payload `put` takes. A
/// frame that still grows past the cap (a compression hint on noise) is
/// refused by `commit`.
const MAX_PAYLOAD_LEN: usize = MAX_FRAME_LEN - 49;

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
        if payload.len() > MAX_PAYLOAD_LEN {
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
    /// and FOOTER and forces those out. Every frame is sealed and size-checked
    /// before the first write. On an error nothing is committed and the changes
    /// stay staged for a retry; the seq and generation numbers an attempt that
    /// reached the file used are never issued again.
    pub fn commit(&mut self) -> Result<CommitInfo> {
        self.require_write_mode()?;
        let mut next = self.index.clone();
        let mut cursor = self.io.file_len()?;
        let mut frames = Vec::new();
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
                    let len = u32::try_from(frame.len())
                        .ok()
                        .filter(|_| frame.len() <= MAX_WHOLE_FRAME)
                        .ok_or_else(|| Error::InvalidInput("frame too large".into()))?;
                    next.entries.insert(
                        id.clone(),
                        EntryInfo {
                            seq,
                            offset: cursor,
                            len,
                            raw_len: payload.len() as u64,
                            codec: *codec,
                            parts: Vec::new(),
                        },
                    );
                    cursor += frame.len() as u64;
                    frames.push((next.entries[id].offset, frame));
                    changed = true;
                }
            }
        }
        if !changed {
            self.pending.clear();
            return Ok(self.commit_info(0));
        }
        next.prev_index = self.index_offset;
        next.generation = self.next_generation()?;
        next.live_bytes = live_bytes(&next);
        next.garbage_bytes = (cursor - self.frames_start).saturating_sub(next.live_bytes);
        let tail = commit_tail(&self.header_bytes, &self.sealing, &next, cursor)?;
        self.burn_numbers(next.next_seq, next.generation)?;
        for (offset, frame) in &frames {
            self.io.write_at(frame, *offset)?;
        }
        if !frames.is_empty() {
            self.io.sync()?;
        }
        self.io.write_at(&tail, cursor)?;
        self.io.sync()?;
        self.index = next;
        self.index_offset = cursor;
        self.committed_len = cursor + tail.len() as u64;
        self.pending.clear();
        Ok(self.commit_info(frames.len()))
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
