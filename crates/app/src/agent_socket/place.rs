//! Where the socket lives (spec E3, after T1). One directory per channel, one
//! socket per running instance named by its pid:
//!
//! - inside Flatpak: `$XDG_RUNTIME_DIR/app/<flatpak-id>/`, the directory the
//!   host sees without extra `finish-args`;
//! - otherwise `$XDG_RUNTIME_DIR/kopek/` (release) or `kopek-dev/` (dev);
//! - without `XDG_RUNTIME_DIR` (macOS): `agent-sockets/` in the app's cache.
//!
//! The directory is 0700 and the socket 0600; sockets of dead pids are removed.
//!
//! Inside Flatpak the app runs in its own PID namespace (it is pid 2 in every
//! sandbox): the socket is numbered by the Flatpak instance id instead, and a
//! socket there is stale when it no longer answers, whatever its number.

use std::fs;
use std::io;
use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
use std::path::{Path, PathBuf};

/// What the choice of directory depends on, read once from the process.
#[derive(Debug, Clone, Default)]
pub struct SocketEnv {
    pub xdg_runtime_dir: Option<PathBuf>,
    /// `FLATPAK_ID`, or the id read from `/.flatpak-info`.
    pub flatpak_id: Option<String>,
    /// The `instance-id` of `/.flatpak-info`, inside Flatpak.
    pub flatpak_instance: Option<u32>,
    /// The app's cache directory, for the fallback.
    pub cache_dir: Option<PathBuf>,
    /// The dev channel (`dev.kopek.*`).
    pub dev: bool,
}

impl SocketEnv {
    /// The environment of this process.
    pub fn current(cache_dir: Option<PathBuf>) -> Self {
        Self {
            xdg_runtime_dir: std::env::var_os("XDG_RUNTIME_DIR")
                .map(PathBuf::from)
                .filter(|dir| dir.is_absolute()),
            flatpak_id: flatpak_id(),
            flatpak_instance: fs::read_to_string("/.flatpak-info")
                .ok()
                .and_then(|info| flatpak_instance_from_info(&info)),
            cache_dir,
            dev: crate::app_id::get().starts_with(crate::app_id::DEV_PREFIX),
        }
    }
}

fn flatpak_id() -> Option<String> {
    if let Some(id) = std::env::var("FLATPAK_ID").ok().filter(|id| valid_id(id)) {
        return Some(id);
    }
    let info = fs::read_to_string("/.flatpak-info").ok()?;
    flatpak_id_from_info(&info)
}

/// The `name=` of the `[Application]` group of `/.flatpak-info`.
fn flatpak_id_from_info(info: &str) -> Option<String> {
    let mut in_application = false;
    for line in info.lines().map(str::trim) {
        if line.starts_with('[') {
            in_application = line == "[Application]";
        } else if in_application && let Some(name) = line.strip_prefix("name=") {
            return Some(name.trim().to_owned()).filter(|id| valid_id(id));
        }
    }
    None
}

/// The `instance-id=` of the `[Instance]` group of `/.flatpak-info`: a number.
fn flatpak_instance_from_info(info: &str) -> Option<u32> {
    let mut in_instance = false;
    for line in info.lines().map(str::trim) {
        if line.starts_with('[') {
            in_instance = line == "[Instance]";
        } else if in_instance && let Some(id) = line.strip_prefix("instance-id=") {
            return id.trim().parse().ok();
        }
    }
    None
}

/// The number in this instance's socket name: the Flatpak instance id inside
/// Flatpak (every sandbox has its own pid 2), the pid elsewhere.
pub fn socket_number(env: &SocketEnv, pid: u32) -> u32 {
    match (&env.flatpak_id, env.flatpak_instance) {
        (Some(_), Some(instance)) => instance,
        _ => pid,
    }
}

/// Whether the instance behind a socket runs: inside Flatpak another
/// sandbox's number cannot be checked, so the socket is asked (a stale one
/// refuses the connection); elsewhere the pid is checked.
pub fn instance_alive(env: &SocketEnv, pid: u32, path: &Path) -> bool {
    if env.flatpak_id.is_some() {
        answers(path)
    } else {
        pid_alive(pid)
    }
}

/// Whether something listens on the socket (the probe is closed at once).
pub fn answers(path: &Path) -> bool {
    std::os::unix::net::UnixStream::connect(path).is_ok()
}

/// An application id never contains a path separator or `..`.
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .chars()
            .all(|symbol| symbol.is_ascii_alphanumeric() || matches!(symbol, '.' | '_' | '-'))
        && !id.contains("..")
}

