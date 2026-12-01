use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use super::*;
use crate::vault_io::lease::LeaseBlock;
use crate::vault_io::lease::claim::LeaseSettings;
use crate::vault_io::lease::test_support::{lease_file, vault_with};

const SPEC_ENV: &str = "KOPEK_LEASE_CHILD";
const VAULT_ENV: &str = "KOPEK_LEASE_VAULT";
const START_ENV: &str = "KOPEK_LEASE_START_MS";
const WROTE_CODE: i32 = 10;
const READ_ONLY_CODE: i32 = 11;
const FAILED_CODE: i32 = 12;
const ROUNDS: usize = 200;

fn unix_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_millis()
}

fn moment(os_lock: LockMode, secs: u64) -> Moment {
    Moment {
        os_lock,
        now_mono: Duration::from_secs(secs),
        now_wall_ms: unix_ms() as u64,
        user_confirmed: false,
    }
}

/// The body of a child process: the test binary runs this test again with
/// `SPEC_ENV` set (`<host tag>:<action>`); without it the test does nothing.
#[test]
fn lease_child_entry() {
    let Ok(spec) = std::env::var(SPEC_ENV) else {
        return;
    };
    let vault = PathBuf::from(std::env::var(VAULT_ENV).unwrap());
    let (tag, action) = spec.split_once(':').unwrap();
    let file = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(&vault)
        .unwrap();
    let mut lease = LeaseFile::new(
        file,
        LeaseSettings {
            host_tag: tag.as_bytes().try_into().unwrap(),
            lease_secs: 120,
            verify_delay: Duration::from_millis(40),
        },
    );
    if let Ok(start) = std::env::var(START_ENV) {
        let start: u128 = start.parse().unwrap();
        while unix_ms() < start {
            std::hint::spin_loop();
        }
    }
    let begun = Instant::now();
    let acquired = lease.acquire(&Moment {
        os_lock: LockMode::Unguarded,
        now_mono: begun.elapsed(),
        now_wall_ms: unix_ms() as u64,
        user_confirmed: false,
    });
    match (acquired, action) {
        (Ok(Acquired::Write), "claim-and-die") => std::process::abort(),
        (Ok(Acquired::Write), "claim-and-hold") => {
            std::fs::write(std::env::var("KOPEK_LEASE_READY").unwrap(), b"ready").unwrap();
            std::thread::sleep(Duration::from_secs(120));
            std::process::exit(0)
        }
        (Ok(Acquired::Write), _) => std::process::exit(WROTE_CODE),
        (Ok(_), _) => std::process::exit(READ_ONLY_CODE),
        (Err(_), _) => std::process::exit(FAILED_CODE),
    }
}

fn child(vault: &std::path::Path, tag: &str, action: &str) -> Command {
    let mut command = Command::new(std::env::current_exe().unwrap());
    command
        .args([
            "--exact",
            "vault_io::lease::acquire::tests::lease_child_entry",
        ])
        .args(["--test-threads=1", "--nocapture"])
        .env(SPEC_ENV, format!("{tag}:{action}"))
        .env(VAULT_ENV, vault)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command
}

#[test]
fn two_processes_racing_for_a_free_block_make_exactly_one_writer() {
    let dir = tempfile::tempdir().unwrap();
    let mut outcomes = [0usize; 3];
    for round in 0..ROUNDS {
        let path = vault_with(&dir, &LeaseBlock::free(round as u64, 120));
        let start = (unix_ms() + 120).to_string();
        let mut first = child(&path, "first!!!", "claim");
        let mut second = child(&path, "second!!", "claim");
        first.env(START_ENV, &start);
        second.env(START_ENV, &start);
        let (first, second) = (first.spawn().unwrap(), second.spawn().unwrap());
        let codes: Vec<_> = [first, second]
            .into_iter()
            .map(|mut process| process.wait().unwrap().code())
            .collect();
        let writers = codes
            .iter()
            .filter(|code| **code == Some(WROTE_CODE))
            .count();
        let readers = codes
            .iter()
            .filter(|code| **code == Some(READ_ONLY_CODE))
            .count();
        assert_eq!((writers, readers), (1, 1), "round {round}: {codes:?}");
        outcomes[writers] += 1;
    }
    assert_eq!(outcomes[1], ROUNDS);
}

