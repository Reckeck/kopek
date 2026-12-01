//! The 32-byte plaintext FOOTER that ends every commit:
//! `index_offset u64 | index_len u32 | crc32 u32 | generation u64 | "TRDWIDX\0"`.
//! The crc covers the three data fields (bytes 0..12 and 16..24; it cannot
//! cover itself). The generation doubles as the AAD seq of the INDEX frame,
//! so tampering with it only makes the AEAD fail.

use super::limits::MAX_INDEX_LEN;
use crate::crc32::crc32;
use kopek_base::error::{Error, Result};

pub const FOOTER_LEN: usize = 32;
/// The last 8 bytes of every FOOTER.
pub const TAIL_MAGIC: &[u8; 8] = b"TRDWIDX\x00";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Footer {
    pub index_offset: u64,
    pub index_len: u32,
    pub generation: u64,
}

impl Footer {
    /// Whether `bytes` ends in the tail magic (the backward scan looks for it).
    pub fn has_tail_magic(bytes: &[u8]) -> bool {
        bytes.ends_with(TAIL_MAGIC)
    }

    pub fn bytes(&self) -> [u8; FOOTER_LEN] {
        let mut bytes = [0u8; FOOTER_LEN];
        bytes[0..8].copy_from_slice(&self.index_offset.to_le_bytes());
        bytes[8..12].copy_from_slice(&self.index_len.to_le_bytes());
        bytes[12..16].copy_from_slice(&self.crc().to_le_bytes());
        bytes[16..24].copy_from_slice(&self.generation.to_le_bytes());
        bytes[24..].copy_from_slice(TAIL_MAGIC);
        bytes
    }

    fn crc(&self) -> u32 {
        let mut data = [0u8; 20];
        data[0..8].copy_from_slice(&self.index_offset.to_le_bytes());
        data[8..12].copy_from_slice(&self.index_len.to_le_bytes());
        data[12..20].copy_from_slice(&self.generation.to_le_bytes());
        crc32(&data)
    }

    /// Parses the 32 bytes that end a candidate commit. `footer_end` is the
    /// file offset just after them: the INDEX frame must lie wholly before the
    /// footer. A bad magic, crc, length or position is a plain `Err`: the scan
    /// goes on to an older candidate.
    pub fn parse(bytes: &[u8; FOOTER_LEN], footer_end: u64) -> Result<Self> {
        if !Self::has_tail_magic(bytes) {
            return Err(Error::Secret);
        }
        let footer = Self {
            index_offset: u64::from_le_bytes(bytes[0..8].try_into().map_err(|_| Error::Secret)?),
            index_len: u32::from_le_bytes(bytes[8..12].try_into().map_err(|_| Error::Secret)?),
            generation: u64::from_le_bytes(bytes[16..24].try_into().map_err(|_| Error::Secret)?),
        };
        let stored_crc = u32::from_le_bytes(bytes[12..16].try_into().map_err(|_| Error::Secret)?);
        let frame_end = footer
            .index_offset
            .checked_add(u64::from(footer.index_len))
            .ok_or(Error::Secret)?;
        let footer_start = footer_end
            .checked_sub(FOOTER_LEN as u64)
            .ok_or(Error::Secret)?;
        let fits = frame_end <= footer_start
            && footer.index_offset >= super::header::SLOTS_OFFSET
            && usize::try_from(footer.index_len).is_ok_and(|len| len <= MAX_INDEX_LEN);
        if stored_crc == footer.crc() && fits {
            Ok(footer)
        } else {
            Err(Error::Secret)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn footer() -> Footer {
        Footer {
            index_offset: 5000,
            index_len: 4096,
            generation: 7,
        }
    }

    const END: u64 = 5000 + 4096 + FOOTER_LEN as u64;

    #[test]
    fn a_footer_round_trips_and_ends_in_the_tail_magic() {
        let bytes = footer().bytes();
        assert_eq!(&bytes[24..], b"TRDWIDX\0");
        assert!(Footer::has_tail_magic(&bytes));
        assert_eq!(Footer::parse(&bytes, END).unwrap(), footer());
    }

    #[test]
    fn the_footer_format_vector() {
        let bytes = footer().bytes();
        assert_eq!(
            &bytes[0..12],
            &[0x88, 0x13, 0, 0, 0, 0, 0, 0, 0, 0x10, 0, 0]
        );
        assert_eq!(&bytes[16..24], &[7, 0, 0, 0, 0, 0, 0, 0]);
        let crc = crc32(&[&bytes[0..12], &bytes[16..24]].concat());
        assert_eq!(&bytes[12..16], &crc.to_le_bytes());
    }

    #[test]
    fn every_damaged_byte_is_refused() {
        let bytes = footer().bytes();
        for position in 0..FOOTER_LEN {
            let mut damaged = bytes;
            damaged[position] ^= 1;
            assert!(Footer::parse(&damaged, END).is_err(), "byte {position}");
        }
    }

    #[test]
    fn a_footer_that_points_outside_its_place_is_refused() {
        let bytes = footer().bytes();
        assert!(
            Footer::parse(&bytes, END - 1).is_err(),
            "frame overlaps the footer"
        );
        assert!(Footer::parse(&bytes, 10).is_err(), "before the start");
        let low = Footer {
            index_offset: 100,
            ..footer()
        };
        assert!(
            Footer::parse(&low.bytes(), END).is_err(),
            "inside the slot head"
        );
        let huge = Footer {
            index_offset: u64::MAX,
            ..footer()
        };
        assert!(Footer::parse(&huge.bytes(), END).is_err(), "overflow");
        let long = Footer {
            index_len: u32::MAX,
            ..footer()
        };
        assert!(
            Footer::parse(&long.bytes(), u64::MAX).is_err(),
            "over the limit"
        );
    }
}
