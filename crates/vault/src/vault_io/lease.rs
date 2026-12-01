//! The lease block: who may write a vault, as 64 plaintext bytes at file
//! offset 64..128 next to the header (outside every frame's AAD). This module
//! is pure byte format; claiming and renewing live elsewhere.
//!
//! Layout, little-endian: `state` (1), `lease_version` (1), reserved (2),
//! `lease_secs` (4), `lease_gen` (8), `claim_id` (16), `host_tag` (8),
//! `beat` (8), `beat_wall_ms` (8), reserved (4), `crc32` of bytes 0..60 (4).
//! The device writes a sector atomically (assumed); the crc catches a torn
//! or half-synced block anyway.

pub mod acquire;
pub mod claim;
pub mod decision;
pub mod open;
pub mod renew;
#[cfg(test)]
mod test_support;

/// Size of the block in the file.
pub const LEASE_LEN: usize = 64;
/// File offset of the block.
pub const LEASE_OFFSET: u64 = 64;
/// The only block version this code writes and understands.
pub const LEASE_VERSION: u8 = 1;
/// A declared lease length outside this range is read as [`LEASE_SECS_MAX`].
pub const LEASE_SECS_MIN: u32 = 30;
pub const LEASE_SECS_MAX: u32 = 3600;

const CRC_END: usize = 60;
const STATE_FREE: u8 = 0;
const STATE_CLAIMED: u8 = 1;

pub type ClaimId = [u8; 16];
pub type HostTag = [u8; 8];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LeaseState {
    Free,
    Claimed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LeaseBlock {
    pub state: LeaseState,
    /// The writer's declared lease length, already clamped by [`decode`].
    pub lease_secs: u32,
    /// +1 on every claim, takeover and release (not on renew).
    pub lease_gen: u64,
    /// Random per acquire, zero when free.
    pub claim_id: ClaimId,
    pub host_tag: HostTag,
    /// +1 on every renew.
    pub beat: u64,
    /// The writer's wall clock, Unix ms: a hint, never an authority.
    pub beat_wall_ms: u64,
}

/// What reading the 64 bytes came to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LeaseRead {
    Block(LeaseBlock),
    /// A newer app wrote it: treated as claimed by an unknown holder, never overwritten.
    UnknownVersion,
    /// Bad crc or an impossible state: an unknown holder (a torn write, or damage).
    Corrupt,
}

impl LeaseBlock {
    pub fn free(lease_gen: u64, lease_secs: u32) -> Self {
        Self {
            state: LeaseState::Free,
            lease_secs,
            lease_gen,
            claim_id: [0; 16],
            host_tag: [0; 8],
            beat: 0,
            beat_wall_ms: 0,
        }
    }

    pub fn encode(&self) -> [u8; LEASE_LEN] {
        let mut bytes = [0u8; LEASE_LEN];
        bytes[0] = match self.state {
            LeaseState::Free => STATE_FREE,
            LeaseState::Claimed => STATE_CLAIMED,
        };
        bytes[1] = LEASE_VERSION;
        bytes[4..8].copy_from_slice(&self.lease_secs.to_le_bytes());
        bytes[8..16].copy_from_slice(&self.lease_gen.to_le_bytes());
        bytes[16..32].copy_from_slice(&self.claim_id);
        bytes[32..40].copy_from_slice(&self.host_tag);
        bytes[40..48].copy_from_slice(&self.beat.to_le_bytes());
        bytes[48..56].copy_from_slice(&self.beat_wall_ms.to_le_bytes());
        let crc = crc32(&bytes[..CRC_END]);
        bytes[CRC_END..].copy_from_slice(&crc.to_le_bytes());
        bytes
    }
}

fn le_u32(bytes: &[u8]) -> u32 {
    u32::from_le_bytes(bytes.try_into().expect("a 4-byte field"))
}

fn le_u64(bytes: &[u8]) -> u64 {
    u64::from_le_bytes(bytes.try_into().expect("an 8-byte field"))
}

/// Reads a block. Reserved bytes are not interpreted (a later writer may use them
/// under the same version only if it keeps the crc valid); `lease_secs` outside
/// `30..=3600` is read as 3600.
pub fn decode(bytes: &[u8; LEASE_LEN]) -> LeaseRead {
    if bytes[1] != LEASE_VERSION {
        return LeaseRead::UnknownVersion;
    }
    if crc32(&bytes[..CRC_END]) != le_u32(&bytes[CRC_END..]) {
        return LeaseRead::Corrupt;
    }
    let state = match bytes[0] {
        STATE_FREE => LeaseState::Free,
        STATE_CLAIMED => LeaseState::Claimed,
        _ => return LeaseRead::Corrupt,
    };
    let declared = le_u32(&bytes[4..8]);
    let lease_secs = if (LEASE_SECS_MIN..=LEASE_SECS_MAX).contains(&declared) {
        declared
    } else {
        LEASE_SECS_MAX
    };
    LeaseRead::Block(LeaseBlock {
        state,
        lease_secs,
        lease_gen: le_u64(&bytes[8..16]),
        claim_id: bytes[16..32].try_into().expect("16 bytes"),
        host_tag: bytes[32..40].try_into().expect("8 bytes"),
        beat: le_u64(&bytes[40..48]),
        beat_wall_ms: le_u64(&bytes[48..56]),
    })
}

