//! Test fixtures: an archive image kept in memory that tests extend commit by
//! commit (the real `commit` is a later task), so the read path meets files
//! with several generations, uncommitted frames and torn tails.

use super::fault::MemIo;
use super::image::{NewArchive, build, commit_tail};
use kopek_base::Result;
use kopek_crypto::archive::{Codec, EntryInfo, FrameAad, KeyClass};
use kopek_crypto::kdf_profile::{KDF_MEM_KIB_MIN, KdfParams};

pub(super) const PASSWORD: &[u8] = b"correct horse";

/// The cheapest key derivation the format allows.
pub(super) fn cheap_kdf() -> KdfParams {
    KdfParams::hardened(KDF_MEM_KIB_MIN, 1, 1)
}

pub(super) struct Built {
    pub(super) new: NewArchive,
    /// File offset of the newest INDEX frame.
    pub(super) index_offset: u64,
}

impl Built {
    pub(super) fn plain() -> Self {
        Self::from(build(None, cheap_kdf()).unwrap())
    }

    pub(super) fn encrypted() -> Self {
        Self::from(build(Some(PASSWORD), cheap_kdf()).unwrap())
    }

    pub(super) fn bytes(&self) -> &[u8] {
        &self.new.bytes
    }

    pub(super) fn len(&self) -> usize {
        self.new.bytes.len()
    }

    pub(super) fn mem(&self) -> MemIo {
        MemIo(self.new.bytes.clone())
    }

    /// Appends one entry frame after the file's end (committed once `commit` runs).
    pub(super) fn put(&mut self, id: &str, payload: &[u8], codec: Codec) -> &mut Self {
        let seq = self.new.index.allocate_seq().unwrap();
        let header = self.new.header.bytes();
        let aad = FrameAad {
            header: &header,
            seq,
            id,
        };
        let frame = self
            .new
            .sealing
            .seal(&KeyClass::Entry, &aad, codec, payload)
            .unwrap();
        let info = EntryInfo {
            seq,
            offset: self.new.bytes.len() as u64,
            len: frame.len() as u32,
            raw_len: payload.len() as u64,
            codec,
            parts: Vec::new(),
        };
        self.new.index.entries.insert(id.to_owned(), info);
        self.new.bytes.extend_from_slice(&frame);
        self
    }

    /// Appends the next INDEX frame and FOOTER.
    pub(super) fn commit(&mut self) -> &mut Self {
        self.try_commit().unwrap();
        self
    }

    fn try_commit(&mut self) -> Result<()> {
        let index = &mut self.new.index;
        index.prev_index = self.index_offset;
        index.generation = index.next_generation()?;
        self.index_offset = self.new.bytes.len() as u64;
        let tail = commit_tail(
            &self.new.header.bytes(),
            &self.new.sealing,
            &self.new.index,
            self.index_offset,
        )?;
        self.new.bytes.extend_from_slice(&tail);
        Ok(())
    }
}

impl From<NewArchive> for Built {
    fn from(new: NewArchive) -> Self {
        let footer_len = 32;
        let index_offset = {
            let tail = &new.bytes[new.bytes.len() - footer_len..];
            u64::from_le_bytes(tail[..8].try_into().unwrap())
        };
        Self { new, index_offset }
    }
}
