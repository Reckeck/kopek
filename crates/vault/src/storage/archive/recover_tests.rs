//! Write-mode open and the garbage tail (A-6): the tail is copied to
//! `<vault>.recovered` and cut off; a read-only open never writes.

use super::fault::MemIo;
use super::test_support::{PASSWORD, cheap_kdf};
use super::*;
use kopek_crypto::archive::Codec;

const GARBAGE: [u8; 100] = [0xAB; 100];

/// A plain two-generation archive on disk with `tail` after its footer.
fn vault_with_tail(dir: &Path, tail: &[u8]) -> (PathBuf, u64) {
    let path = dir.join("v.wallet");
    let mut archive = Archive::create(&path, Creds::None, cheap_kdf(), 0).unwrap();
    archive.put("doc/a", b"one", Codec::Raw).unwrap();
    archive.commit().unwrap();
    let committed = archive.committed_len();
    drop(archive);
    let mut bytes = std::fs::read(&path).unwrap();
    bytes.extend_from_slice(tail);
    std::fs::write(&path, bytes).unwrap();
    (path, committed)
}

fn recovered(dir: &Path) -> Vec<PathBuf> {
    let mut found: Vec<PathBuf> = std::fs::read_dir(dir)
        .unwrap()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.to_string_lossy().contains(".recovered"))
        .collect();
    found.sort();
    found
}

#[test]
fn write_mode_copies_the_tail_byte_for_byte_then_truncates() {
    let dir = tempfile::tempdir().unwrap();
    let (path, committed) = vault_with_tail(dir.path(), &GARBAGE);
    let archive = Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
    assert_eq!(archive.committed_len(), committed);
    assert_eq!(std::fs::metadata(&path).unwrap().len(), committed);
    let side = recovered(dir.path());
    assert_eq!(side, [dir.path().join("v.wallet.recovered")]);
    assert_eq!(std::fs::read(&side[0]).unwrap(), GARBAGE);
}

#[test]
fn an_existing_recovered_file_is_never_overwritten() {
    let dir = tempfile::tempdir().unwrap();
    let (path, _) = vault_with_tail(dir.path(), &GARBAGE);
    let first = dir.path().join("v.wallet.recovered");
    std::fs::write(&first, b"earlier").unwrap();
    Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
    assert_eq!(std::fs::read(&first).unwrap(), b"earlier");
    assert_eq!(
        std::fs::read(dir.path().join("v.wallet.recovered.1")).unwrap(),
        GARBAGE
    );
}

#[test]
fn read_only_never_writes_even_with_a_garbage_tail() {
    let dir = tempfile::tempdir().unwrap();
    let (path, committed) = vault_with_tail(dir.path(), &GARBAGE);
    let before = std::fs::read(&path).unwrap();
    let mut archive = Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
    assert_eq!(archive.committed_len(), committed);
    assert!(archive.put("doc/b", b"x", Codec::Raw).is_err());
    assert!(archive.commit().is_err());
    assert_eq!(std::fs::read(&path).unwrap(), before);
    assert!(recovered(dir.path()).is_empty());
    let mut permissions = std::fs::metadata(&path).unwrap().permissions();
    permissions.set_readonly(true);
    std::fs::set_permissions(&path, permissions).unwrap();
    Archive::open(&path, Creds::None, OpenMode::ReadOnly).unwrap();
}

#[test]
fn a_blank_or_tiny_tail_is_cut_without_a_copy() {
    for tail in [vec![0u8; 5000], vec![0xAB; 27], Vec::new()] {
        let dir = tempfile::tempdir().unwrap();
        let (path, committed) = vault_with_tail(dir.path(), &tail);
        Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
        assert_eq!(std::fs::metadata(&path).unwrap().len(), committed);
        assert!(recovered(dir.path()).is_empty());
    }
}

#[test]
fn a_failed_copy_skips_the_truncation_and_the_open_goes_on() {
    let mut built = super::test_support::Built::plain();
    built.put("doc/a", b"one", Codec::Raw).commit();
    let mut bytes = built.bytes().to_vec();
    bytes.extend_from_slice(&GARBAGE);
    let mut archive = Archive::open_write_io(MemIo(bytes.clone()), Creds::None, |_, _, _| {
        Err(Error::Io("no space".into()))
    })
    .unwrap();
    assert_eq!(archive.io.0, bytes);
    assert_eq!(archive.get("doc/a").unwrap().unwrap().to_vec(), b"one");
    archive.put("doc/b", b"two", Codec::Raw).unwrap();
    archive.commit().unwrap();
    let reopened = Archive::open_io(archive.io, Creds::None).unwrap();
    assert_eq!(reopened.get("doc/b").unwrap().unwrap().to_vec(), b"two");
    assert_eq!(&reopened.io.0[..bytes.len()], bytes.as_slice());
}

#[test]
fn a_directory_in_the_way_of_the_side_file_does_not_lose_the_tail() {
    let dir = tempfile::tempdir().unwrap();
    let (path, _) = vault_with_tail(dir.path(), &GARBAGE);
    std::fs::create_dir(dir.path().join("v.wallet.recovered")).unwrap();
    Archive::open(&path, Creds::None, OpenMode::Write).unwrap();
    assert_eq!(
        std::fs::read(dir.path().join("v.wallet.recovered.1")).unwrap(),
        GARBAGE
    );
}

#[test]
fn a_corrupt_newest_index_keeps_the_newer_frames_in_the_side_file() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    let mut archive = Archive::create(&path, Creds::Password(PASSWORD), cheap_kdf(), 0).unwrap();
    archive.put("doc/a", b"one", Codec::Raw).unwrap();
    archive.commit().unwrap();
    let first_end = archive.committed_len();
    archive.put("doc/a", b"two", Codec::Raw).unwrap();
    archive.commit().unwrap();
    let full = std::fs::read(&path).unwrap();
    let index_at = archive.index_offset as usize;
    drop(archive);
    let mut damaged = full.clone();
    damaged[index_at + 40] ^= 1;
    std::fs::write(&path, &damaged).unwrap();
    let archive = Archive::open(&path, Creds::Password(PASSWORD), OpenMode::Write).unwrap();
    assert_eq!(archive.generation(), 1);
    assert_eq!(archive.get("doc/a").unwrap().unwrap().to_vec(), b"one");
    assert_eq!(std::fs::metadata(&path).unwrap().len(), first_end);
    assert_eq!(
        std::fs::read(dir.path().join("v.wallet.recovered")).unwrap(),
        damaged[first_end as usize..]
    );
}
