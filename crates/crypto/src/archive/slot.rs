//! Slots: the DEK wrapped under the KEK, in the slot region at file offset
//! 128. A slot is `[len u32][nonce 24][AEAD_KEK(DEK + zero padding) + tag]`,
//! one [`SLOT_LEN`] bucket each, AAD `HEADER || slot_index u64 LE || "slot"`.
//! A slot has no plaintext kind: the reader trial-decrypts in order, so
//! recovery and device slots can share the region later. Two password slots
//! (copy A and B) hold the same DEK; the password is wrong only when every
//! slot fails, and every failure is `Error::Secret`.

use rand::Rng;
use zeroize::Zeroizing;

use super::frame::{BUCKET, FRAMING, decrypt, encrypt};
use super::header::{ArchiveHeader, HEADER_LEN};
use crate::{KEY_LEN, NONCE_LEN};
use kopek_base::error::{Error, Result};

/// Every slot frame has this length.
pub const SLOT_LEN: usize = BUCKET;

fn slot_aad(header: &[u8; HEADER_LEN], index: u64) -> Vec<u8> {
    let mut aad = Vec::with_capacity(HEADER_LEN + 8 + 4);
    aad.extend_from_slice(header);
    aad.extend_from_slice(&index.to_le_bytes());
    aad.extend_from_slice(b"slot");
    aad
}

/// Wraps `dek` under `kek` as slot number `index`.
pub fn seal_slot(
    kek: &[u8; KEY_LEN],
    header: &[u8; HEADER_LEN],
    index: u64,
    dek: &[u8; KEY_LEN],
) -> Result<Vec<u8>> {
    let mut nonce = [0u8; NONCE_LEN];
    rand::rng().fill_bytes(&mut nonce);
    seal_slot_with_nonce(kek, header, index, dek, nonce)
}

fn seal_slot_with_nonce(
    kek: &[u8; KEY_LEN],
    header: &[u8; HEADER_LEN],
    index: u64,
    dek: &[u8; KEY_LEN],
    nonce: [u8; NONCE_LEN],
) -> Result<Vec<u8>> {
    let mut plaintext = Zeroizing::new(vec![0u8; SLOT_LEN - FRAMING]);
    plaintext[..KEY_LEN].copy_from_slice(dek);
    encrypt(kek, &slot_aad(header, index), &plaintext, nonce)
}

/// The DEK in slot number `index`, or `Secret`.
pub fn open_slot(
    kek: &[u8; KEY_LEN],
    header: &[u8; HEADER_LEN],
    index: u64,
    bytes: &[u8],
) -> Result<Zeroizing<[u8; KEY_LEN]>> {
    if bytes.len() != SLOT_LEN {
        return Err(Error::Secret);
    }
    let plaintext = Zeroizing::new(decrypt(kek, &slot_aad(header, index), bytes)?);
    let (dek, padding) = plaintext.split_at(KEY_LEN);
    if padding.iter().any(|byte| *byte != 0) {
        return Err(Error::Secret);
    }
    let mut out = Zeroizing::new([0u8; KEY_LEN]);
    out.copy_from_slice(dek);
    Ok(out)
}

/// The whole slot region of a new encrypted archive: `header.slot_count`
/// password slots, all wrapping `dek`.
pub fn seal_password_slots(
    kek: &[u8; KEY_LEN],
    header: &ArchiveHeader,
    dek: &[u8; KEY_LEN],
) -> Result<Vec<u8>> {
    if header.is_plain() || header.slot_count < 2 {
        return Err(Error::Unsupported);
    }
    let header_bytes = header.bytes();
    let mut region = Vec::with_capacity(usize::from(header.slot_count) * SLOT_LEN);
    for index in 0..u64::from(header.slot_count) {
        region.extend_from_slice(&seal_slot(kek, &header_bytes, index, dek)?);
    }
    Ok(region)
}

