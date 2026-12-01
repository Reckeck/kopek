//! The backward scan keeps the prev-chain rule (review M1): an INDEX found
//! by the scan is newer than the one its `prev_index` names.

use super::image::commit_tail;
use super::locate::locate_index;
use super::test_support::Built;
use kopek_crypto::archive::Codec;

const GARBAGE: [u8; 40] = [0xCD; 40];

/// A two-commit plain archive with a forged third commit of `generation`
/// chained to the real last one, then garbage so only the scan finds commits.
fn forged(generation_offset: u64) -> (Built, super::Located) {
    let mut built = Built::plain();
    built.put("doc/a", b"one", Codec::Raw);
    built.commit();
    let real_generation = built.archive.index.generation;
    let real_offset = built.index_offset();
    let mut index = built.archive.index.clone();
    index.generation = real_generation + generation_offset;
    index.prev_index = real_offset;
    let cursor = built.len() as u64;
    let tail = commit_tail(
        &built.archive.header_bytes,
        &built.archive.sealing,
        &index,
        cursor,
    )
    .unwrap();
    built.archive.io.0.extend_from_slice(&tail);
    built.archive.io.0.extend_from_slice(&GARBAGE);
    let located = locate_index(
        &built.archive.io,
        &built.archive.header_bytes,
        &built.archive.sealing,
        built.archive.frames_start,
    )
    .unwrap();
    (built, located)
}

#[test]
fn the_scan_refuses_an_index_not_newer_than_its_previous_one() {
    let (built, located) = forged(0);
    assert_eq!(located.index.generation, built.archive.index.generation);
    assert_eq!(located.index_offset, built.index_offset());
}

#[test]
fn the_scan_takes_an_index_newer_than_its_previous_one() {
    let (built, located) = forged(1);
    assert_eq!(located.index.generation, built.archive.index.generation + 1);
    assert!(located.index_offset > built.index_offset());
}