/// The directory of this channel's sockets, or `None` when there is no safe place.
pub fn socket_dir(env: &SocketEnv) -> Option<PathBuf> {
    let channel = if env.dev { "kopek-dev" } else { "kopek" };
    match (&env.xdg_runtime_dir, &env.flatpak_id) {
        (Some(runtime), Some(id)) => Some(runtime.join("app").join(id)),
        (Some(runtime), None) => Some(runtime.join(channel)),
        (None, _) => env
            .cache_dir
            .as_ref()
            .map(|cache| cache.join("agent-sockets")),
    }
}

const PREFIX: &str = "agent-";
const SUFFIX: &str = ".sock";

/// The socket of the instance with `pid`.
pub fn socket_path(dir: &Path, pid: u32) -> PathBuf {
    dir.join(format!("{PREFIX}{pid}{SUFFIX}"))
}

fn pid_of(name: &str) -> Option<u32> {
    name.strip_prefix(PREFIX)?
        .strip_suffix(SUFFIX)?
        .parse()
        .ok()
}

/// Make the directory 0700. Inside Flatpak the directory exists and is the
/// app's; elsewhere it is made here. A directory owned by someone else is refused.
pub fn prepare_dir(dir: &Path) -> io::Result<()> {
    fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(dir)?;
    let meta = fs::symlink_metadata(dir)?;
    if !meta.is_dir() {
        return Err(io::Error::other("the socket directory is not a directory"));
    }
    use std::os::unix::fs::MetadataExt;
    if meta.uid() != super::peer::own_uid() {
        return Err(io::Error::other("the socket directory is not ours"));
    }
    fs::set_permissions(dir, fs::Permissions::from_mode(0o700))
}

/// Make the socket file 0600.
pub fn restrict_socket(path: &Path) -> io::Result<()> {
    fs::set_permissions(path, fs::Permissions::from_mode(0o600))
}

/// Remove the sockets in `dir` whose instance is gone. Our own and those of
/// live instances stay; files that are not agent sockets are not touched.
pub fn remove_stale(dir: &Path, own_pid: u32, alive: impl Fn(u32, &Path) -> bool) -> usize {
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    let mut removed = 0;
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(pid) = name.to_str().and_then(pid_of) else {
            continue;
        };
        if pid != own_pid && !alive(pid, &entry.path()) && fs::remove_file(entry.path()).is_ok() {
            removed += 1;
        }
    }
    removed
}

