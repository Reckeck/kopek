//! The 64-byte archive header, magic included (file offset 0..64). Its bytes
//! are the AAD of every frame. Bytes 64..128 are the lease block (mutable,
//! outside the AAD); slots start at 128.

use crate::kdf_profile::KdfParams;
use crate::{SALT_LEN, VAULT_MAGIC};
use kopek_base::error::{Error, Result};

pub const HEADER_LEN: usize = 64;
/// File offset of the lease block (vault-lock D9.2): reserved here.
pub const LEASE_OFFSET: u64 = 64;
pub const LEASE_LEN: usize = 64;
/// File offset of the first slot frame.
pub const SLOTS_OFFSET: u64 = LEASE_OFFSET + LEASE_LEN as u64;

const FILE_ID_LEN: usize = 16;
const ARCHIVE_VERSION: u16 = 3;
const FLAG_KDF_NONE: u16 = 1;
/// Fewest slots of an encrypted archive: password copy A and B.
const MIN_SLOTS: u8 = 2;

const OFF_VERSION: usize = 8;
const OFF_FLAGS: usize = 10;
const OFF_KDF_ID: usize = 12;
const OFF_MEM: usize = 13;
const OFF_ITERS: usize = 17;
const OFF_PAR: usize = 21;
const OFF_SALT: usize = 22;
const OFF_FILE_ID: usize = 38;
const OFF_SLOT_COUNT: usize = 54;
const OFF_RESERVED: usize = 55;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArchiveHeader {
    pub kdf: KdfParams,
    pub salt: [u8; SALT_LEN],
    pub file_id: [u8; FILE_ID_LEN],
    pub slot_count: u8,
}

impl ArchiveHeader {
    /// An encrypted archive with `slot_count` slots (at least two).
    pub fn encrypted(
        kdf: KdfParams,
        salt: [u8; SALT_LEN],
        file_id: [u8; FILE_ID_LEN],
        slot_count: u8,
    ) -> Self {
        Self {
            kdf,
            salt,
            file_id,
            slot_count,
        }
    }

    /// An archive without a password: no KDF, no salt, no slots.
    pub fn plain(file_id: [u8; FILE_ID_LEN]) -> Self {
        Self {
            kdf: KdfParams {
                id: crate::header::VaultHeader::KDF_NONE,
                mem_kib: 0,
                iters: 0,
                par: 0,
            },
            salt: [0; SALT_LEN],
            file_id,
            slot_count: 0,
        }
    }

    pub fn is_plain(&self) -> bool {
        self.kdf.id == crate::header::VaultHeader::KDF_NONE
    }

    /// Whether `head` (at least 12 bytes) is an archive and not a container
    /// 1 or 2 file: the version read as u32 is neither 1 nor 2, and its low
    /// half is 3. An archive with KDF_NONE reads as `0x0001_0003`.
    pub fn looks_like_archive(head: &[u8]) -> bool {
        head.len() >= OFF_KDF_ID
            && head.starts_with(VAULT_MAGIC)
            && matches!(le_u32(&head[OFF_VERSION..]), version if version != 1 && version != 2)
            && le_u16(&head[OFF_VERSION..]) == ARCHIVE_VERSION
    }

    pub fn bytes(&self) -> [u8; HEADER_LEN] {
        let mut bytes = [0u8; HEADER_LEN];
        bytes[..VAULT_MAGIC.len()].copy_from_slice(VAULT_MAGIC);
        bytes[OFF_VERSION..OFF_FLAGS].copy_from_slice(&ARCHIVE_VERSION.to_le_bytes());
        let flags = if self.is_plain() { FLAG_KDF_NONE } else { 0 };
        bytes[OFF_FLAGS..OFF_KDF_ID].copy_from_slice(&flags.to_le_bytes());
        bytes[OFF_KDF_ID] = self.kdf.id;
        bytes[OFF_MEM..OFF_ITERS].copy_from_slice(&self.kdf.mem_kib.to_le_bytes());
        bytes[OFF_ITERS..OFF_PAR].copy_from_slice(&self.kdf.iters.to_le_bytes());
        bytes[OFF_PAR] = self.kdf.par;
        bytes[OFF_SALT..OFF_FILE_ID].copy_from_slice(&self.salt);
        bytes[OFF_FILE_ID..OFF_SLOT_COUNT].copy_from_slice(&self.file_id);
        bytes[OFF_SLOT_COUNT] = self.slot_count;
        bytes
    }

