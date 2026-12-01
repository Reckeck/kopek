use std::fs::Permissions;
use std::os::unix::fs::PermissionsExt;

use super::*;
use crate::vault_io::lease::claim::LeaseSettings;
use crate::vault_io::lease::test_support::vault_with;
use crate::vault_io::lease::{LeaseBlock, LeaseState};

fn settings() -> LeaseSettings {
    LeaseSettings::new(*b"hosttag!")
}

fn running_as_root() -> bool {
    std::fs::read_to_string("/proc/self/status")
        .is_ok_and(|text| text.lines().any(|line| line.starts_with("Uid:\t0\t")))
}

#[test]
fn a_read_only_file_opens_as_media_read_only_and_stays_byte_for_byte() {
    if running_as_root() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(3, 120));
    std::fs::set_permissions(&path, Permissions::from_mode(0o444)).unwrap();
    let before = (
        std::fs::read(&path).unwrap(),
        std::fs::metadata(&path).unwrap().modified().unwrap(),
    );

    assert!(matches!(
        open_for_write(&path, settings()).unwrap(),
        OpenedLease::ReadOnly(ReadOnlyReason::MediaReadOnly)
    ));
    assert!(
        matches!(peek(&path).unwrap(), LeaseRead::Block(block) if block.state == LeaseState::Free)
    );
    let after = (
        std::fs::read(&path).unwrap(),
        std::fs::metadata(&path).unwrap().modified().unwrap(),
    );
    assert_eq!(before, after);
}

#[test]
fn a_read_only_directory_changes_nothing_either() {
    if running_as_root() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(3, 120));
    std::fs::set_permissions(&path, Permissions::from_mode(0o444)).unwrap();
    std::fs::set_permissions(dir.path(), Permissions::from_mode(0o555)).unwrap();
    let before = std::fs::read(&path).unwrap();
    let outcome = open_for_write(&path, settings()).unwrap();
    std::fs::set_permissions(dir.path(), Permissions::from_mode(0o755)).unwrap();
    assert!(matches!(
        outcome,
        OpenedLease::ReadOnly(ReadOnlyReason::MediaReadOnly)
    ));
    assert_eq!(std::fs::read(&path).unwrap(), before);
}

#[test]
fn a_read_only_filesystem_is_the_same_refusal() {
    for code in [1, 13, 30] {
        assert!(
            refuses_writes(&io::Error::from_raw_os_error(code)),
            "{code}"
        );
    }
    assert!(!refuses_writes(&io::Error::from_raw_os_error(5)));
}

#[test]
fn a_writable_file_opens_for_the_lease_and_a_missing_one_is_an_error() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(3, 120));
    assert!(matches!(
        open_for_write(&path, settings()).unwrap(),
        OpenedLease::Writable(_)
    ));
    assert!(open_for_write(&dir.path().join("none"), settings()).is_err());
}
