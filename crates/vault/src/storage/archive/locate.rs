//! Finding the committed INDEX: the last 32 bytes when they are a valid
//! FOOTER, otherwise a backward scan for older ones (D7, A-3). Every length
//! read from the disk is checked before anything is allocated.

use super::io::ArchiveIo;
use super::sealing::Sealing;
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    FOOTER_LEN, Footer, FrameAad, HEADER_LEN, INDEX_ID, Index, KeyClass, MAX_FRAME_LEN,
    MAX_INDEX_LEN, TAIL_MAGIC,
};

const SCAN_CHUNK: u64 = 64 * 1024;
/// Footers with a valid crc whose INDEX is read before the scan gives up: a
/// hostile file full of them must not cost a 64 MiB read each.
const MAX_FRAME_CANDIDATES: usize = 64;
const FRAME_LEN_FIELD: usize = 4;
/// The longest whole frame (length field included) a reader takes.
pub(super) const MAX_WHOLE_FRAME: usize = MAX_FRAME_LEN + FRAME_LEN_FIELD;

/// The INDEX a reader works from, and where its commit ends.
pub(super) struct Located {
    pub index: Index,
    /// Where the INDEX frame starts.
    pub index_offset: u64,
    /// The end of the FOOTER: bytes `[0, committed_len)` are a consistent archive.
    pub committed_len: u64,
}

/// One whole frame at `offset`: `len` (its length field included) must fit in
/// `[offset, limit)` and in the frame cap, and the length field on the disk
/// must agree, all before the buffer is allocated.
pub(super) fn read_frame<I: ArchiveIo>(
    io: &I,
    offset: u64,
    len: u32,
    limit: u64,
) -> Result<Vec<u8>> {
    let len = usize::try_from(len).map_err(|_| Error::Secret)?;
    let fits = offset
        .checked_add(len as u64)
        .is_some_and(|end| end <= limit);
    if !fits || !(FRAME_LEN_FIELD..=MAX_WHOLE_FRAME).contains(&len) {
        return Err(Error::Secret);
    }
    let mut prefix = [0u8; FRAME_LEN_FIELD];
    io.read_at(&mut prefix, offset)?;
    if u32::from_le_bytes(prefix) as usize + FRAME_LEN_FIELD != len {
        return Err(Error::Secret);
    }
    let mut bytes = vec![0u8; len];
    bytes[..FRAME_LEN_FIELD].copy_from_slice(&prefix);
    io.read_at(
        &mut bytes[FRAME_LEN_FIELD..],
        offset + FRAME_LEN_FIELD as u64,
    )?;
    Ok(bytes)
}

/// The newest commit whose FOOTER, INDEX frame and INDEX all check out.
/// `frames_start` is the first byte after the slot region.
pub(super) fn locate_index<I: ArchiveIo>(
    io: &I,
    header: &[u8; HEADER_LEN],
    sealing: &Sealing,
    frames_start: u64,
) -> Result<Located> {
    let file_len = io.file_len()?;
    let probe = Probe {
        io,
        header,
        sealing,
        frames_start,
    };
    let mut candidates = 0;
    match probe.candidate(file_len, &mut candidates) {
        Ok(found) => return Ok(found),
        Err(Error::Io(message)) => return Err(Error::Io(message)),
        Err(_) => {}
    }
    let mut scan = MagicScan::new(io, frames_start, file_len);
    while let Some(footer_end) = scan.next_end()? {
        if footer_end == file_len {
            continue;
        }
        if candidates >= MAX_FRAME_CANDIDATES {
            break;
        }
        match probe
            .candidate(footer_end, &mut candidates)
            .and_then(|found| probe.keep_prev_chain(found))
        {
            Ok(found) => return Ok(found),
            Err(Error::Io(message)) => return Err(Error::Io(message)),
            Err(_) => {}
        }
    }
    Err(Error::Deserialize("no valid index in the archive".into()))
}

struct Probe<'a, I> {
    io: &'a I,
    header: &'a [u8; HEADER_LEN],
    sealing: &'a Sealing,
    frames_start: u64,
}

