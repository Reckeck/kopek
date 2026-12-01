//! put / remove / commit: the fsync order, and the crash property (A-5): after
//! a fault at any write or fsync, or a write torn at any byte, `open` returns
//! the old generation or the new one, never a mix.

use std::collections::BTreeMap;

use super::fault::{Fault, FaultIo, FaultKind, IoOp, MemIo, fault_points};
use super::test_support::{Built, PASSWORD};
use super::*;
use kopek_crypto::archive::Codec;

type Snapshot = (u64, BTreeMap<String, Vec<u8>>);

fn snapshot<I: ArchiveIo>(archive: &Archive<I>) -> Snapshot {
    let ids: Vec<String> = archive.entries().map(|(id, _)| id.to_owned()).collect();
    let entries = ids
        .into_iter()
        .map(|id| {
            let payload = archive.get(&id).unwrap().unwrap().to_vec();
            (id, payload)
        })
        .collect();
    (archive.generation(), entries)
}

fn creds(encrypted: bool) -> Creds<'static> {
    if encrypted {
        Creds::Password(PASSWORD)
    } else {
        Creds::None
    }
}

fn base(encrypted: bool) -> Built {
    let mut built = if encrypted {
        Built::encrypted()
    } else {
        Built::plain()
    };
    built
        .put("doc/a", b"first a", Codec::Raw)
        .put("doc/b", &vec![7u8; 6000], Codec::Zstd)
        .commit();
    built
}

fn stage_change<I: ArchiveIo>(archive: &mut Archive<I>) {
    archive.put("doc/a", b"second a", Codec::Raw).unwrap();
    archive.put("doc/c", b"new c", Codec::Zstd).unwrap();
    archive.remove("doc/b").unwrap();
}

fn writer(built: &Built, encrypted: bool, fault: Option<Fault>) -> Archive<FaultIo<MemIo>> {
    let mut archive = Archive::open_io(FaultIo::new(built.mem(), fault), creds(encrypted)).unwrap();
    archive.mode = OpenMode::Write;
    stage_change(&mut archive);
    archive
}

fn open_bytes(bytes: Vec<u8>, encrypted: bool) -> Archive<MemIo> {
    Archive::open_io(MemIo(bytes), creds(encrypted)).unwrap()
}

/// Opens `bytes` for writing, commits one more entry, checks it is there.
fn a_following_commit_succeeds(bytes: Vec<u8>, encrypted: bool) {
    let mut archive =
        Archive::open_write_io(MemIo(bytes), creds(encrypted), |_, _, _| Ok(())).unwrap();
    let before = snapshot(&archive);
    archive
        .put("doc/z", b"after the crash", Codec::Raw)
        .unwrap();
    archive.commit().unwrap();
    let (generation, mut entries) = snapshot(&archive);
    assert_eq!(generation, before.0 + 1);
    assert_eq!(entries.remove("doc/z").unwrap(), b"after the crash");
    assert_eq!(entries, before.1);
}

#[test]
fn commit_makes_puts_and_removes_the_new_generation() {
    for encrypted in [false, true] {
        let mut built = base(encrypted);
        let (_, old_entries) = snapshot(&built.archive);
        let old_len = built.len();
        stage_change(&mut built.archive);
        assert!(built.archive.has_pending());
        let info = built.archive.commit().unwrap();
        assert_eq!(info.generation, 2);
        assert_eq!(info.frames_written, 2);
        assert_eq!(info.committed_len, built.len() as u64);
        assert!(!built.archive.has_pending());
        let reopened = open_bytes(built.bytes().to_vec(), encrypted);
        let (generation, entries) = snapshot(&reopened);
        assert_eq!(generation, 2);
        assert_eq!(entries["doc/a"], b"second a");
        assert_eq!(entries["doc/c"], b"new c");
        assert!(!entries.contains_key("doc/b"));
        assert_eq!(old_entries.len(), 2);
        let stats = reopened.stats();
        assert_eq!(stats.generation, 2);
        assert_eq!(stats.committed_len, built.len() as u64);
        let live: u64 = reopened
            .entries()
            .map(|(_, info)| u64::from(info.len))
            .sum();
        assert_eq!(stats.live_bytes, live);
        assert!(stats.garbage_bytes > 0);
        assert!(built.len() > old_len);
        assert_eq!(reopened.index.prev_index, built.archive.index.prev_index);
    }
}

#[test]
fn a_commit_without_changes_writes_nothing() {
    let mut built = base(false);
    let before = built.bytes().to_vec();
    assert_eq!(built.commit().frames_written, 0);
    built.archive.remove("doc/none").unwrap();
    assert_eq!(built.commit().generation, 1);
    assert_eq!(built.bytes(), before);
    assert!(!built.archive.has_pending());
}

#[test]
fn a_put_then_a_remove_of_the_same_id_is_a_remove() {
    let mut built = base(false);
    built.archive.put("doc/a", b"x", Codec::Raw).unwrap();
    built.archive.remove("doc/a").unwrap();
    built.commit();
    assert_eq!(built.archive.get("doc/a").unwrap(), None);
}

#[test]
fn staging_checks_the_id_and_a_read_only_archive_refuses_changes() {
    let mut built = base(false);
    assert!(matches!(
        built.archive.put("Bad Id", b"x", Codec::Raw),
        Err(Error::InvalidInput(_))
    ));
    assert!(matches!(
        built.archive.remove("/x"),
        Err(Error::InvalidInput(_))
    ));
    let mut read_only = open_bytes(built.bytes().to_vec(), false);
    assert!(read_only.put("doc/a", b"x", Codec::Raw).is_err());
    assert!(read_only.remove("doc/a").is_err());
    assert!(read_only.commit().is_err());
}