/// Whether a process with `pid` runs (signal 0 checks without sending).
pub fn pid_alive(pid: u32) -> bool {
    let Ok(pid) = libc::pid_t::try_from(pid) else {
        return false;
    };
    if pid <= 0 {
        return false;
    }
    // SAFETY: `kill` with signal 0 only checks that the process exists.
    let result = unsafe { libc::kill(pid, 0) };
    result == 0 || io::Error::last_os_error().raw_os_error() == Some(libc::EPERM)
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::MetadataExt;

    use super::*;

    fn env(runtime: Option<&str>, flatpak: Option<&str>, dev: bool) -> SocketEnv {
        SocketEnv {
            xdg_runtime_dir: runtime.map(PathBuf::from),
            flatpak_id: flatpak.map(str::to_owned),
            flatpak_instance: None,
            cache_dir: Some(PathBuf::from("/cache/kopek")),
            dev,
        }
    }

    #[test]
    fn the_directory_depends_on_channel_flatpak_and_runtime_dir() {
        let dir = |env: &SocketEnv| socket_dir(env).unwrap();
        assert_eq!(
            dir(&env(Some("/run/user/1000"), None, false)),
            Path::new("/run/user/1000/kopek")
        );
        assert_eq!(
            dir(&env(Some("/run/user/1000"), None, true)),
            Path::new("/run/user/1000/kopek-dev")
        );
        assert_eq!(
            dir(&env(Some("/run/user/1000"), Some("io.kopek.Kopek"), false)),
            Path::new("/run/user/1000/app/io.kopek.Kopek")
        );
        assert_eq!(
            dir(&env(None, None, false)),
            Path::new("/cache/kopek/agent-sockets")
        );
        let nowhere = SocketEnv::default();
        assert_eq!(socket_dir(&nowhere), None);
    }

    #[test]
    fn the_flatpak_id_is_read_from_flatpak_info_and_checked() {
        let info = "[Application]\nname=dev.kopek.Kopek\nruntime=x\n\n[Instance]\nname=other\n";
        assert_eq!(
            flatpak_id_from_info(info).as_deref(),
            Some("dev.kopek.Kopek")
        );
        assert_eq!(flatpak_id_from_info("[Instance]\nname=a.b\n"), None);
        assert_eq!(flatpak_id_from_info("[Application]\nname=../etc\n"), None);
        assert!(!valid_id("a/b"));
        assert!(valid_id("io.kopek.Kopek"));
    }

    #[test]
    fn one_socket_per_instance_named_by_pid() {
        let dir = Path::new("/run/user/1000/kopek");
        assert_eq!(socket_path(dir, 42), dir.join("agent-42.sock"));
        assert_eq!(pid_of("agent-42.sock"), Some(42));
        assert_eq!(pid_of("agent-x.sock"), None);
        assert_eq!(pid_of("quick-add.sock"), None);
    }

    #[test]
    fn the_directory_is_0700_and_the_socket_0600() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("kopek-dev");
        prepare_dir(&dir).unwrap();
        assert_eq!(fs::metadata(&dir).unwrap().mode() & 0o777, 0o700);
        // An existing looser directory is tightened.
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o755)).unwrap();
        prepare_dir(&dir).unwrap();
        assert_eq!(fs::metadata(&dir).unwrap().mode() & 0o777, 0o700);
        let path = socket_path(&dir, std::process::id());
        let _listener = std::os::unix::net::UnixListener::bind(&path).unwrap();
        restrict_socket(&path).unwrap();
        assert_eq!(fs::metadata(&path).unwrap().mode() & 0o777, 0o600);
    }

    #[test]
    fn a_file_in_place_of_the_directory_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("kopek");
        fs::write(&file, b"").unwrap();
        assert!(prepare_dir(&file).is_err());
    }

    #[test]
    fn stale_sockets_of_dead_pids_are_removed_and_nothing_else() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        for name in ["agent-1.sock", "agent-2.sock", "agent-3.sock", "notes.txt"] {
            fs::write(dir.join(name), b"").unwrap();
        }
        let removed = remove_stale(dir, 3, |pid, _| pid == 2);
        assert_eq!(removed, 1);
        assert!(!dir.join("agent-1.sock").exists(), "dead pid");
        assert!(dir.join("agent-2.sock").exists(), "live pid");
        assert!(dir.join("agent-3.sock").exists(), "our own");
        assert!(dir.join("notes.txt").exists());
    }

    #[test]
    fn inside_flatpak_the_socket_is_numbered_by_the_instance_id() {
        let info = "[Application]\nname=io.kopek.Kopek\n\n[Instance]\ninstance-id=3141592653\napp-path=/app\n";
        assert_eq!(flatpak_instance_from_info(info), Some(3_141_592_653));
        assert_eq!(
            flatpak_instance_from_info("[Instance]\ninstance-id=x\n"),
            None
        );
        assert_eq!(
            flatpak_instance_from_info("[Application]\ninstance-id=7\n"),
            None
        );
        let mut sandboxed = env(Some("/run/user/1000"), Some("io.kopek.Kopek"), false);
        sandboxed.flatpak_instance = Some(3_141_592_653);
        assert_eq!(socket_number(&sandboxed, 2), 3_141_592_653);
        sandboxed.flatpak_instance = None;
        assert_eq!(socket_number(&sandboxed, 2), 2, "no instance id: the pid");
        let mut native = env(Some("/run/user/1000"), None, false);
        native.flatpak_instance = Some(7);
        assert_eq!(socket_number(&native, 42), 42);
    }

    #[test]
    fn inside_flatpak_a_socket_is_stale_when_it_no_longer_answers() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        let listening = socket_path(dir, 11);
        let _listener = std::os::unix::net::UnixListener::bind(&listening).unwrap();
        // A socket left by a crashed instance, numbered like a live pid.
        let left = socket_path(dir, std::process::id());
        drop(std::os::unix::net::UnixListener::bind(&left).unwrap());
        let sandboxed = env(Some("/run/user/1000"), Some("io.kopek.Kopek"), false);
        let removed = remove_stale(dir, 99, |pid, path| instance_alive(&sandboxed, pid, path));
        assert_eq!(removed, 1);
        assert!(listening.exists(), "another sandbox's live socket stays");
        assert!(!left.exists());
        let native = env(Some("/run/user/1000"), None, false);
        assert!(
            instance_alive(&native, std::process::id(), &left),
            "native: the pid decides"
        );
    }

    #[test]
    fn our_own_pid_is_alive() {
        assert!(pid_alive(std::process::id()));
        assert!(!pid_alive(0));
    }
}
