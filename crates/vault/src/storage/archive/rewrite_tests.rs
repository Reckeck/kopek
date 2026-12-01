//! Portal write mode (A-12 automated part, OQ-A10): the open probes in-place
//! append + truncate, a refusal means `WriteMode::Rewrite`, and in that mode
//! every commit is a whole-file rewrite through temp + rename that ends with
//! the same entries as appending, and survives a crash at every step.

use std::collections::BTreeMap;
use std::io::ErrorKind;

use super::fault::{Fault, FaultIo, FaultKind, MemIo, fault_points};
use super::test_support::{Built, cheap_kdf, creds};
use super::write_mode::probe_write_mode;
use super::*;
use kopek_crypto::archive::{Codec, PART_LEN};

fn contents<I: ArchiveIo>(archive: &Archive<I>) -> BTreeMap<String, Vec<u8>> {
    archive
        .entries()
        .map(|(id, _)| (id.to_owned(), archive.get(id).unwrap().unwrap().to_vec()))
        .collect()
}

fn dir_names(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

fn big() -> Vec<u8> {
    (0..PART_LEN as u32 + 9)
        .map(|at| (at % 251) as u8)
        .collect()
}

/// Three commits in the given mode: puts, an overwrite, a remove, a chunked entry.
fn history(path: &Path, encrypted: bool, mode: WriteMode, with_blob: bool) -> Archive<File> {
    let mut archive = Archive::create(path, creds(encrypted), cheap_kdf(), 3).unwrap();
    archive.write_mode = mode;
    archive.single_payload_max = 1024;
    archive.put("doc/a", b"first", Codec::Raw).unwrap();
    archive.put("doc/b", &[5u8; 6000], Codec::Zstd).unwrap();
    archive.commit().unwrap();
    archive.put("doc/a", b"second", Codec::Raw).unwrap();
    if with_blob {
        archive.put("blob/x", &big(), Codec::Raw).unwrap();
    }
    archive.commit().unwrap();
    archive.remove("doc/b").unwrap();
    archive.put("zz/unknown", b"kept", Codec::Raw).unwrap();
    archive.commit().unwrap();
    archive
}

#[test]
fn a_file_that_allows_append_and_truncate_probes_as_append_and_is_left_as_it_was() {
    let mut mem = MemIo(vec![1, 2, 3]);
    assert_eq!(probe_write_mode(&mut mem).unwrap(), WriteMode::Append);
    assert_eq!(mem.0, [1, 2, 3]);
    let mut file = tempfile::tempfile().unwrap();
    assert_eq!(probe_write_mode(&mut file).unwrap(), WriteMode::Append);
    assert_eq!(ArchiveIo::file_len(&file).unwrap(), 0);
}

#[test]
fn a_refused_append_or_truncate_probes_as_rewrite_and_any_other_failure_is_an_error() {
    for kind in [ErrorKind::Unsupported, ErrorKind::PermissionDenied] {
        let mut io = FaultIo::new(MemIo(vec![9; 10]), None).refusing_in_place(kind);
        assert_eq!(
            probe_write_mode(&mut io).unwrap(),
            WriteMode::Rewrite,
            "{kind:?}"
        );
        assert_eq!(io.into_inner().0, [9; 10]);
    }
    let mut io = FaultIo::new(MemIo(vec![9; 10]), None).refusing_in_place(ErrorKind::OutOfMemory);
    assert!(matches!(probe_write_mode(&mut io), Err(Error::Io(_))));
    let fault = Fault {
        at: 0,
        kind: FaultKind::Fail,
    };
    let mut io = FaultIo::new(MemIo(vec![9; 10]), Some(fault));
    assert!(matches!(probe_write_mode(&mut io), Err(Error::Io(_))));
}

#[test]
fn a_crash_inside_the_probe_leaves_at_most_a_stray_byte_the_next_write_open_cuts() {
    let built = {
        let mut built = Built::encrypted();
        built.put("doc/a", b"a", Codec::Raw).commit();
        built
    };
    let committed = built.len();
    for fault in fault_points(4) {
        let mut io = FaultIo::new(built.mem(), Some(fault));
        let _ = probe_write_mode(&mut io);
        let bytes = io.into_inner();
        assert!(bytes.0.len() <= committed + 1, "{fault:?}");
        let read_only = Archive::open_io(bytes.clone(), creds(true)).unwrap();
        assert_eq!(
            read_only.get("doc/a").unwrap().unwrap().to_vec(),
            b"a",
            "{fault:?}"
        );
        let writer = Archive::open_write_io(bytes, creds(true), |_, _, _| Ok(())).unwrap();
        assert_eq!(writer.io.0.len(), committed, "{fault:?}");
    }
}

#[test]
fn a_write_open_on_a_real_file_probes_append_and_a_refusing_file_opens_as_rewrite() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    let created = Archive::create(&path, Creds::None, cheap_kdf(), 0).unwrap();
    assert_eq!(created.write_mode(), WriteMode::Append);
    let len = std::fs::metadata(&path).unwrap().len();
    let reopened = Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
    assert_eq!(reopened.write_mode(), WriteMode::Append);
    assert_eq!(std::fs::metadata(&path).unwrap().len(), len);
    let refusing = FaultIo::new(MemIo(std::fs::read(&path).unwrap()), None)
        .refusing_in_place(ErrorKind::Unsupported);
    let archive = Archive::open_write_io(refusing, Creds::None, |_, _, _| Ok(())).unwrap();
    assert_eq!(archive.write_mode(), WriteMode::Rewrite);
}

