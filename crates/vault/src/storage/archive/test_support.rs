//! Test fixtures: an archive kept in memory that tests extend commit by
//! commit through the real `put`/`commit`, so the read path meets files with
//! several generations and torn tails.

use super::fault::MemIo;
use super::image::build;
use super::{Archive, CommitInfo, Creds};
use kopek_crypto::archive::Codec;
use kopek_crypto::kdf_profile::{KDF_MEM_KIB_MIN, KdfParams};

pub(super) const PASSWORD: &[u8] = b"correct horse";

pub(super) fn creds(encrypted: bool) -> Creds<'static> {
    if encrypted {
        Creds::Password(PASSWORD)
    } else {
        Creds::None
    }
}

/// The cheapest key derivation the format allows.
pub(super) fn cheap_kdf() -> KdfParams {
    KdfParams::hardened(KDF_MEM_KIB_MIN, 1, 1)
}

pub(super) struct Built {
    pub(super) archive: Archive<MemIo>,
}

impl Built {
    pub(super) fn plain() -> Self {
        Self::from_build(None)
    }

    pub(super) fn encrypted() -> Self {
        Self::from_build(Some(PASSWORD))
    }

    fn from_build(password: Option<&[u8]>) -> Self {
        let new = build(password, cheap_kdf(), 0).unwrap();
        let io = MemIo(new.bytes.clone());
        Self {
            archive: Archive::from_new(io, new),
        }
    }

    pub(super) fn bytes(&self) -> &[u8] {
        &self.archive.io.0
    }

    pub(super) fn len(&self) -> usize {
        self.archive.io.0.len()
    }

    pub(super) fn mem(&self) -> MemIo {
        self.archive.io.clone()
    }

    pub(super) fn index_offset(&self) -> u64 {
        self.archive.index_offset
    }

    pub(super) fn put(&mut self, id: &str, payload: &[u8], codec: Codec) -> &mut Self {
        self.archive.put(id, payload, codec).unwrap();
        self
    }

    pub(super) fn commit(&mut self) -> CommitInfo {
        self.archive.commit().unwrap()
    }
}
