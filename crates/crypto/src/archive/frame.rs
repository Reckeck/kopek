//! One encrypted frame: `[len u32 LE][nonce 24][ciphertext + tag 16]`.
//!
//! Plaintext: `[codec u8][payload_len u32 LE][payload][zero padding]`, padded
//! so the whole frame is a multiple of [`BUCKET`] (a 4 KiB floor for every
//! frame). AAD: `HEADER(64) || seq u64 LE || entry_id`: a frame moved or
//! replayed under another header, seq or id fails the AEAD. Every failure,
//! authentic-but-malformed included, is [`Error::Secret`]: one answer, no oracle.

use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use rand::Rng;
use zeroize::Zeroizing;

use super::codec::Codec;
use super::header::HEADER_LEN;
use super::keys::{ArchiveKeys, KeyClass};
use crate::{KEY_LEN, NONCE_LEN, TAG_LEN};
use kopek_base::error::{Error, Result};

/// Every frame is a whole number of buckets.
pub const BUCKET: usize = 4096;
/// A reader refuses a larger `len` for a non-blob entry before it allocates.
pub const MAX_FRAME_LEN: usize = 64 * 1024 * 1024;

const LEN_FIELD: usize = 4;
pub(super) const FRAMING: usize = LEN_FIELD + NONCE_LEN + TAG_LEN;
const PLAIN_HEAD: usize = 1 + 4;

/// What binds a frame to its place: the header, the writer's `seq` and the entry id.
pub struct FrameAad<'a> {
    pub header: &'a [u8; HEADER_LEN],
    pub seq: u64,
    pub id: &'a str,
}

impl FrameAad<'_> {
    pub(super) fn bytes(&self) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(HEADER_LEN + 8 + self.id.len());
        bytes.extend_from_slice(self.header);
        bytes.extend_from_slice(&self.seq.to_le_bytes());
        bytes.extend_from_slice(self.id.as_bytes());
        bytes
    }
}

/// Seals `payload` (compressed first when `codec` is `Zstd`) into one frame.
pub fn seal_frame(
    keys: &ArchiveKeys,
    class: &KeyClass,
    aad: &FrameAad<'_>,
    codec: Codec,
    payload: &[u8],
) -> Result<Vec<u8>> {
    let mut nonce = [0u8; NONCE_LEN];
    rand::rng().fill_bytes(&mut nonce);
    seal_with_nonce(keys.key(class), aad, codec, payload, nonce)
}

/// Opens a frame. `raw_len` is the entry's length from the INDEX: the decoded
/// payload must be exactly that long, and a zstd stream is cut off at it (the
/// bomb guard).
pub fn open_frame(
    keys: &ArchiveKeys,
    class: &KeyClass,
    aad: &FrameAad<'_>,
    bytes: &[u8],
    raw_len: usize,
) -> Result<Zeroizing<Vec<u8>>> {
    let plaintext = decrypt(keys.key(class), &aad.bytes(), bytes)?;
    let (codec, stored) = split_plaintext(&plaintext)?;
    codec.decode(stored, raw_len)
}

/// [`open_frame`] for a frame whose payload length is recorded nowhere else
/// (the INDEX): any length up to `max_raw_len` is accepted.
pub fn open_frame_up_to(
    keys: &ArchiveKeys,
    class: &KeyClass,
    aad: &FrameAad<'_>,
    bytes: &[u8],
    max_raw_len: usize,
) -> Result<Zeroizing<Vec<u8>>> {
    let plaintext = decrypt(keys.key(class), &aad.bytes(), bytes)?;
    let (codec, stored) = split_plaintext(&plaintext)?;
    codec.decode_up_to(stored, max_raw_len)
}

fn seal_with_nonce(
    key: &[u8; KEY_LEN],
    aad: &FrameAad<'_>,
    codec: Codec,
    payload: &[u8],
    nonce: [u8; NONCE_LEN],
) -> Result<Vec<u8>> {
    let stored = codec.encode(payload)?;
    let stored_len =
        u32::try_from(stored.len()).map_err(|_| Error::Crypto("payload too large".into()))?;
    let mut plaintext = Zeroizing::new(Vec::with_capacity(PLAIN_HEAD + stored.len()));
    plaintext.push(codec.byte());
    plaintext.extend_from_slice(&stored_len.to_le_bytes());
    plaintext.extend_from_slice(&stored);
    let frame_len = (FRAMING + plaintext.len()).div_ceil(BUCKET) * BUCKET;
    plaintext.resize(frame_len - FRAMING, 0);
    encrypt(key, &aad.bytes(), &plaintext, nonce)
}