    /// Parses the first 64 bytes. Anything this build does not know is
    /// `Unsupported` (a forward-compatible refusal, never a "wrong password");
    /// KDF fields outside the `KdfParams::check` limits are refused here, before
    /// any Argon2 runs.
    pub fn parse(bytes: &[u8]) -> Result<Self> {
        if bytes.len() < HEADER_LEN || !bytes.starts_with(VAULT_MAGIC) {
            return Err(Error::Unsupported);
        }
        if le_u16(&bytes[OFF_VERSION..]) != ARCHIVE_VERSION {
            return Err(Error::Unsupported);
        }
        let flags = le_u16(&bytes[OFF_FLAGS..]);
        let kdf = KdfParams {
            id: bytes[OFF_KDF_ID],
            mem_kib: le_u32(&bytes[OFF_MEM..]),
            iters: le_u32(&bytes[OFF_ITERS..]),
            par: bytes[OFF_PAR],
        };
        let mut salt = [0u8; SALT_LEN];
        salt.copy_from_slice(&bytes[OFF_SALT..OFF_FILE_ID]);
        let mut file_id = [0u8; FILE_ID_LEN];
        file_id.copy_from_slice(&bytes[OFF_FILE_ID..OFF_SLOT_COUNT]);
        let slot_count = bytes[OFF_SLOT_COUNT];
        let header = Self {
            kdf,
            salt,
            file_id,
            slot_count,
        };
        let known_id = header.is_plain() || kdf_id_is_encrypted(kdf.id);
        let flag_agrees = flags == if header.is_plain() { FLAG_KDF_NONE } else { 0 };
        if !known_id
            || !flag_agrees
            || bytes[OFF_RESERVED..HEADER_LEN]
                .iter()
                .any(|byte| *byte != 0)
        {
            return Err(Error::Unsupported);
        }
        if header.is_plain() {
            let clean = kdf.mem_kib == 0
                && kdf.iters == 0
                && kdf.par == 0
                && salt == [0; SALT_LEN]
                && slot_count == 0;
            return if clean {
                Ok(header)
            } else {
                Err(Error::Unsupported)
            };
        }
        if slot_count < MIN_SLOTS {
            return Err(Error::Unsupported);
        }
        kdf.check()?;
        Ok(header)
    }
}

fn kdf_id_is_encrypted(id: u8) -> bool {
    id == crate::header::VaultHeader::KDF_ARGON2ID
        || id == crate::header::VaultHeader::KDF_ARGON2ID_HARDENED
}

fn le_u16(bytes: &[u8]) -> u16 {
    u16::from_le_bytes([bytes[0], bytes[1]])
}