impl<I: ArchiveIo> Probe<'_, I> {
    /// The commit whose FOOTER ends at `footer_end`; `frames_read` counts the
    /// INDEX frames read for candidates.
    fn candidate(&self, footer_end: u64, frames_read: &mut usize) -> Result<Located> {
        let footer_start = footer_end
            .checked_sub(FOOTER_LEN as u64)
            .filter(|start| *start >= self.frames_start)
            .ok_or(Error::Secret)?;
        let mut bytes = [0u8; FOOTER_LEN];
        self.io.read_at(&mut bytes, footer_start)?;
        let footer = Footer::parse(&bytes, footer_end)?;
        if footer.index_offset < self.frames_start {
            return Err(Error::Secret);
        }
        *frames_read += 1;
        let frame = read_frame(self.io, footer.index_offset, footer.index_len, footer_start)?;
        let aad = FrameAad {
            header: self.header,
            seq: footer.generation,
            id: INDEX_ID,
        };
        let payload = self
            .sealing
            .open_up_to(&KeyClass::Index, &aad, &frame, MAX_INDEX_LEN)?;
        let index = Index::decode(&payload)?;
        if index.generation != footer.generation
            || !frames_lie_between(&index, self.frames_start, footer.index_offset)
        {
            return Err(Error::Secret);
        }
        Ok(Located {
            index,
            index_offset: footer.index_offset,
            committed_len: footer_end,
        })
    }
}

impl<I: ArchiveIo> Probe<'_, I> {
    /// A candidate found by the backward scan must be newer than the commit its
    /// `prev_index` names: an INDEX whose generation is not above the previous
    /// one's is a splice or a replay, not a commit. A previous commit that
    /// cannot be read at all (damaged) leaves nothing to compare, and the
    /// candidate's own checks stand.
    fn keep_prev_chain(&self, found: Located) -> Result<Located> {
        match self.prev_generation(found.index.prev_index, found.index_offset)? {
            Some(previous) if found.index.generation <= previous => Err(Error::Secret),
            _ => Ok(found),
        }
    }

    /// The generation the FOOTER right after the INDEX frame at `prev_index`
    /// records; `None` when there is no previous INDEX or it does not read.
    fn prev_generation(&self, prev_index: u64, before: u64) -> Result<Option<u64>> {
        if prev_index == 0 {
            return Ok(None);
        }
        let mut prefix = [0u8; FRAME_LEN_FIELD];
        let readable = prev_index >= self.frames_start
            && prev_index
                .checked_add(FRAME_LEN_FIELD as u64)
                .is_some_and(|end| end <= before);
        if !readable {
            return Ok(None);
        }
        self.io.read_at(&mut prefix, prev_index)?;
        let frame_len = u64::from(u32::from_le_bytes(prefix)) + FRAME_LEN_FIELD as u64;
        let Some(footer_end) = prev_index
            .checked_add(frame_len)
            .and_then(|end| end.checked_add(FOOTER_LEN as u64))
            .filter(|end| *end <= before)
        else {
            return Ok(None);
        };
        let mut bytes = [0u8; FOOTER_LEN];
        self.io
            .read_at(&mut bytes, footer_end - FOOTER_LEN as u64)?;
        Ok(Footer::parse(&bytes, footer_end)
            .ok()
            .filter(|footer| footer.index_offset == prev_index)
            .map(|footer| footer.generation))
    }
}

/// Every frame the INDEX names lies in `[start, end)`.
fn frames_lie_between(index: &Index, start: u64, end: u64) -> bool {
    let inside = |offset: u64, len: u32| {
        offset >= start
            && offset
                .checked_add(u64::from(len))
                .is_some_and(|stop| stop <= end)
    };
    index.entries.values().all(|entry| {
        (!entry.parts.is_empty() || inside(entry.offset, entry.len))
            && entry.parts.iter().all(|part| inside(part.offset, part.len))
    })
}

/// Positions of the tail magic, last first, read in chunks from the end.
struct MagicScan<'a, I> {
    io: &'a I,
    floor: u64,
    limit: u64,
    file_len: u64,
    pending: Vec<u64>,
}

impl<'a, I: ArchiveIo> MagicScan<'a, I> {
    fn new(io: &'a I, floor: u64, file_len: u64) -> Self {
        Self {
            io,
            floor,
            limit: file_len,
            file_len,
            pending: Vec::new(),
        }
    }

    /// The end (just after the magic) of the next occurrence going backwards.
    fn next_end(&mut self) -> Result<Option<u64>> {
        loop {
            if let Some(position) = self.pending.pop() {
                return Ok(Some(position + TAIL_MAGIC.len() as u64));
            }
            if self.limit <= self.floor {
                return Ok(None);
            }
            let start = self.limit.saturating_sub(SCAN_CHUNK).max(self.floor);
            let read_end = (self.limit + TAIL_MAGIC.len() as u64 - 1).min(self.file_len);
            let mut buf = vec![0u8; usize::try_from(read_end - start).map_err(|_| Error::Secret)?];
            self.io.read_at(&mut buf, start)?;
            let fresh = (self.limit - start) as usize;
            self.pending = buf
                .windows(TAIL_MAGIC.len())
                .enumerate()
                .take(fresh)
                .filter(|(_, window)| *window == TAIL_MAGIC)
                .map(|(at, _)| start + at as u64)
                .collect();
            self.limit = start;
        }
    }
}
