use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use super::*;

const SPEC_ENV: &str = "KOPEK_LOCK_CHILD";
const VAULT_ENV: &str = "KOPEK_LOCK_VAULT";
const READY_ENV: &str = "KOPEK_LOCK_READY";
const BUSY_CODE: i32 = 7;
const OTHER_ERROR_CODE: i32 = 8;

fn start_of(name: &str) -> LockMode {
    match name {
        "flock" => LockMode::Flock,
        "record" => LockMode::RecordLock,
        other => panic!("unknown backend {other}"),
    }
}

/// The body of a child process: the test binary runs this test again with
/// `SPEC_ENV` set (`<backend>:<try|hold>`); without it the test does nothing.
#[test]
fn lock_child_entry() {
    let Ok(spec) = std::env::var(SPEC_ENV) else {
        return;
    };
    let vault = PathBuf::from(std::env::var(VAULT_ENV).unwrap());
    let (backend, action) = spec.split_once(':').unwrap();
    let lock = match VaultLock::acquire_from(&vault, start_of(backend)) {
        Ok(lock) => lock,
        Err(Error::VaultBusy(_)) => std::process::exit(BUSY_CODE),
        Err(_) => std::process::exit(OTHER_ERROR_CODE),
    };
    if action == "hold" {
        std::fs::write(std::env::var(READY_ENV).unwrap(), b"ready").unwrap();
        std::thread::sleep(Duration::from_secs(120));
    }
    drop(lock);
    std::process::exit(0);
}

fn child_command(vault: &Path, backend: &str, action: &str) -> Command {
    let mut command = Command::new(std::env::current_exe().unwrap());
    command
        .args(["--exact", "vault_io::lock::tests::lock_child_entry"])
        .args(["--test-threads=1", "--nocapture"])
        .env(SPEC_ENV, format!("{backend}:{action}"))
        .env(VAULT_ENV, vault)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command
}

/// Exit code of a second process that tries to take the lock once.
fn other_process_tries(vault: &Path, backend: &str) -> Option<i32> {
    child_command(vault, backend, "try")
        .status()
        .unwrap()
        .code()
}

struct Holder(Child);

impl Drop for Holder {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

impl Holder {
    /// A second process that holds the lock until it is killed.
    fn start(vault: &Path, backend: &str) -> Self {
        let ready = vault.with_extension("ready");
        let child = child_command(vault, backend, "hold")
            .env(READY_ENV, &ready)
            .spawn()
            .unwrap();
        let holder = Self(child);
        let deadline = Instant::now() + Duration::from_secs(30);
        while !ready.exists() {
            assert!(Instant::now() < deadline, "the holder never became ready");
            std::thread::sleep(Duration::from_millis(20));
        }
        holder
    }

    fn crash(mut self) {
        self.0.kill().unwrap();
        self.0.wait().unwrap();
    }
}

fn backends() -> Vec<&'static str> {
    if cfg!(unix) {
        vec!["flock", "record"]
    } else {
        vec!["flock"]
    }
}

fn lock_path(dir: &tempfile::TempDir) -> PathBuf {
    dir.path().join("v.wallet.lock")
}

#[cfg(unix)]
#[test]
fn the_record_lock_refuses_a_second_holder() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let file = File::create(lock_path(&dir)).unwrap();
    assert_eq!(lock_outcome_of_record_lock(&file), LockOutcome::Held);
    assert_eq!(other_process_tries(&vault, "record"), Some(BUSY_CODE));
}

#[test]
fn a_second_process_is_refused_until_the_first_lets_go() {
    for backend in backends() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path().join("v.wallet");
        let first = VaultLock::acquire_from(&vault, start_of(backend)).unwrap();
        assert_eq!(
            other_process_tries(&vault, backend),
            Some(BUSY_CODE),
            "{backend}"
        );
        drop(first);
        assert_eq!(other_process_tries(&vault, backend), Some(0), "{backend}");
    }
}

#[test]
fn a_held_vault_in_another_process_refuses_us() {
    for backend in backends() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path().join("v.wallet");
        let holder = Holder::start(&vault, backend);
        let refused = VaultLock::acquire_from(&vault, start_of(backend));
        assert!(matches!(refused, Err(Error::VaultBusy(_))), "{backend}");
        holder.crash();
        assert!(
            VaultLock::acquire_from(&vault, start_of(backend)).is_ok(),
            "{backend}"
        );
    }
}

