//! Staged changes and their sealing. `put` keeps a payload; the commit (in
//! place or by rewriting the file) seals it first: one frame, or, above the
//! single-frame cap, `parts` of `PART_LEN` bytes (OQ-A12), every frame checked
//! against the reader's cap before anything is written.

use zeroize::Zeroizing;

use super::io::ArchiveIo;
use super::locate::MAX_WHOLE_FRAME;
use super::{Archive, OpenMode};
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    Codec, EntryInfo, FrameAad, Index, KeyClass, MAX_FRAME_LEN, PART_LEN, Part, check_entry_id,
    part_count, part_id,
};

/// The frame cap less an encrypted frame's fixed part (length field, nonce, tag,
/// codec byte, stored length: 49 bytes), the largest payload one frame takes.
/// A frame that still grows past the cap (a compression hint on noise) is
/// refused by the commit.
pub(super) const MAX_SINGLE_PAYLOAD: usize = MAX_FRAME_LEN - 49;

/// A change waiting for the next commit.
pub(super) enum Pending {
    Put {
        payload: Zeroizing<Vec<u8>>,
        codec: Codec,
    },
    Remove,
}

impl std::fmt::Debug for Pending {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Put { payload, codec } => f
                .debug_struct("Put")
                .field("len", &payload.len())
                .field("codec", codec)
                .finish(),
            Self::Remove => f.write_str("Remove"),
        }
    }
}

/// An entry's frames, sealed and waiting for their place in the file.
pub(super) struct Sealed {
    pub id: String,
    /// Offsets are zero until [`Sealed::place`].
    pub info: EntryInfo,
    pub frames: Vec<Vec<u8>>,
}

impl std::fmt::Debug for Sealed {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Sealed")
            .field("frames", &self.frames.len())
            .finish_non_exhaustive()
    }
}

impl Sealed {
    /// Gives the frames their offsets, one after the other from `cursor`.
    pub(super) fn place(&mut self, cursor: &mut u64) {
        let mut offsets = Vec::with_capacity(self.frames.len());
        for frame in &self.frames {
            offsets.push(*cursor);
            *cursor += frame.len() as u64;
        }
        if self.info.parts.is_empty() {
            self.info.offset = offsets[0];
        } else {
            for (part, offset) in self.info.parts.iter_mut().zip(offsets) {
                part.offset = offset;
            }
        }
    }

    /// Each frame with the offset it was placed at.
    pub(super) fn placed(&self) -> impl Iterator<Item = (u64, &[u8])> {
        let offsets: Vec<u64> = if self.info.parts.is_empty() {
            vec![self.info.offset]
        } else {
            self.info.parts.iter().map(|part| part.offset).collect()
        };
        offsets
            .into_iter()
            .zip(self.frames.iter().map(Vec::as_slice))
    }
}

/// What the pending changes come to.
#[derive(Debug)]
pub(super) struct Staged {
    pub sealed: Vec<Sealed>,
    /// Whether the committed state changes at all.
    pub changed: bool,
}

impl<I: ArchiveIo> Archive<I> {
    /// Stages `payload` as entry `id`; `codec` is the caller's compression hint.
    /// A payload over the single-frame cap becomes `parts` at the commit.
    pub fn put(&mut self, id: &str, payload: &[u8], codec: Codec) -> Result<()> {
        self.require_write_mode()?;
        check_entry_id(id)?;
        if payload.len() > self.single_payload_max && part_count(payload.len() as u64).is_none() {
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

    pub(super) fn require_write_mode(&self) -> Result<()> {
        if self.mode == OpenMode::Write {
            Ok(())
        } else {
            Err(Error::InvalidInput("archive is open read-only".into()))
        }
    }

    /// Seals every staged put, taking `next.next_seq` forward; drops every
    /// staged id from `next.entries` (the sealed ones come back when placed).
    pub(super) fn seal_pending(&self, next: &mut Index) -> Result<Staged> {
        let mut staged = Staged {
            sealed: Vec::new(),
            changed: false,
        };
        for (id, change) in &self.pending {
            let removed = next.entries.remove(id).is_some();
            match change {
                Pending::Remove => staged.changed |= removed,
                Pending::Put { payload, codec } => {
                    staged
                        .sealed
                        .push(self.seal_entry(next, id, payload, *codec)?);
                    staged.changed = true;
                }
            }
        }
        Ok(staged)
    }

    fn seal_entry(
        &self,
        next: &mut Index,
        id: &str,
        payload: &[u8],
        codec: Codec,
    ) -> Result<Sealed> {
        let mut info = EntryInfo {
            raw_len: payload.len() as u64,
            codec,
            ..EntryInfo::default()
        };
        let mut frames = Vec::new();
        if payload.len() <= self.single_payload_max {
            info.seq = next.allocate_seq()?;
            let (frame, len) = self.seal_frame_of(id, info.seq, codec, payload)?;
            info.len = len;
            frames.push(frame);
        } else {
            for (number, chunk) in payload.chunks(PART_LEN).enumerate() {
                let seq = next.allocate_seq()?;
                let (frame, len) = self.seal_frame_of(&part_id(id, number), seq, codec, chunk)?;
                info.parts.push(Part {
                    offset: 0,
                    len,
                    seq,
                });
                frames.push(frame);
            }
        }
        Ok(Sealed {
            id: id.to_owned(),
            info,
            frames,
        })
    }

    /// The sealed frame and its length as the INDEX records it; over the
    /// reader's cap is refused.
    fn seal_frame_of(
        &self,
        id: &str,
        seq: u64,
        codec: Codec,
        payload: &[u8],
    ) -> Result<(Vec<u8>, u32)> {
        let aad = FrameAad {
            header: &self.header_bytes,
            seq,
            id,
        };
        let frame = self.sealing.seal(&KeyClass::Entry, &aad, codec, payload)?;
        let len = u32::try_from(frame.len())
            .ok()
            .filter(|_| frame.len() <= MAX_WHOLE_FRAME)
            .ok_or_else(|| Error::InvalidInput("frame too large".into()))?;
        Ok((frame, len))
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
