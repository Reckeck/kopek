//! The frame of an archive without a password (KDF_NONE):
//! `[len u32 LE][codec u8][payload][sha256 32]`, `len` counting what follows it.
//! The checksum is `sha256(AAD || codec || payload)`, so a frame moved or
//! replayed under another header, seq or id fails like an encrypted one. It
//! detects damage, not an active attacker (as today's KDF_NONE). No padding.

use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

use super::codec::Codec;
use super::frame::{FrameAad, MAX_FRAME_LEN};
use kopek_base::error::{Error, Result};

const LEN_FIELD: usize = 4;
const SUM_LEN: usize = 32;
const MIN_LEN: usize = 1 + SUM_LEN;

/// Seals `payload` (compressed first when `codec` is `Zstd`) into one plain frame.
pub fn seal_plain_frame(aad: &FrameAad<'_>, codec: Codec, payload: &[u8]) -> Result<Vec<u8>> {
    let stored = codec.encode(payload)?;
    let len = u32::try_from(1 + stored.len() + SUM_LEN)
        .map_err(|_| Error::Crypto("frame too large".into()))?;
    let mut frame = Vec::with_capacity(LEN_FIELD + 1 + stored.len() + SUM_LEN);
    frame.extend_from_slice(&len.to_le_bytes());
    frame.push(codec.byte());
    frame.extend_from_slice(&stored);
    frame.extend_from_slice(&checksum(aad, codec.byte(), &stored));
    Ok(frame)
}

/// Opens a plain frame; `raw_len` as in `open_frame`. Every defect is
/// `Error::Secret`.
pub fn open_plain_frame(
    aad: &FrameAad<'_>,
    bytes: &[u8],
    raw_len: usize,
) -> Result<Zeroizing<Vec<u8>>> {
    let (codec, stored) = verified_parts(aad, bytes)?;
    codec.decode(stored, raw_len)
}

/// [`open_plain_frame`] for a frame whose payload length is recorded nowhere
/// else (the INDEX): any length up to `max_raw_len` is accepted.
pub fn open_plain_frame_up_to(
    aad: &FrameAad<'_>,
    bytes: &[u8],
    max_raw_len: usize,
) -> Result<Zeroizing<Vec<u8>>> {
    let (codec, stored) = verified_parts(aad, bytes)?;
    codec.decode_up_to(stored, max_raw_len)
}

/// The codec and stored bytes of a frame whose length field and checksum hold.
fn verified_parts<'a>(aad: &FrameAad<'_>, bytes: &'a [u8]) -> Result<(Codec, &'a [u8])> {
    if bytes.len() < LEN_FIELD + MIN_LEN || bytes.len() > MAX_FRAME_LEN + LEN_FIELD {
        return Err(Error::Secret);
    }
    let declared = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
    if usize::try_from(declared).ok() != Some(bytes.len() - LEN_FIELD) {
        return Err(Error::Secret);
    }
    let codec_byte = bytes[LEN_FIELD];
    let codec = Codec::from_byte(codec_byte).ok_or(Error::Secret)?;
    let (stored, sum) = bytes[LEN_FIELD + 1..].split_at(bytes.len() - LEN_FIELD - MIN_LEN);
    if checksum(aad, codec_byte, stored).as_slice() != sum {
        return Err(Error::Secret);
    }
    Ok((codec, stored))
}

