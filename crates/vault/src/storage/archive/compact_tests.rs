//! Compaction (A-7): smaller file, same entries, `seq`/`generation` continue,
//! the lease block carried over, a crash at any step leaves the vault as it
//! was, and a killed compaction's temp file is swept.

use std::collections::BTreeMap;
#[cfg(unix)]
use std::fs::OpenOptions;

use super::fault::MemIo;
use super::fault::{Fault, FaultIo, FaultKind, LossyIo, fault_points};
use super::test_support::{PASSWORD, cheap_kdf};
use super::*;
use kopek_crypto::archive::Codec;

fn creds(encrypted: bool) -> Creds<'static> {
    if encrypted {
        Creds::Password(PASSWORD)
    } else {
        Creds::None
    }
}

fn payload(seed: u8) -> Vec<u8> {
    (0..5000u32)
        .map(|at| (at as u8).wrapping_mul(seed))
        .collect()
}

/// A vault with garbage: three entries, one removed, one rewritten twice.
fn messy_vault(dir: &Path, encrypted: bool) -> Archive<File> {
    let path = dir.join("v.wallet");
    let mut archive = Archive::create(&path, creds(encrypted), cheap_kdf(), 7).unwrap();
    archive.put("doc/a", &payload(3), Codec::Raw).unwrap();
    archive.put("doc/b", &payload(5), Codec::Zstd).unwrap();
    archive
        .put("zz/unknown", b"kept as it is", Codec::Raw)
        .unwrap();
    archive.commit().unwrap();
    archive.put("doc/a", &payload(7), Codec::Raw).unwrap();
    archive.commit().unwrap();
    archive.put("doc/a", &payload(9), Codec::Raw).unwrap();
    archive.remove("doc/b").unwrap();
    archive.commit().unwrap();
    archive
}

fn contents(archive: &Archive<File>) -> BTreeMap<String, Vec<u8>> {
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

#[test]
fn compaction_shrinks_the_file_and_keeps_every_entry_byte_identical() {
    for encrypted in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let mut archive = messy_vault(dir.path(), encrypted);
        let path = dir.path().join("v.wallet");
        let before = (contents(&archive), archive.stats(), archive.index.next_seq);
        let (seqs, file_id) = (
            archive
                .entries()
                .map(|(id, info)| (id.to_owned(), info.seq))
                .collect::<BTreeMap<_, _>>(),
            archive.file_id(),
        );
        let size_before = std::fs::metadata(&path).unwrap().len();
        archive.compact().unwrap();
        assert!(std::fs::metadata(&path).unwrap().len() < size_before);
        assert_eq!(contents(&archive), before.0);
        let stats = archive.stats();
        assert_eq!(stats.generation, before.1.generation + 1);
        assert_eq!(stats.garbage_bytes, 0);
        assert_eq!(stats.live_bytes, before.1.live_bytes);
        assert_eq!(archive.index.next_seq, before.2);
        assert_eq!(archive.doc_schema(), 7);
        assert_eq!(archive.file_id(), file_id);
        for (id, info) in archive.entries() {
            assert_eq!(info.seq, seqs[id], "{id}");
        }
        assert_eq!(dir_names(dir.path()), ["v.wallet"]);
        let reopened = Archive::open(&path, creds(encrypted), OpenMode::ReadOnly).unwrap();
        assert_eq!(contents(&reopened), before.0);
        assert_eq!(
            reopened.committed_len(),
            std::fs::metadata(&path).unwrap().len()
        );
        archive.put("doc/new", b"after", Codec::Raw).unwrap();
        archive.commit().unwrap();
        assert_eq!(archive.generation(), stats.generation + 1);
        assert_eq!(
            archive
                .entries()
                .find(|(id, _)| *id == "doc/new")
                .unwrap()
                .1
                .seq,
            before.2
        );
        let again = Archive::open(&path, creds(encrypted), OpenMode::ReadOnly).unwrap();
        assert_eq!(again.get("doc/new").unwrap().unwrap().to_vec(), b"after");
    }
}

#[test]
fn the_lease_block_is_carried_over_as_it_is_now() {
    let dir = tempfile::tempdir().unwrap();
    let mut archive = messy_vault(dir.path(), false);
    let path = dir.path().join("v.wallet");
    let block = [0x5Au8; 64];
    archive.io.write_at(&block, 64).unwrap();
    archive.compact().unwrap();
    assert_eq!(std::fs::read(&path).unwrap()[64..128], block);
}

#[test]
fn a_reader_holding_the_old_handle_keeps_a_consistent_file() {
    let dir = tempfile::tempdir().unwrap();
    let mut archive = messy_vault(dir.path(), true);
    let path = dir.path().join("v.wallet");
    let reader = Archive::open(&path, creds(true), OpenMode::ReadOnly).unwrap();
    let expected = contents(&reader);
    archive.compact().unwrap();
    assert_eq!(contents(&reader), expected);
}

#[test]
fn staged_changes_survive_a_compaction() {
    let dir = tempfile::tempdir().unwrap();
    let mut archive = messy_vault(dir.path(), false);
    archive.put("doc/staged", b"s", Codec::Raw).unwrap();
    archive.compact().unwrap();
    assert!(archive.has_pending());
    archive.commit().unwrap();
    assert_eq!(archive.get("doc/staged").unwrap().unwrap().to_vec(), b"s");
}

