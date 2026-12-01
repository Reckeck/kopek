//! How the frames of one archive are sealed: AEAD under the DEK's sub-keys, or
//! (a KDF_NONE archive) a checksum. The one place that chooses the frame kind.

use zeroize::Zeroizing;

use kopek_base::Result;
use kopek_crypto::archive::{
    ArchiveKeys, Codec, FrameAad, KeyClass, open_frame, open_frame_up_to, open_plain_frame,
    open_plain_frame_up_to, seal_frame, seal_plain_frame,
};

pub(super) enum Sealing {
    Plain,
    Encrypted(ArchiveKeys),
}

impl std::fmt::Debug for Sealing {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Plain => f.write_str("Plain"),
            Self::Encrypted(keys) => f.debug_tuple("Encrypted").field(keys).finish(),
        }
    }
}

impl Sealing {
    pub(super) fn seal(
        &self,
        class: &KeyClass,
        aad: &FrameAad<'_>,
        codec: Codec,
        payload: &[u8],
    ) -> Result<Vec<u8>> {
        match self {
            Self::Plain => seal_plain_frame(aad, codec, payload),
            Self::Encrypted(keys) => seal_frame(keys, class, aad, codec, payload),
        }
    }

    /// The payload, which must be exactly `raw_len` bytes (the INDEX records it).
    pub(super) fn open(
        &self,
        class: &KeyClass,
        aad: &FrameAad<'_>,
        bytes: &[u8],
        raw_len: usize,
    ) -> Result<Zeroizing<Vec<u8>>> {
        match self {
            Self::Plain => open_plain_frame(aad, bytes, raw_len),
            Self::Encrypted(keys) => open_frame(keys, class, aad, bytes, raw_len),
        }
    }

    /// The payload when nothing records its length (the INDEX), up to `max_raw_len`.
    pub(super) fn open_up_to(
        &self,
        class: &KeyClass,
        aad: &FrameAad<'_>,
        bytes: &[u8],
        max_raw_len: usize,
    ) -> Result<Zeroizing<Vec<u8>>> {
        match self {
            Self::Plain => open_plain_frame_up_to(aad, bytes, max_raw_len),
            Self::Encrypted(keys) => open_frame_up_to(keys, class, aad, bytes, max_raw_len),
        }
    }
}