/// `[len][nonce][ciphertext + tag]` of `plaintext` under `key` and the AAD bytes.
pub(super) fn encrypt(
    key: &[u8; KEY_LEN],
    aad: &[u8],
    plaintext: &[u8],
    nonce: [u8; NONCE_LEN],
) -> Result<Vec<u8>> {
    let cipher = cipher_for(key)?;
    let ciphertext = cipher
        .encrypt(
            &XNonce::from(nonce),
            Payload {
                msg: plaintext,
                aad,
            },
        )
        .map_err(|_| Error::Crypto("encryption failed".into()))?;
    let len = u32::try_from(NONCE_LEN + ciphertext.len())
        .map_err(|_| Error::Crypto("frame too large".into()))?;
    let mut frame = Vec::with_capacity(LEN_FIELD + NONCE_LEN + ciphertext.len());
    frame.extend_from_slice(&len.to_le_bytes());
    frame.extend_from_slice(&nonce);
    frame.extend_from_slice(&ciphertext);
    Ok(frame)
}

/// The plaintext of one `[len][nonce][ciphertext + tag]` frame; every defect is `Secret`.
pub(super) fn decrypt(key: &[u8; KEY_LEN], aad: &[u8], bytes: &[u8]) -> Result<Zeroizing<Vec<u8>>> {
    if bytes.len() < FRAMING || bytes.len() > MAX_FRAME_LEN + LEN_FIELD {
        return Err(Error::Secret);
    }
    let declared = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
    if usize::try_from(declared).ok() != Some(bytes.len() - LEN_FIELD) {
        return Err(Error::Secret);
    }
    let nonce: [u8; NONCE_LEN] = bytes[LEN_FIELD..LEN_FIELD + NONCE_LEN]
        .try_into()
        .map_err(|_| Error::Secret)?;
    cipher_for(key)?
        .decrypt(
            &XNonce::from(nonce),
            Payload {
                msg: &bytes[LEN_FIELD + NONCE_LEN..],
                aad,
            },
        )
        .map(Zeroizing::new)
        .map_err(|_| Error::Secret)
}

/// The codec and the stored bytes of a decrypted plaintext; the padding must be zero.
fn split_plaintext(plaintext: &[u8]) -> Result<(Codec, &[u8])> {
    let head: &[u8; PLAIN_HEAD] = plaintext
        .get(..PLAIN_HEAD)
        .and_then(|head| head.try_into().ok())
        .ok_or(Error::Secret)?;
    let codec = Codec::from_byte(head[0]).ok_or(Error::Secret)?;
    let stored_len = u32::from_le_bytes([head[1], head[2], head[3], head[4]]) as usize;
    let end = PLAIN_HEAD.checked_add(stored_len).ok_or(Error::Secret)?;
    let stored = plaintext.get(PLAIN_HEAD..end).ok_or(Error::Secret)?;
    if plaintext[end..].iter().any(|byte| *byte != 0) {
        return Err(Error::Secret);
    }
    Ok((codec, stored))
}