#[test]
fn a_rewrite_mode_vault_ends_with_the_same_entries_as_an_appending_one() {
    for encrypted in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let appended = history(
            &dir.path().join("a.wallet"),
            encrypted,
            WriteMode::Append,
            true,
        );
        let rewritten = history(
            &dir.path().join("r.wallet"),
            encrypted,
            WriteMode::Rewrite,
            true,
        );
        assert_eq!(contents(&rewritten), contents(&appended));
        assert!(rewritten.index.entries["blob/x"].parts.len() == 2);
        assert_eq!(rewritten.generation(), appended.generation());
        assert_eq!(rewritten.stats().garbage_bytes, 0);
        assert!(appended.stats().garbage_bytes > 0);
        assert_eq!(rewritten.doc_schema(), 3);
        let reopened = Archive::open(
            &dir.path().join("r.wallet"),
            creds(encrypted),
            OpenMode::ReadOnly,
        )
        .unwrap();
        assert_eq!(contents(&reopened), contents(&appended));
        assert_eq!(
            reopened.committed_len(),
            std::fs::metadata(dir.path().join("r.wallet"))
                .unwrap()
                .len()
        );
        assert_eq!(dir_names(dir.path()), ["a.wallet", "r.wallet"]);
    }
}

#[test]
fn a_rewrite_commit_changes_nothing_without_changes_and_keeps_numbers_going() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("r.wallet");
    let mut archive = history(&path, true, WriteMode::Rewrite, false);
    let (bytes, generation, next_seq) = (
        std::fs::read(&path).unwrap(),
        archive.generation(),
        archive.index.next_seq,
    );
    assert_eq!(archive.commit().unwrap().frames_written, 0);
    assert_eq!(std::fs::read(&path).unwrap(), bytes);
    archive.remove("nothing/here").unwrap();
    archive.commit().unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), bytes);
    archive.put("doc/c", b"c", Codec::Raw).unwrap();
    let info = archive.commit().unwrap();
    assert_eq!((info.generation, info.frames_written), (generation + 1, 1));
    assert_eq!(archive.index.entries["doc/c"].seq, next_seq);
    assert_eq!(archive.get("doc/c").unwrap().unwrap().to_vec(), b"c");
}

/// Writes + sync of a rewrite: head, one per frame, tail, sync.
fn ops_in_rewrite(frames_after: usize) -> usize {
    3 + frames_after
}

fn frame_count<I: ArchiveIo>(archive: &Archive<I>) -> usize {
    archive
        .entries()
        .map(|(_, info)| info.parts.len().max(1))
        .sum()
}

fn stage_change(archive: &mut Archive<File>) {
    archive.put("doc/new", b"fresh", Codec::Raw).unwrap();
    archive.put("doc/a", b"replaced", Codec::Raw).unwrap();
    archive.remove("zz/unknown").unwrap();
}

#[test]
fn a_fault_at_any_write_or_fsync_of_a_rewrite_commit_leaves_the_old_vault_and_a_retry_works() {
    for encrypted in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        drop(history(&path, encrypted, WriteMode::Rewrite, false));
        let original = std::fs::read(&path).unwrap();
        let mut dry = Archive::open(&path, creds(encrypted), OpenMode::Write).unwrap();
        dry.write_mode = WriteMode::Rewrite;
        stage_change(&mut dry);
        dry.commit().unwrap();
        let ops = ops_in_rewrite(frame_count(&dry));
        let after = contents(&dry);
        let mut faults: Vec<Fault> = fault_points(ops).collect();
        faults.extend((0..ops).flat_map(|at| {
            [0, 1, 100].map(|keep| Fault {
                at,
                kind: FaultKind::Torn(keep),
            })
        }));
        for fault in faults {
            std::fs::write(&path, &original).unwrap();
            let mut archive = Archive::open(&path, creds(encrypted), OpenMode::Write).unwrap();
            archive.write_mode = WriteMode::Rewrite;
            let before = contents(&archive);
            stage_change(&mut archive);
            let result = archive.commit_rewriting_with(|file| FaultIo::new(file, Some(fault)));
            assert!(result.is_err(), "{fault:?}");
            assert_eq!(std::fs::read(&path).unwrap(), original, "{fault:?}");
            assert_eq!(dir_names(dir.path()), ["v.wallet"], "{fault:?}");
            assert_eq!(contents(&archive), before, "{fault:?}");
            assert!(archive.has_pending(), "{fault:?}");
            archive.commit().unwrap();
            assert_eq!(contents(&archive), after, "{fault:?}");
            let reopened = Archive::open(&path, creds(encrypted), OpenMode::ReadOnly).unwrap();
            assert_eq!(contents(&reopened), after, "{fault:?}");
        }
    }
}

