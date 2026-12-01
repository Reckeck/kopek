use std::time::Duration;

use super::*;
use crate::vault_io::lease::claim::ClaimOutcome;
use crate::vault_io::lease::decision::{Asker, Decision, Holder, Watch, decide};
use crate::vault_io::lease::test_support::{lease_file, vault_with};
use crate::vault_io::lease::{LeaseBlock, LeaseRead};
use crate::vault_io::lock::LockMode;

fn block_of(lease: &LeaseFile) -> LeaseBlock {
    let LeaseRead::Block(block) = lease.read().unwrap() else {
        panic!("a block");
    };
    block
}

fn observer(secs: u64) -> Asker {
    Asker {
        own_claim: None,
        own_host_tag: *b"watcher!",
        os_lock: LockMode::Unguarded,
        now_mono: Duration::from_secs(secs),
        now_wall_ms: 1_764_700_000_000,
        user_confirmed: false,
    }
}

#[test]
fn the_interval_is_a_third_of_the_lease() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    assert_eq!(
        lease_file(&path, b"hosttag!").heartbeat_interval(),
        Duration::from_secs(40)
    );
}

#[test]
fn a_beat_happens_only_while_we_hold_the_claim() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut lease = lease_file(&path, b"hosttag!");
    let untouched = std::fs::read(&path).unwrap();
    assert_eq!(lease.renew().unwrap(), Beat::ClaimLost);
    assert_eq!(std::fs::read(&path).unwrap(), untouched);

    assert_eq!(lease.claim().unwrap(), ClaimOutcome::Held);
    let first = block_of(&lease);
    assert_eq!(lease.renew().unwrap(), Beat::Renewed);
    let second = block_of(&lease);
    assert_eq!(second.beat, first.beat + 1);
    assert_eq!(second.lease_gen, first.lease_gen);
    assert_eq!(second.claim_id, first.claim_id);

    lease.release().unwrap();
    let released = std::fs::read(&path).unwrap();
    assert_eq!(lease.renew().unwrap(), Beat::ClaimLost);
    assert_eq!(std::fs::read(&path).unwrap(), released);
}

#[test]
fn an_observer_sees_the_beat_move_and_a_silent_writer_expire() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut writer = lease_file(&path, b"hosttag!");
    writer.claim().unwrap();
    let mut watch = Watch::default();

    let seen = block_of(&writer);
    assert!(matches!(
        decide(&seen, &observer(0), &mut watch),
        Decision::Held { .. }
    ));
    writer.renew().unwrap();
    let beaten = block_of(&writer);
    assert!(matches!(
        decide(&beaten, &observer(100), &mut watch),
        Decision::Held { expires_in, .. } if expires_in == Duration::from_secs(120)
    ));
    assert_eq!(
        decide(&beaten, &observer(100 + 120), &mut watch),
        Decision::Expired {
            by: Holder::OtherDevice
        }
    );
}

#[test]
fn a_paused_writer_that_was_taken_over_finds_its_claim_lost() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut paused = lease_file(&path, b"hosttag!");
    paused.claim().unwrap();
    let mut rival = lease_file(&path, b"other!!!");
    assert_eq!(rival.claim().unwrap(), ClaimOutcome::Held);
    let theirs = std::fs::read(&path).unwrap();
    assert_eq!(paused.renew().unwrap(), Beat::ClaimLost);
    assert_eq!(paused.own_claim(), None);
    assert_eq!(std::fs::read(&path).unwrap(), theirs);
}