#[test]
fn a_crash_releases_the_lock_at_once() {
    for backend in backends() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path().join("v.wallet");
        Holder::start(&vault, backend).crash();
        let lock = VaultLock::acquire_from(&vault, start_of(backend)).unwrap();
        assert_eq!(lock.mode(), start_of(backend), "{backend}");
    }
}

#[test]
fn the_ladder_falls_back_one_backend_at_a_time() {
    let vault = Path::new("/data/v.wallet");
    let never = || -> LockOutcome { panic!("must not be tried") };
    let climb_with = |start, flock, record| climb(vault, start, move || flock, move || record);

    assert_eq!(
        climb_with(LockMode::Flock, LockOutcome::Held, LockOutcome::Busy).unwrap(),
        LockMode::Flock
    );
    assert_eq!(
        climb_with(LockMode::Flock, LockOutcome::Unsupported, LockOutcome::Held).unwrap(),
        LockMode::RecordLock
    );
    assert_eq!(
        climb_with(
            LockMode::Flock,
            LockOutcome::Unsupported,
            LockOutcome::Unsupported
        )
        .unwrap(),
        LockMode::Unguarded
    );
    assert_eq!(
        climb(vault, LockMode::RecordLock, never, || LockOutcome::Held).unwrap(),
        LockMode::RecordLock
    );
    for refusal in [
        climb_with(LockMode::Flock, LockOutcome::Busy, LockOutcome::Held),
        climb_with(LockMode::Flock, LockOutcome::Unsupported, LockOutcome::Busy),
    ] {
        assert!(matches!(refusal, Err(Error::VaultBusy(_))));
    }
    for failure in [
        climb_with(
            LockMode::Flock,
            LockOutcome::Failed("EIO".into()),
            LockOutcome::Held,
        ),
        climb_with(
            LockMode::Flock,
            LockOutcome::Unsupported,
            LockOutcome::Failed("EIO".into()),
        ),
    ] {
        assert!(matches!(failure, Err(Error::Io(_))));
    }
}

#[test]
fn a_filesystem_without_locks_is_not_an_error() {
    for code in [38, 95] {
        let err = std::io::Error::from_raw_os_error(code);
        assert_eq!(
            lock_outcome(Err(TryLockError::Error(err))),
            LockOutcome::Unsupported
        );
    }
    let other = std::io::Error::from_raw_os_error(5);
    assert!(matches!(
        lock_outcome(Err(TryLockError::Error(other))),
        LockOutcome::Failed(_)
    ));
    assert_eq!(
        lock_outcome(Err(TryLockError::WouldBlock)),
        LockOutcome::Busy
    );
}

#[test]
fn the_mode_tells_which_backend_guards_the_vault() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    assert_eq!(VaultLock::detached().mode(), LockMode::Unguarded);
    let first = VaultLock::acquire(&vault).unwrap();
    assert_eq!(first.mode(), LockMode::Flock);
    assert_eq!(VaultLock::acquire(&vault).unwrap().mode(), LockMode::Flock);
    let unguarded = VaultLock::acquire_from(&vault, LockMode::Unguarded).unwrap();
    assert_eq!(unguarded.mode(), LockMode::Unguarded);
}

#[test]
fn the_same_process_may_acquire_again() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let first = VaultLock::acquire(&vault).unwrap();
    let second = VaultLock::acquire(&vault).unwrap();
    drop(first);
    assert_eq!(
        other_process_tries(&vault, "flock"),
        Some(BUSY_CODE),
        "the second handle still holds the shared lock"
    );
    drop(second);
    assert_eq!(other_process_tries(&vault, "flock"), Some(0));
}

#[test]
fn another_spelling_of_the_path_reuses_the_lock() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let respelled = dir.path().join(".").join("v.wallet");
    let first = VaultLock::acquire(&vault).unwrap();
    let second = VaultLock::acquire(&respelled);
    assert!(second.is_ok(), "one vault, one lock: {second:?}");
    drop(first);
}

