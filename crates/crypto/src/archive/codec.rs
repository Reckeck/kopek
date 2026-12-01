//! How a payload is stored inside a frame: raw or zstd. Shared by the
//! encrypted and the plain frame.

use std::borrow::Cow;
use std::io::Read;

use serde::{Deserialize, Serialize};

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

impl Codec {
    pub(super) fn byte(self) -> u8 {
        self.into()
    }

    pub(super) fn from_byte(byte: u8) -> Option<Self> {
        Self::try_from(byte).ok()
    }

    /// The bytes to store for `payload`.
    pub(super) fn encode(self, payload: &[u8]) -> Result<Cow<'_, [u8]>> {
        match self {
            Self::Raw => Ok(Cow::Borrowed(payload)),
            Self::Zstd => zstd::bulk::compress(payload, ZSTD_LEVEL)
                .map(Cow::Owned)
                .map_err(|err| Error::Crypto(err.to_string())),
        }
    }

    /// The payload of `stored`, exactly `raw_len` bytes. A zstd stream is read
    /// at most `raw_len + 1` bytes, so a bomb is caught without allocating it.
    pub(super) fn decode(self, stored: &[u8], raw_len: usize) -> Result<Vec<u8>> {
        let payload = self.decode_up_to(stored, raw_len)?;
        if payload.len() == raw_len {
            Ok(payload)
        } else {
            Err(Error::Secret)
        }
    }

    /// The payload of `stored` when it is at most `cap` bytes (for a frame
    /// whose length nothing outside it records, such as the INDEX).
    pub(super) fn decode_up_to(self, stored: &[u8], cap: usize) -> Result<Vec<u8>> {
        match self {
            Self::Raw if stored.len() <= cap => Ok(stored.to_vec()),
            Self::Raw => Err(Error::Secret),
            Self::Zstd => {
                let decoder =
                    zstd::stream::read::Decoder::new(stored).map_err(|_| Error::Secret)?;
                let mut out = Vec::new();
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