/// Trial-decrypts the slots of `region` in order (A, B, then any further
/// ones) and returns the first DEK that opens. All failing, or a region of
/// the wrong size, is `Secret`: the same answer as a wrong password.
pub fn open_slots(
    kek: &[u8; KEY_LEN],
    header: &ArchiveHeader,
    region: &[u8],
) -> Result<Zeroizing<[u8; KEY_LEN]>> {
    if header.is_plain() || region.len() != usize::from(header.slot_count) * SLOT_LEN {
        return Err(Error::Secret);
    }
    let header_bytes = header.bytes();
    region
        .chunks(SLOT_LEN)
        .zip(0u64..)
        .find_map(|(bytes, index)| open_slot(kek, &header_bytes, index, bytes).ok())
        .ok_or(Error::Secret)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::kdf_profile::KdfParams;
    use sha2::{Digest, Sha256};

    const KEK: [u8; KEY_LEN] = [4; KEY_LEN];
    const DEK: [u8; KEY_LEN] = [8; KEY_LEN];

    fn header() -> ArchiveHeader {
        ArchiveHeader::encrypted(KdfParams::STANDARD, [3; 16], [9; 16], 2)
    }

    fn region() -> Vec<u8> {
        seal_password_slots(&KEK, &header(), &DEK).unwrap()
    }

    #[test]
    fn the_region_holds_two_equal_length_slots_with_one_dek() {
        let region = region();
        assert_eq!(region.len(), 2 * SLOT_LEN);
        assert_ne!(region[..SLOT_LEN], region[SLOT_LEN..]);
        assert_eq!(*open_slots(&KEK, &header(), &region).unwrap(), DEK);
        let header_bytes = header().bytes();
        for (index, slot) in region.chunks(SLOT_LEN).enumerate() {
            assert_eq!(
                *open_slot(&KEK, &header_bytes, index as u64, slot).unwrap(),
                DEK
            );
        }
    }

    #[test]
    fn a_corrupt_copy_a_opens_through_b_and_both_corrupt_is_secret() {
        let mut region = region();
        region[100] ^= 1;
        assert_eq!(*open_slots(&KEK, &header(), &region).unwrap(), DEK);
        region[SLOT_LEN + 100] ^= 1;
        assert!(matches!(
            open_slots(&KEK, &header(), &region),
            Err(Error::Secret)
        ));
    }

    #[test]
    fn a_wrong_password_and_a_tamper_give_the_same_answer() {
        let region = region();
        let wrong = open_slots(&[5; KEY_LEN], &header(), &region).unwrap_err();
        let mut tampered = region.clone();
        tampered[10] ^= 1;
        tampered[SLOT_LEN + 10] ^= 1;
        let damaged = open_slots(&KEK, &header(), &tampered).unwrap_err();
        assert!(matches!(wrong, Error::Secret));
        assert_eq!(format!("{wrong:?}"), format!("{damaged:?}"));
    }

    #[test]
    fn every_byte_of_a_slot_is_authenticated() {
        let header_bytes = header().bytes();
        let slot = seal_slot(&KEK, &header_bytes, 0, &DEK).unwrap();
        for position in 0..slot.len() {
            let mut damaged = slot.clone();
            damaged[position] ^= 1;
            assert!(
                open_slot(&KEK, &header_bytes, 0, &damaged).is_err(),
                "{position}"
            );
        }
        assert!(open_slot(&KEK, &header_bytes, 0, &slot[..SLOT_LEN - 1]).is_err());
    }

    #[test]
    fn a_slot_is_bound_to_its_header_and_its_index() {
        let region = region();
        let other = ArchiveHeader::encrypted(KdfParams::STANDARD, [3; 16], [10; 16], 2);
        assert!(matches!(
            open_slots(&KEK, &other, &region),
            Err(Error::Secret)
        ));
        let header_bytes = header().bytes();
        assert!(open_slot(&KEK, &header_bytes, 1, &region[..SLOT_LEN]).is_err());
        let swapped = [&region[SLOT_LEN..], &region[..SLOT_LEN]].concat();
        assert!(
            open_slots(&KEK, &header(), &swapped).is_err(),
            "swap A and B"
        );
    }

    #[test]
    fn extra_slots_are_tried_in_order() {
        let header = ArchiveHeader::encrypted(KdfParams::STANDARD, [3; 16], [9; 16], 3);
        let header_bytes = header.bytes();
        let mut region = Vec::new();
        for index in 0..2 {
            region.extend(seal_slot(&[1; KEY_LEN], &header_bytes, index, &[1; KEY_LEN]).unwrap());
        }
        region.extend(seal_slot(&KEK, &header_bytes, 2, &DEK).unwrap());
        assert_eq!(*open_slots(&KEK, &header, &region).unwrap(), DEK);
        assert!(open_slots(&KEK, &header, &region[..2 * SLOT_LEN]).is_err());
    }

    #[test]
    fn a_plain_header_has_no_slots() {
        let plain = ArchiveHeader::plain([1; 16]);
        assert!(seal_password_slots(&KEK, &plain, &DEK).is_err());
        assert!(matches!(open_slots(&KEK, &plain, &[]), Err(Error::Secret)));
    }

    #[test]
    fn the_slot_format_vector() {
        let slot = seal_slot_with_nonce(&KEK, &header().bytes(), 0, &DEK, [6; NONCE_LEN]).unwrap();
        assert_eq!(&slot[..4], &((SLOT_LEN - 4) as u32).to_le_bytes());
        assert_eq!(&slot[4..28], &[6u8; NONCE_LEN]);
        let digest: String = Sha256::digest(&slot)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        assert_eq!(
            digest,
            "95c559a06045bc185d8b42d804ec49aa592584cc5b0d9b2d9f7935be355b5b55"
        );
    }

    #[test]
    fn the_dek_is_not_in_the_clear() {
        let slot = seal_slot(&KEK, &header().bytes(), 0, &DEK).unwrap();
        assert!(!slot.windows(KEY_LEN).any(|window| window == DEK));
    }
}
