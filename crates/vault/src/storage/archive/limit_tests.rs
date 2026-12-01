//! What the writer commits is what the reader accepts: a frame over the
//! reader's cap is refused by `put`/`commit` before anything is written.

use super::fault::MemIo;
use super::image::commit_tail;
use super::test_support::Built;
use super::*;
use kopek_crypto::archive::{Codec, EntryInfo, Index, MAX_FRAME_LEN, MAX_INDEX_LEN, SLOTS_OFFSET};

/// The most a `put` takes: the encrypted frame's fixed part (length field,
/// nonce, tag, codec byte and stored length) is 49 bytes.
const LARGEST_PAYLOAD: usize = MAX_FRAME_LEN - 49;

fn incompressible(len: usize) -> Vec<u8> {
    let mut state = 0x9E37_79B9_7F4A_7C15u64;
    (0..len)
        .map(|_| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            (state >> 24) as u8
        })
        .collect()
}

#[test]
fn the_largest_payload_is_committed_and_read_back() {
    let mut built = Built::encrypted();
    let payload = vec![0xA5u8; LARGEST_PAYLOAD];
    built.put("doc/big", &payload, Codec::Raw);
    built.commit();
    let reopened = Archive::open_io(
        MemIo(built.bytes().to_vec()),
        Creds::Password(super::test_support::PASSWORD),
    )
    .unwrap();
    assert!(reopened.get("doc/big").unwrap().unwrap() == payload);
}

#[test]
fn a_payload_over_the_frame_cap_is_refused_at_put() {
    let mut built = Built::encrypted();
    let payload = vec![0u8; LARGEST_PAYLOAD + 1];
    assert!(matches!(
        built.archive.put("doc/big", &payload, Codec::Raw),
        Err(Error::InvalidInput(_))
    ));
    assert!(!built.archive.has_pending());
}

#[test]
fn a_frame_that_grew_past_the_cap_is_refused_before_any_write_and_stays_staged() {
    for encrypted in [false, true] {
        let mut built = if encrypted {
            Built::encrypted()
        } else {
            Built::plain()
        };
        let before = built.bytes().to_vec();
        let noise = incompressible(LARGEST_PAYLOAD);
        built.archive.put("doc/noise", &noise, Codec::Zstd).unwrap();
        assert!(matches!(
            built.archive.commit(),
            Err(Error::InvalidInput(_))
        ));
        assert_eq!(built.bytes(), before.as_slice());
        assert!(built.archive.has_pending());
        built.put("doc/noise", b"small", Codec::Raw);
        built.commit();
        assert_eq!(built.archive.get("doc/noise").unwrap().unwrap(), b"small");
    }
}

/// An INDEX whose encoding is exactly `target` bytes.
fn index_encoding_to(target: usize) -> Index {
    fn entry() -> EntryInfo {
        EntryInfo {
            seq: 0,
            offset: SLOTS_OFFSET,
            len: 49,
            raw_len: 1,
            codec: Codec::Raw,
            parts: Vec::new(),
        }
    }
    fn index_of(full: usize, partial: &[usize]) -> Index {
        let mut index = Index::default();
        for number in 0..full {
            index.entries.insert(format!("e/{number:0>125}"), entry());
        }
        for (number, len) in partial.iter().enumerate() {
            index
                .entries
                .insert(format!("p{number}/{}", "x".repeat(len - 3)), entry());
        }
        index
    }
    let size = |full| index_of(full, &[]).encode().unwrap().len();
    let step = size(70_001) - size(70_000);
    let fixed = size(70_000) - 70_000 * step;
    let full = (target - fixed) / step - 1;
    let rest = target - size(full);
    let ids = rest - 2 * (step - 127);
    let index = index_of(full, &[ids / 2, ids - ids / 2]);
    assert_eq!(index.encode().unwrap().len(), target);
    index
}

#[test]
fn an_index_frame_over_the_footer_cap_is_refused_and_one_at_the_cap_is_not() {
    let built = Built::plain();
    let header = built.archive.header_bytes;
    let sealing = &built.archive.sealing;
    let plain_framing = 37;
    let at_cap = index_encoding_to(MAX_INDEX_LEN - plain_framing);
    let tail = commit_tail(&header, sealing, &at_cap, SLOTS_OFFSET).unwrap();
    assert!(tail.len() - 32 <= MAX_INDEX_LEN);
    let over = index_encoding_to(MAX_INDEX_LEN - plain_framing + 1);
    assert!(matches!(
        commit_tail(&header, sealing, &over, SLOTS_OFFSET),
        Err(Error::InvalidInput(_))
    ));
}