#[test]
fn a_fault_at_any_write_or_fsync_leaves_the_vault_untouched_and_no_temp_file() {
    let dir = tempfile::tempdir().unwrap();
    drop(messy_vault(dir.path(), false));
    let path = dir.path().join("v.wallet");
    let original = std::fs::read(&path).unwrap();
    let ops = ops_in_compaction(&original);
    let mut faults: Vec<Fault> = fault_points(ops).collect();
    faults.extend((0..ops).flat_map(|at| {
        [0, 1, 100].map(|keep| Fault {
            at,
            kind: FaultKind::Torn(keep),
        })
    }));
    for fault in faults {
        std::fs::write(&path, &original).unwrap();
        let mut archive = Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
        let result = archive.compact_with(|file| FaultIo::new(file, Some(fault)));
        assert!(result.is_err(), "{fault:?}");
        assert_eq!(std::fs::read(&path).unwrap(), original, "{fault:?}");
        assert_eq!(dir_names(dir.path()), ["v.wallet"], "{fault:?}");
        assert_eq!(archive.stats().generation, 3);
        archive.put("doc/after", b"x", Codec::Raw).unwrap();
        archive.commit().unwrap();
    }
}

fn archive_entry_count(bytes: &[u8]) -> usize {
    Archive::open_io(MemIo(bytes.to_vec()), Creds::None)
        .unwrap()
        .entries()
        .count()
}

/// Writes + syncs of a compaction: head, one per entry frame, tail, sync.
fn ops_in_compaction(original: &[u8]) -> usize {
    3 + archive_entry_count(original)
}

#[test]
fn a_copy_that_lost_a_write_is_caught_before_the_rename() {
    for lost_write in 0..4 {
        let dir = tempfile::tempdir().unwrap();
        let mut archive = messy_vault(dir.path(), true);
        let path = dir.path().join("v.wallet");
        let original = std::fs::read(&path).unwrap();
        let result = archive.compact_with(|file| LossyIo::new(file, lost_write));
        assert!(result.is_err(), "{lost_write}");
        assert_eq!(std::fs::read(&path).unwrap(), original);
        assert_eq!(dir_names(dir.path()), ["v.wallet"]);
    }
}

#[test]
fn a_killed_compactions_temp_file_is_swept_by_the_next_write_open() {
    let dir = tempfile::tempdir().unwrap();
    drop(messy_vault(dir.path(), false));
    let path = dir.path().join("v.wallet");
    let stale = dir
        .path()
        .join(format!(".v.wallet.compact.1.{}.tmp", "ab".repeat(16)));
    let foreign = dir.path().join(".other.wallet.compact.1.tmp");
    std::fs::write(&stale, b"half a compaction").unwrap();
    std::fs::write(&foreign, b"not ours").unwrap();
    Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
    assert!(stale.exists());
    Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
    assert!(!stale.exists());
    assert!(foreign.exists());
}

#[test]
fn a_read_only_archive_does_not_compact() {
    let dir = tempfile::tempdir().unwrap();
    drop(messy_vault(dir.path(), false));
    let path = dir.path().join("v.wallet");
    let mut archive = Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
    assert!(archive.compact().is_err());
}

#[test]
fn a_reopen_that_fails_leaves_the_vault_and_the_archive_as_they_were() {
    let dir = tempfile::tempdir().unwrap();
    let mut archive = messy_vault(dir.path(), false);
    let path = dir.path().join("v.wallet");
    let original = std::fs::read(&path).unwrap();
    let result =
        archive.compact_reopening(|file| file, |_| Err(std::io::Error::other("cannot reopen")));
    assert!(result.is_err());
    assert_eq!(std::fs::read(&path).unwrap(), original);
    assert_eq!(dir_names(dir.path()), ["v.wallet"]);
    archive.put("doc/after", b"x", Codec::Raw).unwrap();
    archive.commit().unwrap();
    let reopened = Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
    assert_eq!(reopened.get("doc/after").unwrap().unwrap().to_vec(), b"x");
}

#[test]
fn a_commit_after_a_compaction_lands_in_the_file_at_the_path() {
    let dir = tempfile::tempdir().unwrap();
    let mut archive = messy_vault(dir.path(), true);
    let path = dir.path().join("v.wallet");
    archive.compact().unwrap();
    archive.put("doc/after", b"x", Codec::Raw).unwrap();
    archive.commit().unwrap();
    let reopened = Archive::open(&path, creds(true), OpenMode::ReadOnly).unwrap();
    assert_eq!(reopened.get("doc/after").unwrap().unwrap().to_vec(), b"x");
}

/// Puts a copy of `tmp` at its path: same bytes, another file.
#[cfg(unix)]
fn swap_for_a_copy(tmp: &Path) {
    let copy = tmp.with_extension("copy");
    std::fs::copy(tmp, &copy).unwrap();
    std::fs::rename(&copy, tmp).unwrap();
}

#[cfg(unix)]
fn assert_swap_refused(reopen: impl FnOnce(&Path) -> std::io::Result<File>) {
    let dir = tempfile::tempdir().unwrap();
    let mut archive = messy_vault(dir.path(), false);
    let path = dir.path().join("v.wallet");
    let original = std::fs::read(&path).unwrap();
    assert!(archive.compact_reopening(|file| file, reopen).is_err());
    assert_eq!(std::fs::read(&path).unwrap(), original);
    assert_eq!(dir_names(dir.path()), ["v.wallet"]);
}

#[cfg(unix)]
#[test]
fn a_temp_file_replaced_before_the_reopen_is_not_renamed_over_the_vault() {
    assert_swap_refused(|tmp| {
        swap_for_a_copy(tmp);
        OpenOptions::new().read(true).write(true).open(tmp)
    });
}

#[cfg(unix)]
#[test]
fn a_temp_file_replaced_after_the_reopen_is_not_renamed_over_the_vault() {
    assert_swap_refused(|tmp| {
        let file = OpenOptions::new().read(true).write(true).open(tmp)?;
        swap_for_a_copy(tmp);
        Ok(file)
    });
}