#[test]
fn a_rewrite_that_lost_a_write_is_caught_before_the_rename() {
    use super::fault::LossyIo;
    for lost_write in 0..3 {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        let mut archive = history(&path, true, WriteMode::Rewrite, false);
        let original = std::fs::read(&path).unwrap();
        stage_change(&mut archive);
        let result = archive.commit_rewriting_with(|file| LossyIo::new(file, lost_write));
        assert!(result.is_err(), "{lost_write}");
        assert_eq!(std::fs::read(&path).unwrap(), original);
        assert_eq!(dir_names(dir.path()), ["v.wallet"]);
    }
}

#[test]
fn a_rewrite_mode_commit_on_a_read_only_archive_is_refused() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    drop(history(&path, false, WriteMode::Rewrite, false));
    let mut archive = Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
    archive.write_mode = WriteMode::Rewrite;
    assert!(archive.commit().is_err());
}

#[test]
fn a_rewrite_commit_that_carries_parts_survives_a_kill_at_every_step() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    drop(history(&path, false, WriteMode::Rewrite, true));
    let original = std::fs::read(&path).unwrap();
    let frames = {
        let archive = Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
        frame_count(&archive)
    };
    assert!(frames > 3);
    for at in [0, 1, frames, frames + 1, frames + 2] {
        let fault = Fault {
            at,
            kind: FaultKind::Kill,
        };
        let mut archive = Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
        archive.write_mode = WriteMode::Rewrite;
        archive.single_payload_max = 1024;
        archive.put("doc/new", b"fresh", Codec::Raw).unwrap();
        assert!(
            archive
                .commit_rewriting_with(|file| FaultIo::new(file, Some(fault)))
                .is_err()
        );
        assert_eq!(std::fs::read(&path).unwrap(), original, "{fault:?}");
        archive.commit().unwrap();
        assert!(archive.get("blob/x").unwrap().unwrap().to_vec() == big());
        std::fs::write(&path, &original).unwrap();
    }
}

#[test]
fn a_failed_rewrite_burns_its_generation_and_seq_so_the_retry_goes_strictly_higher() {
    for compaction in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        let mut archive = history(&path, true, WriteMode::Rewrite, false);
        let (generation, next_seq) = (archive.generation(), archive.index.next_seq);
        let fault = Fault {
            at: 0,
            kind: FaultKind::Fail,
        };
        let failed = if compaction {
            archive.compact_with(|file| FaultIo::new(file, Some(fault)))
        } else {
            archive.put("doc/new", b"fresh", Codec::Raw).unwrap();
            archive
                .commit_rewriting_with(|file| FaultIo::new(file, Some(fault)))
                .map(|_| ())
        };
        assert!(failed.is_err());
        if compaction {
            archive.compact().unwrap();
        } else {
            archive.commit().unwrap();
        }
        assert!(archive.generation() > generation + 1, "{compaction}");
        if !compaction {
            assert!(archive.index.entries["doc/new"].seq > next_seq);
        }
    }
}

#[test]
fn a_file_that_grows_but_cannot_be_cut_opens_as_rewrite() {
    for kind in [ErrorKind::Unsupported, ErrorKind::PermissionDenied] {
        let mut io = FaultIo::new(MemIo(vec![9; 10]), None).refusing_cut(kind);
        assert_eq!(probe_write_mode(&mut io).unwrap(), WriteMode::Rewrite);
        assert_eq!(io.into_inner().0.len(), 11, "the stray byte stays");
    }
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    drop(history(&path, false, WriteMode::Append, false));
    let mut bytes = std::fs::read(&path).unwrap();
    let committed = bytes.len();
    bytes.extend([7u8; 40]);
    let io = FaultIo::new(MemIo(bytes), None).refusing_cut(ErrorKind::PermissionDenied);
    let archive = Archive::open_write_io(io, Creds::None, |_, _, _| Ok(())).unwrap();
    assert_eq!(archive.write_mode(), WriteMode::Rewrite);
    assert!(archive.io.into_inner().0.len() > committed);
}
