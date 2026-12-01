//! Chunked entries (A-10 rest, OQ-A12): `put` above the single-frame cap makes
//! `parts`, `get` reassembles them with per-part AEAD and order/length checks,
//! compaction copies and verifies them, a hostile INDEX over them is refused.

use super::fault::MemIo;
use super::image::commit_tail;
use super::stage::MAX_SINGLE_PAYLOAD;
use super::test_support::{Built, cheap_kdf, creds};
use super::*;
use kopek_crypto::archive::{Codec, Index, PART_LEN, Part, part_count};

fn built(encrypted: bool) -> Built {
    if encrypted {
        Built::encrypted()
    } else {
        Built::plain()
    }
}

/// Bytes that do not compress and differ from part to part.
fn blob(len: usize) -> Vec<u8> {
    let mut state = 0x2545_F491_4F6C_DD1Du64;
    (0..len)
        .map(|_| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            (state >> 24) as u8
        })
        .collect()
}

fn reopen(built: &Built, encrypted: bool) -> Archive<MemIo> {
    Archive::open_io(built.mem(), creds(encrypted)).unwrap()
}

/// `blob/x` of two full parts and a short third one, committed.
fn chunked(encrypted: bool) -> (Built, Vec<u8>) {
    let mut built = built(encrypted);
    built.archive.single_payload_max = 1024;
    let payload = blob(2 * PART_LEN + 5);
    built.put("blob/x", &payload, Codec::Raw).commit();
    (built, payload)
}

fn parts_of(archive: &Archive<MemIo>, id: &str) -> Vec<Part> {
    archive.index.entries[id].parts.clone()
}

/// Appends a new INDEX (and FOOTER) made by `edit` from the current one.
fn with_hostile_index(built: &Built, encrypted: bool, edit: impl FnOnce(&mut Index)) -> MemIo {
    let archive = reopen(built, encrypted);
    let mut index = archive.index.clone();
    edit(&mut index);
    index.generation += 1;
    let mut bytes = built.bytes().to_vec();
    let at = bytes.len() as u64;
    bytes.extend(commit_tail(&archive.header_bytes, &archive.sealing, &index, at).unwrap());
    MemIo(bytes)
}

#[test]
fn a_payload_over_the_single_frame_cap_is_split_and_read_back() {
    for encrypted in [false, true] {
        let (built, payload) = chunked(encrypted);
        let archive = reopen(&built, encrypted);
        let info = &archive.index.entries["blob/x"];
        assert_eq!(info.raw_len, payload.len() as u64);
        assert_eq!(info.parts.len(), 3);
        assert!(archive.get("blob/x").unwrap().unwrap().to_vec() == payload);
        assert_eq!(archive.stats().live_bytes, archive.index.live_bytes);
    }
}

#[test]
fn the_cap_is_the_single_frame_cap_not_the_part_size() {
    let mut built = Built::encrypted();
    built.put("blob/one", &vec![7u8; PART_LEN + 1], Codec::Zstd);
    built.put("blob/more", &vec![0u8; MAX_SINGLE_PAYLOAD + 1], Codec::Zstd);
    built.commit();
    let archive = reopen(&built, true);
    assert!(archive.index.entries["blob/one"].parts.is_empty());
    let more = &archive.index.entries["blob/more"];
    assert_eq!(Some(more.parts.len()), part_count(more.raw_len));
    assert!(
        archive.get("blob/more").unwrap().unwrap().to_vec() == vec![0u8; MAX_SINGLE_PAYLOAD + 1]
    );
}

#[test]
fn every_part_has_its_own_seq_and_a_chunked_entry_replaces_and_removes_like_any() {
    let (mut built, _) = chunked(true);
    let first: Vec<u64> = parts_of(&reopen(&built, true), "blob/x")
        .iter()
        .map(|part| part.seq)
        .collect();
    assert_eq!(first, [0, 1, 2]);
    built.put("blob/x", b"small now", Codec::Raw).commit();
    let archive = reopen(&built, true);
    assert!(archive.index.entries["blob/x"].parts.is_empty());
    assert_eq!(
        archive.get("blob/x").unwrap().unwrap().to_vec(),
        b"small now"
    );
    assert!(archive.stats().garbage_bytes > 2 * PART_LEN as u64);
    built.archive.remove("blob/x").unwrap();
    built.commit();
    assert!(reopen(&built, true).get("blob/x").unwrap().is_none());
}

#[test]
fn a_flipped_byte_in_any_part_is_secret() {
    let (built, _) = chunked(true);
    for part in parts_of(&reopen(&built, true), "blob/x") {
        let mut mem = built.mem();
        mem.0[part.offset as usize + 100] ^= 1;
        let archive = Archive::open_io(mem, creds(true)).unwrap();
        assert!(matches!(archive.get("blob/x"), Err(Error::Secret)));
    }
}

#[test]
fn reordered_repeated_or_foreign_parts_are_secret() {
    for encrypted in [false, true] {
        let (built, _) = chunked(encrypted);
        let swapped = |left: usize, right: usize| {
            with_hostile_index(&built, encrypted, |index| {
                index
                    .entries
                    .get_mut("blob/x")
                    .unwrap()
                    .parts
                    .swap(left, right);
            })
        };
        let repeated = with_hostile_index(&built, encrypted, |index| {
            let parts = &mut index.entries.get_mut("blob/x").unwrap().parts;
            parts[1] = parts[0].clone();
        });
        let reseq = with_hostile_index(&built, encrypted, |index| {
            let parts = &mut index.entries.get_mut("blob/x").unwrap().parts;
            let seq = parts[0].seq;
            parts[0].seq = parts[1].seq;
            parts[1].seq = seq;
        });
        let moved = with_hostile_index(&built, encrypted, |index| {
            let entry = index.entries["blob/x"].clone();
            index.entries.insert("blob/y".into(), entry);
        });
        for (name, mem, id) in [
            ("swap", swapped(0, 1), "blob/x"),
            ("swap last", swapped(1, 2), "blob/x"),
            ("repeat", repeated, "blob/x"),
            ("reseq", reseq, "blob/x"),
            ("under another id", moved, "blob/y"),
        ] {
            let archive = Archive::open_io(mem, creds(encrypted)).unwrap();
            assert!(
                matches!(archive.get(id), Err(Error::Secret)),
                "{name} {encrypted}"
            );
        }
    }
}