/// CRC-32 (IEEE 802.3, reflected, as zlib). Hand-written: no crate for 64 bytes.
fn crc32(bytes: &[u8]) -> u32 {
    let mut crc = u32::MAX;
    for byte in bytes {
        crc ^= u32::from(*byte);
        for _ in 0..8 {
            crc = if crc & 1 == 1 {
                (crc >> 1) ^ 0xEDB8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

#[cfg(test)]
mod tests {
    use super::*;

    fn claimed() -> LeaseBlock {
        LeaseBlock {
            state: LeaseState::Claimed,
            lease_secs: 120,
            lease_gen: 7,
            claim_id: *b"0123456789abcdef",
            host_tag: *b"hosttag!",
            beat: 41,
            beat_wall_ms: 1_764_700_000_000,
        }
    }

    fn reseal(bytes: &mut [u8; LEASE_LEN]) {
        let crc = crc32(&bytes[..CRC_END]);
        bytes[CRC_END..].copy_from_slice(&crc.to_le_bytes());
    }

    #[test]
    fn the_crc_matches_the_standard_check_vector() {
        assert_eq!(crc32(b"123456789"), 0xCBF4_3926);
    }

    #[test]
    fn a_block_round_trips_and_is_one_sector_fragment() {
        for block in [claimed(), LeaseBlock::free(8, 120)] {
            assert_eq!(decode(&block.encode()), LeaseRead::Block(block));
        }
        assert_eq!(LEASE_LEN, 64);
        assert_eq!(LEASE_OFFSET, 64);
    }

    #[test]
    fn the_checked_in_vector_pins_the_byte_layout() {
        let bytes = claimed().encode();
        assert_eq!(&bytes[..8], [1, 1, 0, 0, 120, 0, 0, 0]);
        assert_eq!(&bytes[8..16], 7u64.to_le_bytes());
        assert_eq!(&bytes[16..32], b"0123456789abcdef");
        assert_eq!(&bytes[32..40], b"hosttag!");
        assert_eq!(&bytes[40..48], 41u64.to_le_bytes());
        assert_eq!(&bytes[48..56], 1_764_700_000_000u64.to_le_bytes());
        assert_eq!(&bytes[56..60], [0; 4]);
        assert_eq!(&bytes[60..], 0x71ac_df93u32.to_le_bytes());
    }

    #[test]
    fn a_flipped_bit_anywhere_is_corrupt_or_unknown_version() {
        let bytes = claimed().encode();
        for index in 0..LEASE_LEN {
            let mut damaged = bytes;
            damaged[index] ^= 0x01;
            let read = decode(&damaged);
            assert!(
                matches!(read, LeaseRead::Corrupt | LeaseRead::UnknownVersion),
                "byte {index}: {read:?}"
            );
        }
    }

    #[test]
    fn a_newer_version_is_an_unknown_holder_even_with_a_valid_crc() {
        let mut bytes = claimed().encode();
        bytes[1] = 2;
        reseal(&mut bytes);
        assert_eq!(decode(&bytes), LeaseRead::UnknownVersion);
    }

    #[test]
    fn a_lease_length_out_of_range_reads_as_the_maximum() {
        for (declared, read) in [(29, 3600), (30, 30), (3600, 3600), (3601, 3600), (0, 3600)] {
            let mut bytes = claimed().encode();
            bytes[4..8].copy_from_slice(&(declared as u32).to_le_bytes());
            reseal(&mut bytes);
            let LeaseRead::Block(block) = decode(&bytes) else {
                panic!("{declared}");
            };
            assert_eq!(block.lease_secs, read, "{declared}");
        }
    }

    #[test]
    fn nonzero_reserved_bytes_with_a_valid_crc_are_ignored() {
        let mut bytes = claimed().encode();
        bytes[2] = 9;
        bytes[58] = 9;
        reseal(&mut bytes);
        assert_eq!(decode(&bytes), LeaseRead::Block(claimed()));
    }

    #[test]
    fn an_impossible_state_byte_is_corrupt() {
        let mut bytes = claimed().encode();
        bytes[0] = 2;
        reseal(&mut bytes);
        assert_eq!(decode(&bytes), LeaseRead::Corrupt);
    }

    #[test]
    fn a_region_of_zeros_is_not_a_block() {
        assert_eq!(decode(&[0; LEASE_LEN]), LeaseRead::UnknownVersion);
    }
}
