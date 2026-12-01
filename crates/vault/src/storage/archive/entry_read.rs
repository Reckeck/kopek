//! Reading one entry out of a file: its single frame, or its parts reassembled.
//! The same code serves `get` and the verification of a compacted copy.

use zeroize::Zeroizing;

use super::Archive;
use super::io::ArchiveIo;
use super::locate::read_frame;
use kopek_base::{Error, Result};
use kopek_crypto::archive::{EntryInfo, FrameAad, KeyClass, part_count, part_id, part_raw_len};

impl<I: ArchiveIo> Archive<I> {
    /// The payload of entry `id` as `info` describes it, read from `io` (the
    /// frames must lie before `limit`), concatenated from the parts that
    /// [`Archive::for_each_part`] hands over.
    pub(super) fn entry_payload<R: ArchiveIo>(
        &self,
        io: &R,
        id: &str,
        info: &EntryInfo,
        limit: u64,
    ) -> Result<Zeroizing<Vec<u8>>> {
        let mut payload = Zeroizing::new(Vec::new());
        self.for_each_part(io, id, info, limit, |part| {
            payload.extend_from_slice(part);
            Ok(())
        })?;
        Ok(payload)
    }

    /// Opens the frames of entry `id` one at a time, in order, and gives each
    /// payload (the whole entry, or one part) to `each`, which sees it before
    /// the next frame is read: no more than one part is held. Every frame is
    /// verified; for parts the count and each part's length follow from
    /// `raw_len`, the part ids carry the order, so a part moved, repeated or
    /// cut short is refused.
    pub(super) fn for_each_part<R: ArchiveIo>(
        &self,
        io: &R,
        id: &str,
        info: &EntryInfo,
        limit: u64,
        mut each: impl FnMut(&[u8]) -> Result<()>,
    ) -> Result<()> {
        if info.parts.is_empty() {
            let bytes = self.frame_payload(
                io,
                id,
                info.seq,
                (info.offset, info.len),
                info.raw_len,
                limit,
            )?;
            return each(&bytes);
        }
        if part_count(info.raw_len) != Some(info.parts.len()) {
            return Err(Error::Secret);
        }
        for (number, part) in info.parts.iter().enumerate() {
            let raw_len = part_raw_len(info.raw_len, number) as u64;
            let bytes = self.frame_payload(
                io,
                &part_id(id, number),
                part.seq,
                (part.offset, part.len),
                raw_len,
                limit,
            )?;
            each(&bytes)?;
        }
        Ok(())
    }

    fn frame_payload<R: ArchiveIo>(
        &self,
        io: &R,
        frame_id: &str,
        seq: u64,
        (offset, len): (u64, u32),
        raw_len: u64,
        limit: u64,
    ) -> Result<Zeroizing<Vec<u8>>> {
        let frame = read_frame(io, offset, len, limit)?;
        let aad = FrameAad {
            header: &self.header_bytes,
            seq,
            id: frame_id,
        };
        let raw_len = usize::try_from(raw_len).map_err(|_| Error::Secret)?;
        self.sealing.open(&KeyClass::Entry, &aad, &frame, raw_len)
    }
}