fn cipher_for(key: &[u8; KEY_LEN]) -> Result<XChaCha20Poly1305> {
    XChaCha20Poly1305::new_from_slice(key).map_err(|_| Error::Crypto("invalid key length".into()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};

    const HEADER: [u8; HEADER_LEN] = [0x11; HEADER_LEN];

    fn keys() -> ArchiveKeys {
        ArchiveKeys::from_dek(&[1u8; KEY_LEN]).unwrap()
    }

    fn aad(seq: u64, id: &str) -> FrameAad<'_> {
        FrameAad {
            header: &HEADER,
            seq,
            id,
        }
    }

    fn seal(seq: u64, id: &str, payload: &[u8]) -> Vec<u8> {
        seal_frame(
            &keys(),
            &KeyClass::Entry,
            &aad(seq, id),
            Codec::Raw,
            payload,
        )
        .unwrap()
    }

    fn open(seq: u64, id: &str, frame: &[u8], raw_len: usize) -> Result<Vec<u8>> {
        open_frame(&keys(), &KeyClass::Entry, &aad(seq, id), frame, raw_len)
            .map(|plain| plain.to_vec())
    }

    #[test]
    fn a_frame_round_trips() {
        let frame = seal(5, "doc/meta", b"hello");
        assert_eq!(open(5, "doc/meta", &frame, 5).unwrap(), b"hello");
        let empty = seal(6, "doc/meta", b"");
        assert_eq!(open(6, "doc/meta", &empty, 0).unwrap(), b"");
    }

    #[test]
    fn every_frame_is_a_whole_number_of_buckets() {
        for len in [0, 1, 100, 4000, 4046, 4047, 4048, 4049, 10_000, 70_000] {
            let frame = seal(1, "e", &vec![7u8; len]);
            assert_eq!(frame.len() % BUCKET, 0, "payload {len}");
            assert!(frame.len() >= BUCKET);
            let declared = u32::from_le_bytes(frame[..4].try_into().unwrap()) as usize;
            assert_eq!(declared, frame.len() - 4);
        }
        assert_eq!(seal(1, "e", &[0u8; 4047]).len(), BUCKET);
        assert_eq!(seal(1, "e", &[0u8; 4048]).len(), 2 * BUCKET);
    }

    #[test]
    fn a_fresh_nonce_makes_equal_inputs_differ() {
        assert_ne!(seal(1, "e", b"same"), seal(1, "e", b"same"));
    }

    #[test]
    fn one_flipped_byte_anywhere_fails() {
        let frame = seal(2, "doc/x", b"payload");
        for position in 0..frame.len() {
            let mut damaged = frame.clone();
            damaged[position] ^= 0x01;
            assert!(
                matches!(open(2, "doc/x", &damaged, 7), Err(Error::Secret)),
                "byte {position}"
            );
        }
    }

    #[test]
    fn a_short_or_cut_frame_fails() {
        let frame = seal(2, "doc/x", b"payload");
        for cut in [0, 3, 43, 100, frame.len() - 1] {
            assert!(matches!(
                open(2, "doc/x", &frame[..cut], 7),
                Err(Error::Secret)
            ));
        }
        let mut longer = frame.clone();
        longer.push(0);
        assert!(matches!(open(2, "doc/x", &longer, 7), Err(Error::Secret)));
    }

    #[test]
    fn a_frame_moved_or_replayed_elsewhere_fails() {
        let frame = seal(2, "doc/a", b"payload");
        assert!(
            matches!(open(3, "doc/a", &frame, 7), Err(Error::Secret)),
            "seq"
        );
        assert!(
            matches!(open(2, "doc/b", &frame, 7), Err(Error::Secret)),
            "id"
        );
        let other_header = [0x22u8; HEADER_LEN];
        let moved = FrameAad {
            header: &other_header,
            seq: 2,
            id: "doc/a",
        };
        assert!(
            matches!(
                open_frame(&keys(), &KeyClass::Entry, &moved, &frame, 7),
                Err(Error::Secret)
            ),
            "header"
        );
        assert!(
            matches!(
                open_frame(&keys(), &KeyClass::Index, &aad(2, "doc/a"), &frame, 7),
                Err(Error::Secret)
            ),
            "key class"
        );
        let swapped = seal(2, "doc/b", b"other!!");
        assert!(
            matches!(open(2, "doc/a", &swapped, 7), Err(Error::Secret)),
            "swap"
        );
    }

    #[test]
    fn every_aad_component_is_bound_down_to_one_bit_and_one_off() {
        let frame = seal(2, "doc/a", b"payload");
        for position in 0..HEADER_LEN {
            let mut header = HEADER;
            header[position] ^= 1;
            let moved = FrameAad {
                header: &header,
                seq: 2,
                id: "doc/a",
            };
            assert!(
                open_frame(&keys(), &KeyClass::Entry, &moved, &frame, 7).is_err(),
                "header byte {position}"
            );
        }
        for seq in [1, 3, 0, u64::MAX] {
            assert!(open(seq, "doc/a", &frame, 7).is_err(), "seq {seq}");
        }
        for id in ["doc/", "doc/aa", "doc/A", "doc/a\0", ""] {
            assert!(open(2, id, &frame, 7).is_err(), "id {id:?}");
        }
        for raw_len in [0, 6, 8, usize::MAX] {
            assert!(
                open(2, "doc/a", &frame, raw_len).is_err(),
                "raw_len {raw_len}"
            );
        }
        assert_eq!(open(2, "doc/a", &frame, 7).unwrap(), b"payload");
    }

    #[test]
    fn a_custom_key_seals_apart_from_the_entry_key() {
        let class = KeyClass::Custom(zeroize::Zeroizing::new([9u8; KEY_LEN]));
        let frame = seal_frame(&keys(), &class, &aad(1, "blob/x"), Codec::Raw, b"blob").unwrap();
        assert_eq!(
            open_frame(&keys(), &class, &aad(1, "blob/x"), &frame, 4)
                .unwrap()
                .to_vec(),
            b"blob"
        );
        assert!(open_frame(&keys(), &KeyClass::Entry, &aad(1, "blob/x"), &frame, 4).is_err());
    }

    fn sealed_plaintext(plaintext: &[u8]) -> Vec<u8> {
        let mut padded = plaintext.to_vec();
        padded.resize(BUCKET - FRAMING, 0);
        encrypt(
            keys().key(&KeyClass::Entry),
            &aad(1, "e").bytes(),
            &padded,
            [3; NONCE_LEN],
        )
        .unwrap()
    }

    #[test]
    fn nonzero_padding_is_refused() {
        let mut plaintext = vec![0, 2, 0, 0, 0, b'h', b'i'];
        plaintext.push(1);
        assert!(matches!(
            open(1, "e", &sealed_plaintext(&plaintext), 2),
            Err(Error::Secret)
        ));
        let clean = vec![0, 2, 0, 0, 0, b'h', b'i'];
        assert_eq!(open(1, "e", &sealed_plaintext(&clean), 2).unwrap(), b"hi");
    }

    #[test]
    fn a_lying_inner_length_or_codec_is_refused() {
        let too_long = [0, 0xFF, 0xFF, 0xFF, 0xFF, 1];
        assert!(matches!(
            open(1, "e", &sealed_plaintext(&too_long), 1),
            Err(Error::Secret)
        ));
        let unknown_codec = [9, 0, 0, 0, 0];
        assert!(matches!(
            open(1, "e", &sealed_plaintext(&unknown_codec), 0),
            Err(Error::Secret)
        ));
        let no_head = [0, 1];
        assert!(matches!(
            open(1, "e", &sealed_plaintext(&no_head), 0),
            Err(Error::Secret)
        ));
    }

    #[test]
    fn an_unsized_open_accepts_any_length_up_to_the_cap() {
        let frame = seal(1, "e", b"hello");
        let open_up_to =
            |cap| open_frame_up_to(&keys(), &KeyClass::Entry, &aad(1, "e"), &frame, cap);
        assert_eq!(open_up_to(5).unwrap().to_vec(), b"hello");
        assert_eq!(open_up_to(1000).unwrap().to_vec(), b"hello");
        assert!(matches!(open_up_to(4), Err(Error::Secret)));
    }

    #[test]
    fn a_raw_len_that_disagrees_with_the_payload_is_refused() {
        let frame = seal(1, "e", b"hello");
        assert!(matches!(open(1, "e", &frame, 4), Err(Error::Secret)));
        assert!(matches!(open(1, "e", &frame, 6), Err(Error::Secret)));
    }

    #[test]
    fn zstd_round_trips_and_shrinks_compressible_data() {
        let payload = vec![b'a'; 1 << 20];
        let frame = seal_frame(
            &keys(),
            &KeyClass::Entry,
            &aad(1, "e"),
            Codec::Zstd,
            &payload,
        )
        .unwrap();
        assert!(frame.len() <= 2 * BUCKET, "frame is {}", frame.len());
        assert_eq!(frame.len() % BUCKET, 0);
        assert_eq!(open(1, "e", &frame, payload.len()).unwrap(), payload);
        let raw = seal_frame(
            &keys(),
            &KeyClass::Entry,
            &aad(1, "e"),
            Codec::Raw,
            &payload,
        )
        .unwrap();
        assert!(raw.len() > payload.len(), "the raw hint is kept");
    }

    #[test]
    fn a_zstd_stream_longer_than_raw_len_aborts() {
        let payload = vec![0u8; 1 << 20];
        let frame = seal_frame(
            &keys(),
            &KeyClass::Entry,
            &aad(1, "e"),
            Codec::Zstd,
            &payload,
        )
        .unwrap();
        assert!(matches!(open(1, "e", &frame, 1000), Err(Error::Secret)));
        assert!(matches!(
            open(1, "e", &frame, payload.len() + 1),
            Err(Error::Secret)
        ));
    }

    #[test]
    fn a_corrupt_zstd_stream_is_refused() {
        let mut plaintext = vec![1, 4, 0, 0, 0];
        plaintext.extend_from_slice(b"nope");
        assert!(matches!(
            open(1, "e", &sealed_plaintext(&plaintext), 4),
            Err(Error::Secret)
        ));
    }

    #[test]
    fn the_frame_format_vector() {
        let frame = seal_with_nonce(
            keys().key(&KeyClass::Entry),
            &aad(5, "doc/meta"),
            Codec::Raw,
            b"hello",
            [2; NONCE_LEN],
        )
        .unwrap();
        let digest: String = Sha256::digest(&frame)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        assert_eq!(&frame[..4], &((BUCKET - 4) as u32).to_le_bytes());
        assert_eq!(
            digest,
            "47db90a2686ff803e1c4a2ebde7041ef867cd9c8d0544b4e14e87940ca0c2592"
        );
    }
}
