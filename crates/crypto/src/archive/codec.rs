//! How a payload is stored inside a frame: raw or zstd. Shared by the
//! encrypted and the plain frame.

use std::io::Read;
use std::ops::Deref;

use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

use kopek_base::error::{Error, Result};

/// zstd level; the writer's policy (OQ-A15), fixed here for the container.
const ZSTD_LEVEL: i32 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "u8", into = "u8")]
pub enum Codec {
    Raw,
    Zstd,
}

impl From<Codec> for u8 {
    fn from(codec: Codec) -> Self {
        match codec {
            Codec::Raw => 0,
            Codec::Zstd => 1,
        }
    }
}

impl TryFrom<u8> for Codec {
    type Error = String;

    fn try_from(byte: u8) -> std::result::Result<Self, String> {
        match byte {
            0 => Ok(Self::Raw),
            1 => Ok(Self::Zstd),
            other => Err(format!("unknown codec {other}")),
        }
    }
}

/// The bytes a codec stores for a payload: borrowed as they are, or the
/// compressed copy, which is zeroed on drop like the payload it came from.
pub(super) enum Stored<'a> {
    Borrowed(&'a [u8]),
    Owned(Zeroizing<Vec<u8>>),
}

impl Deref for Stored<'_> {
    type Target = [u8];

    fn deref(&self) -> &[u8] {
        match self {
            Self::Borrowed(bytes) => bytes,
            Self::Owned(bytes) => bytes,
        }
    }
}

impl Codec {
    pub(super) fn byte(self) -> u8 {
        self.into()
    }

    pub(super) fn from_byte(byte: u8) -> Option<Self> {
        Self::try_from(byte).ok()
    }

    /// The bytes to store for `payload`.
    pub(super) fn encode(self, payload: &[u8]) -> Result<Stored<'_>> {
        match self {
            Self::Raw => Ok(Stored::Borrowed(payload)),
            Self::Zstd => zstd::bulk::compress(payload, ZSTD_LEVEL)
                .map(|bytes| Stored::Owned(Zeroizing::new(bytes)))
                .map_err(|err| Error::Crypto(err.to_string())),
        }
    }

    /// The payload of `stored`, exactly `raw_len` bytes. A zstd stream is read
    /// at most `raw_len + 1` bytes, so a bomb is caught without allocating it.
    pub(super) fn decode(self, stored: &[u8], raw_len: usize) -> Result<Zeroizing<Vec<u8>>> {
        let payload = self.decode_up_to(stored, raw_len)?;
        if payload.len() == raw_len {
            Ok(payload)
        } else {
            Err(Error::Secret)
        }
    }

    /// The payload of `stored` when it is at most `cap` bytes (for a frame
    /// whose length nothing outside it records, such as the INDEX).
    pub(super) fn decode_up_to(self, stored: &[u8], cap: usize) -> Result<Zeroizing<Vec<u8>>> {
        match self {
            Self::Raw if stored.len() <= cap => Ok(Zeroizing::new(stored.to_vec())),
            Self::Raw => Err(Error::Secret),
            Self::Zstd => {
                let decoder =
                    zstd::stream::read::Decoder::new(stored).map_err(|_| Error::Secret)?;
                let mut out = Zeroizing::new(Vec::new());
                decoder
                    .take(cap as u64 + 1)
                    .read_to_end(&mut out)
                    .map_err(|_| Error::Secret)?;
                if out.len() <= cap {
                    Ok(out)
                } else {
                    Err(Error::Secret)
                }
            }
        }
    }
}

#[cfg(test)]
mod frame_format {
    use super::Codec;

    const PAYLOAD_REPEATS: usize = 64;
    const FRAME_FROM_THE_ZSTD_CLI: [u8; 26] = [
        40, 181, 47, 253, 4, 88, 109, 0, 0, 48, 107, 111, 112, 101, 107, 32, 1, 0, 119, 81, 75, 17,
        117, 242, 179, 79,
    ];

    #[test]
    fn a_frame_written_by_another_zstd_build_still_decodes() {
        let expected = "kopek ".repeat(PAYLOAD_REPEATS);
        let decoded = Codec::Zstd
            .decode(&FRAME_FROM_THE_ZSTD_CLI, expected.len())
            .expect("a standard zstd frame decodes");
        assert_eq!(decoded.as_slice(), expected.as_bytes());
    }
}