fn checksum(aad: &FrameAad<'_>, codec: u8, stored: &[u8]) -> [u8; SUM_LEN] {
    let mut hasher = Sha256::new();
    hasher.update(aad.bytes());
    hasher.update([codec]);
    hasher.update(stored);
    hasher.finalize().into()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::KEY_LEN;
    use crate::archive::frame::{BUCKET, open_frame, seal_frame};
    use crate::archive::header::{ArchiveHeader, HEADER_LEN};
    use crate::archive::keys::{ArchiveKeys, KeyClass};

    const HEADER: [u8; HEADER_LEN] = [0x33; HEADER_LEN];

    fn aad(seq: u64, id: &str) -> FrameAad<'_> {
        FrameAad {
            header: &HEADER,
            seq,
            id,
        }
    }

    #[test]
    fn a_plain_frame_round_trips_without_padding() {
        let frame = seal_plain_frame(&aad(1, "doc/a"), Codec::Raw, b"hello").unwrap();
        assert_eq!(frame.len(), 4 + 1 + 5 + 32);
        assert_eq!(
            open_plain_frame(&aad(1, "doc/a"), &frame, 5)
                .unwrap()
                .to_vec(),
            b"hello"
        );
        let empty = seal_plain_frame(&aad(1, "e"), Codec::Raw, b"").unwrap();
        assert_eq!(
            open_plain_frame(&aad(1, "e"), &empty, 0).unwrap().to_vec(),
            b""
        );
    }

    #[test]
    fn an_unsized_plain_open_accepts_any_length_up_to_the_cap() {
        let frame = seal_plain_frame(&aad(1, "e"), Codec::Raw, b"hello").unwrap();
        assert_eq!(
            open_plain_frame_up_to(&aad(1, "e"), &frame, 1000)
                .unwrap()
                .to_vec(),
            b"hello"
        );
        assert!(matches!(
            open_plain_frame_up_to(&aad(1, "e"), &frame, 4),
            Err(Error::Secret)
        ));
    }

    #[test]
    fn the_plain_frame_format_vector() {
        let frame = seal_plain_frame(&aad(5, "doc/meta"), Codec::Raw, b"hi").unwrap();
        assert_eq!(&frame[..7], &[35, 0, 0, 0, 0, b'h', b'i']);
        let sum: String = Sha256::digest(&frame[7..])
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        assert_eq!(sum.len(), 64);
        let mut hasher = Sha256::new();
        hasher.update(HEADER);
        hasher.update(5u64.to_le_bytes());
        hasher.update(b"doc/meta");
        hasher.update([0u8]);
        hasher.update(b"hi");
        assert_eq!(&frame[7..], hasher.finalize().as_slice());
    }

    #[test]
    fn one_flipped_byte_anywhere_fails() {
        let frame = seal_plain_frame(&aad(2, "doc/x"), Codec::Raw, b"payload").unwrap();
        for position in 0..frame.len() {
            let mut damaged = frame.clone();
            damaged[position] ^= 0x01;
            assert!(
                matches!(
                    open_plain_frame(&aad(2, "doc/x"), &damaged, 7),
                    Err(Error::Secret)
                ),
                "byte {position}"
            );
        }
    }

    #[test]
    fn a_cut_or_longer_frame_fails() {
        let frame = seal_plain_frame(&aad(2, "x"), Codec::Raw, b"payload").unwrap();
        for cut in [0, 3, 10, frame.len() - 1] {
            assert!(open_plain_frame(&aad(2, "x"), &frame[..cut], 7).is_err());
        }
        let mut longer = frame.clone();
        longer.push(0);
        assert!(open_plain_frame(&aad(2, "x"), &longer, 7).is_err());
    }

    #[test]
    fn a_swapped_or_replayed_frame_fails() {
        let frame = seal_plain_frame(&aad(2, "doc/a"), Codec::Raw, b"payload").unwrap();
        assert!(
            open_plain_frame(&aad(3, "doc/a"), &frame, 7).is_err(),
            "seq"
        );
        assert!(open_plain_frame(&aad(2, "doc/b"), &frame, 7).is_err(), "id");
        let other = [0x44u8; HEADER_LEN];
        let moved = FrameAad {
            header: &other,
            seq: 2,
            id: "doc/a",
        };
        assert!(open_plain_frame(&moved, &frame, 7).is_err(), "header");
        let swapped = seal_plain_frame(&aad(2, "doc/b"), Codec::Raw, b"other!!").unwrap();
        assert!(
            open_plain_frame(&aad(2, "doc/a"), &swapped, 7).is_err(),
            "swap"
        );
    }

    #[test]
    fn zstd_round_trips_and_a_lying_raw_len_aborts() {
        let payload = vec![b'z'; 1 << 20];
        let frame = seal_plain_frame(&aad(1, "e"), Codec::Zstd, &payload).unwrap();
        assert!(frame.len() < 1000);
        assert_eq!(
            open_plain_frame(&aad(1, "e"), &frame, payload.len())
                .unwrap()
                .to_vec(),
            payload
        );
        assert!(open_plain_frame(&aad(1, "e"), &frame, 1000).is_err());
        assert!(open_plain_frame(&aad(1, "e"), &frame, payload.len() + 1).is_err());
    }

    #[test]
    fn an_unknown_codec_is_refused_even_with_a_valid_checksum() {
        let mut frame = seal_plain_frame(&aad(1, "e"), Codec::Raw, b"x").unwrap();
        frame[4] = 9;
        let sum = checksum(&aad(1, "e"), 9, b"x");
        let end = frame.len();
        frame[end - 32..].copy_from_slice(&sum);
        assert!(open_plain_frame(&aad(1, "e"), &frame, 1).is_err());
    }

    #[test]
    fn a_plain_and_an_encrypted_frame_never_open_as_each_other() {
        let keys = ArchiveKeys::from_dek(&[1u8; KEY_LEN]).unwrap();
        let encrypted =
            seal_frame(&keys, &KeyClass::Entry, &aad(1, "e"), Codec::Raw, b"x").unwrap();
        assert_eq!(encrypted.len() % BUCKET, 0);
        assert!(open_plain_frame(&aad(1, "e"), &encrypted, 1).is_err());
        let plain = seal_plain_frame(&aad(1, "e"), Codec::Raw, b"x").unwrap();
        assert!(open_frame(&keys, &KeyClass::Entry, &aad(1, "e"), &plain, 1).is_err());
        assert!(ArchiveHeader::plain([1; 16]).is_plain());
    }
}