fn le_u32(bytes: &[u8]) -> u32 {
    u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::header::{VaultHeader, level_of_container};
    use crate::parse_file;

    fn encrypted() -> ArchiveHeader {
        ArchiveHeader::encrypted(KdfParams::STANDARD, [3; SALT_LEN], [9; FILE_ID_LEN], 2)
    }

    fn mutated(change: impl FnOnce(&mut [u8; HEADER_LEN])) -> Vec<u8> {
        let mut bytes = encrypted().bytes();
        change(&mut bytes);
        bytes.to_vec()
    }

    #[test]
    fn the_regions_of_the_file_are_fixed() {
        assert_eq!(HEADER_LEN, 64);
        assert_eq!((LEASE_OFFSET, LEASE_LEN, SLOTS_OFFSET), (64, 64, 128));
    }

    #[test]
    fn an_encrypted_and_a_plain_header_round_trip() {
        for header in [encrypted(), ArchiveHeader::plain([5; FILE_ID_LEN])] {
            assert_eq!(ArchiveHeader::parse(&header.bytes()).unwrap(), header);
        }
        let hardened = ArchiveHeader::encrypted(
            KdfParams::hardened(256 * 1024, 3, 1),
            [1; SALT_LEN],
            [2; FILE_ID_LEN],
            3,
        );
        assert_eq!(ArchiveHeader::parse(&hardened.bytes()).unwrap(), hardened);
    }

    #[test]
    fn the_layout_matches_the_spec_offsets() {
        let bytes = encrypted().bytes();
        assert_eq!(&bytes[..8], VAULT_MAGIC);
        assert_eq!(&bytes[8..12], &[3, 0, 0, 0]);
        assert_eq!(bytes[12], 0);
        assert_eq!(&bytes[22..38], &[3; 16]);
        assert_eq!(&bytes[38..54], &[9; 16]);
        assert_eq!(bytes[54], 2);
        assert!(bytes[55..].iter().all(|byte| *byte == 0));
        assert_eq!(&ArchiveHeader::plain([0; 16]).bytes()[8..12], &[3, 0, 1, 0]);
    }

    #[test]
    fn discrimination_from_container_1_and_2() {
        assert!(ArchiveHeader::looks_like_archive(&encrypted().bytes()));
        assert!(ArchiveHeader::looks_like_archive(
            &ArchiveHeader::plain([0; 16]).bytes()
        ));
        let old = crate::seal_plain_in_container(2, crate::SnapshotFormat::Pack, b"x");
        assert!(!ArchiveHeader::looks_like_archive(&old));
        let legacy = crate::seal_plain_in_container(1, crate::SnapshotFormat::Pack, b"x");
        assert!(!ArchiveHeader::looks_like_archive(&legacy));
        assert!(!ArchiveHeader::looks_like_archive(b"short"));
    }

    #[test]
    fn todays_reader_answers_unsupported_not_wrong_password() {
        let mut file = encrypted().bytes().to_vec();
        file.extend_from_slice(&[0u8; 128]);
        assert!(matches!(parse_file(&file), Err(Error::Unsupported)));
        assert!(matches!(level_of_container(&file), Err(Error::Unsupported)));
        let header = VaultHeader::from_bytes(&file[8..]).unwrap();
        assert!(!header.is_readable());
    }

    #[test]
    fn what_this_build_does_not_know_is_unsupported() {
        let cases: [(&str, Vec<u8>); 8] = [
            ("magic", mutated(|bytes| bytes[0] ^= 1)),
            ("version", mutated(|bytes| bytes[8] = 4)),
            ("flag bit above 0", mutated(|bytes| bytes[10] = 2)),
            ("flag without kdf none", mutated(|bytes| bytes[10] = 1)),
            ("kdf none without flag", mutated(|bytes| bytes[12] = 1)),
            ("unknown kdf id", mutated(|bytes| bytes[12] = 9)),
            ("reserved byte", mutated(|bytes| bytes[63] = 1)),
            ("too few slots", mutated(|bytes| bytes[54] = 1)),
        ];
        for (name, bytes) in cases {
            assert!(
                matches!(ArchiveHeader::parse(&bytes), Err(Error::Unsupported)),
                "{name}"
            );
        }
        assert!(matches!(
            ArchiveHeader::parse(&[0u8; 10]),
            Err(Error::Unsupported)
        ));
    }

    #[test]
    fn a_plain_header_must_be_all_zero_where_a_key_would_be() {
        let plain = ArchiveHeader::plain([4; 16]).bytes();
        for (offset, name) in [
            (13, "mem"),
            (17, "iters"),
            (21, "par"),
            (22, "salt"),
            (54, "slots"),
        ] {
            let mut bytes = plain;
            bytes[offset] = 1;
            assert!(
                matches!(ArchiveHeader::parse(&bytes), Err(Error::Unsupported)),
                "{name}"
            );
        }
    }

    #[test]
    fn kdf_fields_out_of_bounds_are_refused_before_argon2_runs() {
        let hostile: [(&str, Vec<u8>); 4] = [
            (
                "mem too big",
                mutated(|bytes| bytes[13..17].copy_from_slice(&u32::MAX.to_le_bytes())),
            ),
            (
                "mem too small",
                mutated(|bytes| bytes[13..17].copy_from_slice(&1u32.to_le_bytes())),
            ),
            (
                "iters",
                mutated(|bytes| bytes[17..21].copy_from_slice(&99u32.to_le_bytes())),
            ),
            ("par", mutated(|bytes| bytes[21] = 0)),
        ];
        for (name, bytes) in hostile {
            assert!(
                matches!(ArchiveHeader::parse(&bytes), Err(Error::Secret)),
                "{name}"
            );
        }
    }
}
