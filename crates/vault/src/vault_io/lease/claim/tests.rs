use super::*;
use crate::vault_io::lease::test_support::{HEADER_LEN, lease_file, vault_with};

fn outside_lease(bytes: &[u8]) -> Vec<u8> {
    [&bytes[..HEADER_LEN], &bytes[HEADER_LEN + LEASE_LEN..]].concat()
}

#[test]
fn a_claim_and_a_release_change_only_the_lease_block() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(4, 120));
    let before = std::fs::read(&path).unwrap();
    let mut lease = lease_file(&path, b"hosttag!");

    assert_eq!(lease.claim().unwrap(), ClaimOutcome::Held);
    let LeaseRead::Block(claimed) = lease.read().unwrap() else {
        panic!("a block");
    };
    assert_eq!(claimed.state, LeaseState::Claimed);
    assert_eq!(claimed.lease_gen, 5);
    assert_eq!(Some(claimed.claim_id), lease.own_claim());
    assert_eq!(&claimed.host_tag, b"hosttag!");
    assert_ne!(claimed.claim_id, [0; 16]);
    assert_eq!(
        outside_lease(&std::fs::read(&path).unwrap()),
        outside_lease(&before)
    );

    lease.release().unwrap();
    let LeaseRead::Block(freed) = lease.read().unwrap() else {
        panic!("a block");
    };
    assert_eq!(freed.state, LeaseState::Free);
    assert_eq!(freed.lease_gen, 6);
    assert_eq!(lease.own_claim(), None);
    assert_eq!(
        outside_lease(&std::fs::read(&path).unwrap()),
        outside_lease(&before)
    );
}

#[test]
fn every_claim_gets_a_fresh_random_id() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut lease = lease_file(&path, b"hosttag!");
    lease.claim().unwrap();
    let first = lease.own_claim().unwrap();
    lease.release().unwrap();
    lease.claim().unwrap();
    assert_ne!(lease.own_claim().unwrap(), first);
}

#[test]
fn a_claim_overwritten_during_the_pause_is_lost() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut lease = lease_file(&path, b"hosttag!");
    lease.settings.verify_delay = Duration::from_millis(300);
    let rival_path = path.clone();
    let rival = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(100));
        let mut rival = lease_file(&rival_path, b"other!!!");
        rival.settings.verify_delay = Duration::ZERO;
        rival.claim().unwrap()
    });
    assert_eq!(lease.claim().unwrap(), ClaimOutcome::Lost);
    assert_eq!(rival.join().unwrap(), ClaimOutcome::Held);
    assert_eq!(lease.own_claim(), None);
}

#[test]
fn an_unknown_version_is_never_overwritten() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut bytes = std::fs::read(&path).unwrap();
    bytes[HEADER_LEN + 1] = 2;
    std::fs::write(&path, &bytes).unwrap();
    let mut lease = lease_file(&path, b"hosttag!");
    assert_eq!(lease.claim().unwrap(), ClaimOutcome::UnknownVersion);
    assert_eq!(std::fs::read(&path).unwrap(), bytes);
}

#[test]
fn releasing_a_claim_that_was_taken_over_leaves_the_block_alone() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut lease = lease_file(&path, b"hosttag!");
    lease.claim().unwrap();
    let mut rival = lease_file(&path, b"other!!!");
    rival.settings.verify_delay = Duration::ZERO;
    rival.claim().unwrap();
    let theirs = std::fs::read(&path).unwrap();
    lease.release().unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), theirs);
}

#[test]
fn the_host_tag_is_per_vault_and_per_install() {
    let first = host_tag(b"secret-one", b"a.wallet");
    assert_eq!(first, host_tag(b"secret-one", b"a.wallet"));
    assert_ne!(first, host_tag(b"secret-one", b"b.wallet"));
    assert_ne!(first, host_tag(b"secret-two", b"a.wallet"));
}