#[test]
fn a_length_that_disagrees_with_the_parts_is_refused() {
    let (built, payload) = chunked(true);
    let shorter = with_hostile_index(&built, true, |index| {
        index.entries.get_mut("blob/x").unwrap().raw_len -= 1;
    });
    let archive = Archive::open_io(shorter, creds(true)).unwrap();
    assert!(matches!(archive.get("blob/x"), Err(Error::Secret)));
    for raw_len in [0, payload.len() as u64 + PART_LEN as u64, u64::MAX] {
        let hostile = with_hostile_index(&built, true, |index| {
            index.entries.get_mut("blob/x").unwrap().raw_len = raw_len;
        });
        assert_ignored(&built, hostile, true);
    }
}

#[test]
fn a_part_missing_from_the_index_is_refused_at_open() {
    let (built, _) = chunked(true);
    let cut = with_hostile_index(&built, true, |index| {
        index.entries.get_mut("blob/x").unwrap().parts.pop();
    });
    assert_ignored(&built, cut, true);
}

#[test]
fn a_part_pointing_outside_the_committed_file_is_refused_not_read() {
    let (built, _) = chunked(false);
    let outside = with_hostile_index(&built, false, |index| {
        let parts = &mut index.entries.get_mut("blob/x").unwrap().parts;
        parts[2].offset = u64::MAX - 10;
    });
    assert_ignored(&built, outside, false);
}

/// A hostile INDEX that fails its checks is not taken: the reader stays on the
/// commit before it.
fn assert_ignored(built: &Built, hostile: MemIo, encrypted: bool) {
    let archive = Archive::open_io(hostile, creds(encrypted)).unwrap();
    assert_eq!(archive.generation(), reopen(built, encrypted).generation());
}

fn vault_with_parts(dir: &Path, encrypted: bool) -> (Archive<File>, Vec<u8>) {
    let mut archive =
        Archive::create(&dir.join("v.wallet"), creds(encrypted), cheap_kdf(), 0).unwrap();
    archive.single_payload_max = 1024;
    let payload = blob(PART_LEN + 7);
    archive.put("blob/x", &payload, Codec::Raw).unwrap();
    archive.put("doc/a", b"a", Codec::Raw).unwrap();
    archive.commit().unwrap();
    archive.put("doc/a", b"b", Codec::Raw).unwrap();
    archive.commit().unwrap();
    (archive, payload)
}

#[test]
fn compaction_copies_parts_and_the_copy_is_verified() {
    for encrypted in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let (mut archive, payload) = vault_with_parts(dir.path(), encrypted);
        let before = std::fs::metadata(dir.path().join("v.wallet"))
            .unwrap()
            .len();
        archive.compact().unwrap();
        assert!(
            std::fs::metadata(dir.path().join("v.wallet"))
                .unwrap()
                .len()
                < before
        );
        assert!(archive.get("blob/x").unwrap().unwrap().to_vec() == payload);
        let reopened = Archive::open(
            &dir.path().join("v.wallet"),
            creds(encrypted),
            OpenMode::ReadOnly,
        )
        .unwrap();
        assert!(reopened.get("blob/x").unwrap().unwrap().to_vec() == payload);
        assert_eq!(reopened.index.entries["blob/x"].parts.len(), 2);
    }
}

#[test]
fn compaction_refuses_a_damaged_part_and_leaves_the_vault_alone() {
    for encrypted in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let (mut archive, _) = vault_with_parts(dir.path(), encrypted);
        let path = dir.path().join("v.wallet");
        let part = archive.index.entries["blob/x"].parts[1].clone();
        let mut bytes = std::fs::read(&path).unwrap();
        bytes[part.offset as usize + 10] ^= 1;
        std::fs::write(&path, &bytes).unwrap();
        archive.io = File::options().read(true).write(true).open(&path).unwrap();
        assert!(archive.compact().is_err(), "{encrypted}");
        assert_eq!(std::fs::read(&path).unwrap(), bytes);
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}

#[test]
fn walking_a_chunked_entry_hands_over_one_part_at_a_time_in_order() {
    let (built, payload) = chunked(true);
    let archive = reopen(&built, true);
    let info = &archive.index.entries["blob/x"];
    let mut seen = Vec::new();
    let mut joined = Vec::new();
    archive
        .for_each_part(&archive.io, "blob/x", info, archive.committed_len, |part| {
            seen.push(part.len());
            joined.extend_from_slice(part);
            Ok(())
        })
        .unwrap();
    assert_eq!(seen, [PART_LEN, PART_LEN, 5]);
    assert!(joined == payload);
    let mut calls = 0;
    let stopped = archive.for_each_part(&archive.io, "blob/x", info, archive.committed_len, |_| {
        calls += 1;
        Err(Error::Secret)
    });
    assert!(stopped.is_err());
    assert_eq!(calls, 1);
}