#[test]
fn the_fsync_order_is_frames_sync_index_sync() {
    let built = base(false);
    let mut archive = writer(&built, false, None);
    archive.commit().unwrap();
    let log = archive.io.log().to_vec();
    assert_eq!(log.len(), 5);
    assert!(matches!(log[0], IoOp::Write { .. }));
    assert!(matches!(log[1], IoOp::Write { .. }));
    assert_eq!(log[2], IoOp::Sync);
    let IoOp::Write { offset, len } = log[3] else {
        panic!("the INDEX and FOOTER are one write, after the first sync");
    };
    assert_eq!(log[4], IoOp::Sync);
    assert_eq!(offset + len as u64, archive.committed_len());
}

#[test]
fn a_commit_appends_in_place_at_the_end() {
    let built = base(false);
    let before = built.bytes().to_vec();
    let mut archive = writer(&built, false, None);
    archive.commit().unwrap();
    assert_eq!(
        &archive.io.into_inner().0[..before.len()],
        before.as_slice()
    );
}

#[test]
fn after_any_fault_the_archive_opens_as_the_old_or_the_new_generation() {
    for encrypted in [false, true] {
        let built = base(encrypted);
        let old = snapshot(&built.archive);
        let mut dry = writer(&built, encrypted, None);
        dry.commit().unwrap();
        let ops = dry.io.log().to_vec();
        let new = snapshot(&dry);
        let mut faults: Vec<Fault> = fault_points(ops.len()).collect();
        for (at, op) in ops.iter().enumerate() {
            if let IoOp::Write { len, .. } = op {
                let step = if encrypted { len / 5 + 1 } else { 1 };
                faults.extend((0..*len).step_by(step).map(|keep| Fault {
                    at,
                    kind: FaultKind::Torn(keep),
                }));
            }
        }
        let mut outcomes = [0usize; 2];
        for fault in faults {
            let mut archive = writer(&built, encrypted, Some(fault));
            let failed = archive.commit().is_err();
            assert!(failed, "{fault:?}");
            let bytes = archive.io.into_inner().0;
            let state = snapshot(&open_bytes(bytes.clone(), encrypted));
            assert!(
                state == old || state == new,
                "{fault:?}: a mixed state, generation {}",
                state.0
            );
            outcomes[usize::from(state == new)] += 1;
            if matches!(fault.kind, FaultKind::Torn(keep) if keep % 7 == 0) || fault.at == 3 {
                a_following_commit_succeeds(bytes, encrypted);
            }
        }
        assert!(outcomes[0] > 0 && outcomes[1] > 0, "{outcomes:?}");
    }
}

#[test]
fn a_torn_footer_at_every_byte_leaves_the_old_generation() {
    let built = base(false);
    let old = snapshot(&built.archive);
    let mut dry = writer(&built, false, None);
    dry.commit().unwrap();
    let IoOp::Write { len: tail_len, .. } = dry.io.log()[3] else {
        panic!("tail write");
    };
    for keep in tail_len - 32..tail_len {
        let mut archive = writer(
            &built,
            false,
            Some(Fault {
                at: 3,
                kind: FaultKind::Torn(keep),
            }),
        );
        assert!(archive.commit().is_err());
        let bytes = archive.io.into_inner().0;
        assert_eq!(snapshot(&open_bytes(bytes, false)), old, "kept {keep}");
    }
}

#[test]
fn a_failed_commit_keeps_its_changes_and_a_retry_succeeds() {
    for at in 0..5 {
        let built = base(false);
        let mut archive = writer(
            &built,
            false,
            Some(Fault {
                at,
                kind: FaultKind::Fail,
            }),
        );
        let old = snapshot(&built.archive);
        assert!(archive.commit().is_err(), "{at}");
        assert!(archive.has_pending());
        assert_eq!(archive.generation(), old.0);
        archive.commit().unwrap();
        let (generation, entries) = snapshot(&open_bytes(archive.io.into_inner().0, false));
        assert!(generation >= 2, "{at}");
        assert_eq!(entries["doc/a"], b"second a");
        assert_eq!(entries["doc/c"], b"new c");
        assert!(!entries.contains_key("doc/b"));
    }
}

fn file_bytes(io: &impl ArchiveIo) -> Vec<u8> {
    let mut bytes = vec![0u8; usize::try_from(io.file_len().unwrap()).unwrap()];
    io.read_at(&mut bytes, 0).unwrap();
    bytes
}

#[test]
fn a_retry_after_a_failed_commit_uses_a_new_seq_and_generation() {
    for encrypted in [false, true] {
        for at in 2..5 {
            let built = base(encrypted);
            let (old_generation, first_seq) =
                (built.archive.generation(), built.archive.index.next_seq);
            let old = snapshot(&built.archive);
            let fault = Fault {
                at,
                kind: FaultKind::Fail,
            };
            let mut archive = writer(&built, encrypted, Some(fault));
            assert!(archive.commit().is_err(), "{at}");
            let after_failure = open_bytes(file_bytes(&archive.io), encrypted);
            let state = snapshot(&after_failure);
            assert!(state == old || state.0 == old_generation + 1, "{at}");
            archive.commit().unwrap();
            assert!(archive.generation() > old_generation + 1, "{at}");
            for id in ["doc/a", "doc/c"] {
                let (_, info) = archive.entries().find(|(name, _)| *name == id).unwrap();
                assert!(info.seq >= first_seq + 2, "{at} {id}");
            }
            let generation = archive.generation();
            let reopened = open_bytes(archive.io.into_inner().0, encrypted);
            assert_eq!(reopened.generation(), generation);
            assert_eq!(snapshot(&reopened).1["doc/a"], b"second a");
        }
    }
}