#[cfg(unix)]
#[test]
fn a_symlinked_parent_directory_reuses_the_lock() {
    for backend in backends() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("real");
        std::fs::create_dir(&real).unwrap();
        let link = dir.path().join("link");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let start = start_of(backend);
        let first = VaultLock::acquire_from(&real.join("v.wallet"), start).unwrap();
        let second = VaultLock::acquire_from(&link.join("v.wallet"), start).unwrap();
        drop(first);
        assert_eq!(
            other_process_tries(&real.join("v.wallet"), backend),
            Some(BUSY_CODE),
            "{backend}: the second handle holds on"
        );
        drop(second);
        assert_eq!(
            other_process_tries(&real.join("v.wallet"), backend),
            Some(0),
            "{backend}"
        );
    }
}

#[cfg(unix)]
#[test]
fn closing_another_descriptor_of_the_lock_file_drops_a_record_lock() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let lock = VaultLock::acquire_from(&vault, LockMode::RecordLock).unwrap();
    assert_eq!(other_process_tries(&vault, "record"), Some(BUSY_CODE));
    drop(File::open(lock_path(&dir)).unwrap());
    assert_eq!(
        other_process_tries(&vault, "record"),
        Some(0),
        "POSIX record locks belong to the process: any close of the file drops them"
    );
    drop(lock);
}

#[test]
fn a_flock_survives_closing_another_descriptor_of_the_lock_file() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let lock = VaultLock::acquire(&vault).unwrap();
    drop(File::open(lock_path(&dir)).unwrap());
    assert_eq!(other_process_tries(&vault, "flock"), Some(BUSY_CODE));
    drop(lock);
}

#[test]
fn what_an_old_lock_file_contains_does_not_matter_and_is_left_alone() {
    let live_pid = std::process::id().to_string().into_bytes();
    let contents: [&[u8]; 4] = [&live_pid, b"4294967000", b"\xff\x00garbage\n", b""];
    for (index, content) in contents.into_iter().enumerate() {
        let dir = tempfile::tempdir().unwrap();
        let vault = dir.path().join("v.wallet");
        std::fs::write(lock_path(&dir), content).unwrap();
        drop(VaultLock::acquire(&vault).unwrap());
        assert_eq!(std::fs::read(lock_path(&dir)).unwrap(), content, "{index}");
    }
}

#[test]
fn dropping_the_last_handle_releases_the_lock() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    drop(VaultLock::acquire(&vault).unwrap());
    let other = File::options().write(true).open(lock_path(&dir)).unwrap();
    assert!(other.try_lock().is_ok());
}

/// A child process being started holds a copy of the descriptor until its `exec`.
#[test]
fn a_copied_descriptor_does_not_keep_the_lock() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let lock = VaultLock::acquire(&vault).unwrap();
    let inherited = lock._held.as_ref().unwrap().0.try_clone().unwrap();
    drop(lock);
    let other = File::options().write(true).open(lock_path(&dir)).unwrap();
    assert!(other.try_lock().is_ok());
    drop(inherited);
}

#[test]
fn a_second_instance_is_refused() {
    let dir = tempfile::tempdir().unwrap();
    let vault = dir.path().join("v.wallet");
    let other_instance = File::create(lock_path(&dir)).unwrap();
    other_instance.try_lock().unwrap();
    assert!(matches!(
        VaultLock::acquire(&vault),
        Err(Error::VaultBusy(_))
    ));
    other_instance.unlock().unwrap();
    drop(other_instance);
    assert!(VaultLock::acquire(&vault).is_ok());
}

fn rust_files(dir: &Path, found: &mut Vec<PathBuf>) {
    for entry in std::fs::read_dir(dir).unwrap().flatten() {
        let path = entry.path();
        if path.is_dir() {
            rust_files(&path, found);
        } else if path.extension().is_some_and(|ext| ext == "rs") {
            found.push(path);
        }
    }
}

#[test]
fn only_this_module_names_the_lock_file() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let mut files = Vec::new();
    rust_files(&crates, &mut files);
    assert!(files.len() > 50, "the scan must see the workspace");
    let marker = format!("\"{}lock\"", ".");
    let own = Path::new(file!())
        .parent()
        .unwrap()
        .file_name()
        .unwrap()
        .to_owned();
    let offenders: Vec<_> = files
        .iter()
        .filter(|path| !path.components().any(|part| part.as_os_str() == own))
        .filter(|path| path.file_name().is_some_and(|name| name != "lock.rs"))
        .filter(|path| std::fs::read_to_string(path).is_ok_and(|text| text.contains(&marker)))
        .collect();
    assert!(
        offenders.is_empty(),
        "the lock file is opened in lock.rs only: {offenders:?}"
    );
}