#[test]
fn a_free_block_is_claimed_and_a_live_other_host_is_waited_for() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut ours = lease_file(&path, b"hosttag!");
    assert_eq!(
        ours.acquire(&moment(LockMode::Flock, 0)).unwrap(),
        Acquired::Write
    );
    let mut theirs = lease_file(&path, b"other!!!");
    assert!(matches!(
        theirs.acquire(&moment(LockMode::Flock, 0)).unwrap(),
        Acquired::Held {
            by: Holder::OtherDevice,
            ..
        }
    ));
}

/// A child that claims the vault and dies without releasing it.
fn crashed_holder(path: &std::path::Path) {
    let status = child(path, "first!!!", "claim-and-die").status().unwrap();
    assert!(!status.success());
    assert!(status.code().is_none(), "killed by a signal: {status:?}");
}

fn crashed_vault(dir: &tempfile::TempDir) -> PathBuf {
    let path = vault_with(dir, &LeaseBlock::free(0, 120));
    crashed_holder(&path);
    path
}

#[test]
fn the_same_host_with_an_os_lock_takes_over_a_crash_at_once() {
    let dir = tempfile::tempdir().unwrap();
    let path = crashed_vault(&dir);
    for lock in [LockMode::Flock, LockMode::RecordLock] {
        let mut parent = lease_file(&path, b"first!!!");
        assert_eq!(parent.acquire(&moment(lock, 0)).unwrap(), Acquired::Write);
        parent.release().unwrap();
    }
}

#[test]
fn without_an_os_lock_or_on_another_host_the_crash_is_waited_out() {
    for (tag, lock, holder) in [
        (b"first!!!", LockMode::Unguarded, Holder::OtherWindow),
        (b"other!!!", LockMode::Flock, Holder::OtherDevice),
    ] {
        let dir = tempfile::tempdir().unwrap();
        let path = crashed_vault(&dir);
        let mut parent = lease_file(&path, tag);
        assert!(matches!(
            parent.acquire(&moment(lock, 0)).unwrap(),
            Acquired::Held { by, .. } if by == holder
        ));
        assert!(matches!(
            parent.acquire(&moment(lock, 119)).unwrap(),
            Acquired::Held { .. }
        ));
        assert_eq!(
            parent.acquire(&moment(lock, 120)).unwrap(),
            Acquired::Expired { by: holder }
        );
        assert_eq!(parent.take_over().unwrap(), Acquired::Write);
    }
}

#[test]
fn a_forced_takeover_works_at_once() {
    let dir = tempfile::tempdir().unwrap();
    let path = crashed_vault(&dir);
    let mut parent = lease_file(&path, b"other!!!");
    assert!(matches!(
        parent.acquire(&moment(LockMode::Flock, 0)).unwrap(),
        Acquired::Held { .. }
    ));
    assert_eq!(parent.take_over().unwrap(), Acquired::Write);
}

#[test]
fn the_taker_may_beat_and_release_like_any_writer() {
    let dir = tempfile::tempdir().unwrap();
    let path = crashed_vault(&dir);
    let mut parent = lease_file(&path, b"first!!!");
    assert_eq!(
        parent.acquire(&moment(LockMode::Flock, 0)).unwrap(),
        Acquired::Write
    );
    assert_eq!(
        parent.renew().unwrap(),
        crate::vault_io::lease::renew::Beat::Renewed
    );
    parent.release().unwrap();
    assert!(matches!(
        parent.read().unwrap(),
        LeaseRead::Block(block) if block.state == crate::vault_io::lease::LeaseState::Free
    ));
}

#[test]
fn a_damaged_block_is_read_again_and_then_treated_as_expired() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut bytes = std::fs::read(&path).unwrap();
    bytes[64 + 20] ^= 0xFF;
    std::fs::write(&path, bytes).unwrap();
    let mut parent = lease_file(&path, b"first!!!");
    let begun = Instant::now();
    assert_eq!(
        parent.acquire(&moment(LockMode::Flock, 0)).unwrap(),
        Acquired::Write
    );
    assert!(begun.elapsed() >= Duration::from_millis(100));
}

#[test]
fn a_newer_block_version_is_never_taken() {
    let dir = tempfile::tempdir().unwrap();
    let path = vault_with(&dir, &LeaseBlock::free(0, 120));
    let mut bytes = std::fs::read(&path).unwrap();
    bytes[64 + 1] = 2;
    std::fs::write(&path, &bytes).unwrap();
    let mut parent = lease_file(&path, b"first!!!");
    assert_eq!(
        parent.acquire(&moment(LockMode::Flock, 0)).unwrap(),
        Acquired::UnknownHolder
    );
    assert_eq!(std::fs::read(&path).unwrap(), bytes);
}
