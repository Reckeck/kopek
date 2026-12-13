//! Where the running app's socket is: the same places as the app's
//! `agent_socket/place.rs`, one socket `agent-<pid>.sock` per instance.
//!
//! - Flatpak: `$XDG_RUNTIME_DIR/app/<flatpak id>/` (`io.kopek.Kopek`, dev `dev.kopek.Kopek`);
//! - native: `$XDG_RUNTIME_DIR/kopek/` (dev `kopek-dev/`);
//! - without `XDG_RUNTIME_DIR` (macOS): `agent-sockets/` in the app's cache
//!   directory (`io.kopek.desktop`, dev `dev.kopek.desktop`).

use std::fs;
use std::path::{Path, PathBuf};

use crate::error::CliError;

/// The app's channel this client looks for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Channel {
    Release,
    Dev,
}

impl Channel {
    pub fn flatpak_id(self) -> &'static str {
        match self {
            Self::Release => "io.kopek.Kopek",
            Self::Dev => "dev.kopek.Kopek",
        }
    }

    fn native_dir(self) -> &'static str {
        match self {
            Self::Release => "kopek",
            Self::Dev => "kopek-dev",
        }
    }

    /// The desktop identifier Tauri names the cache directory after.
    fn identifier(self) -> &'static str {
        match self {
            Self::Release => "io.kopek.desktop",
            Self::Dev => "dev.kopek.desktop",
        }
    }

    /// The binary's name, for messages.
    pub fn binary(self) -> &'static str {
        match self {
            Self::Release => "kopek-cli",
            Self::Dev => "kopek-dev-cli",
        }
    }
}

/// What the places depend on, read once from the process (tests build their own).
#[derive(Debug, Clone, Default)]
pub struct Env {
    pub runtime_dir: Option<PathBuf>,
    pub config_home: Option<PathBuf>,
    pub cache_home: Option<PathBuf>,
    pub home: Option<PathBuf>,
    /// `LC_ALL`, `LC_MESSAGES` or `LANG`, the first set.
    pub lang: Option<String>,
}

fn absolute(name: &str) -> Option<PathBuf> {
    std::env::var_os(name)
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
}

impl Env {
    pub fn current() -> Self {
        Self {
            runtime_dir: absolute("XDG_RUNTIME_DIR"),
            config_home: absolute("XDG_CONFIG_HOME"),
            cache_home: absolute("XDG_CACHE_HOME"),
            home: absolute("HOME"),
            lang: ["LC_ALL", "LC_MESSAGES", "LANG"]
                .iter()
                .find_map(|name| std::env::var(name).ok().filter(|value| !value.is_empty())),
        }
    }

    /// `$XDG_CONFIG_HOME/kopek-cli/agents`, else `~/.config/kopek-cli/agents`.
    pub fn keys_dir(&self) -> Option<PathBuf> {
        let config = self
            .config_home
            .clone()
            .or_else(|| self.home.as_ref().map(|home| home.join(".config")))?;
        Some(config.join("kopek-cli").join("agents"))
    }

    fn cache_dir(&self) -> Option<PathBuf> {
        if cfg!(target_os = "macos") {
            return self
                .home
                .as_ref()
                .map(|home| home.join("Library").join("Caches"));
        }
        self.cache_home
            .clone()
            .or_else(|| self.home.as_ref().map(|home| home.join(".cache")))
    }
}

/// The directories to look in, in order.
pub fn candidate_dirs(channel: Channel, env: &Env) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(runtime) = &env.runtime_dir {
        dirs.push(runtime.join("app").join(channel.flatpak_id()));
        dirs.push(runtime.join(channel.native_dir()));
    }
    if let Some(cache) = env.cache_dir() {
        dirs.push(cache.join(channel.identifier()).join("agent-sockets"));
    }
    dirs
}

/// A running app's socket.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Instance {
    pub pid: u32,
    pub path: PathBuf,
}

fn pid_of(name: &str) -> Option<u32> {
    name.strip_prefix("agent-")?
        .strip_suffix(".sock")?
        .parse()
        .ok()
}

/// Whether `dir` is ours to trust: owned by our OS user and writable by
/// nobody else (no group or other write bit), so no one else can plant a
/// socket in it.
pub fn dir_is_ours(dir: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    // SAFETY: `getuid` cannot fail and touches no memory.
    let own = unsafe { libc::getuid() };
    fs::metadata(dir)
        .is_ok_and(|meta| meta.is_dir() && meta.uid() == own && meta.mode() & 0o022 == 0)
}

/// The sockets in `dirs` whose instance runs ([`live`]), by pid. A
/// directory that is not ours ([`dir_is_ours`]) is skipped.
pub fn instances(dirs: &[PathBuf], alive: impl Fn(&Instance) -> bool) -> Vec<Instance> {
    let mut found: Vec<Instance> = dirs
        .iter()
        .filter(|dir| dir_is_ours(dir))
        .filter_map(|dir| fs::read_dir(dir).ok())
        .flat_map(|entries| entries.flatten())
        .filter_map(|entry| {
            let pid = entry.file_name().to_str().and_then(pid_of)?;
            Some(Instance {
                pid,
                path: entry.path(),
            })
        })
        .filter(|instance| alive(instance))
        .collect();
    found.sort_by(|left, right| left.pid.cmp(&right.pid).then(left.path.cmp(&right.path)));
    found.dedup_by(|later, earlier| later.pid == earlier.pid);
    found
}

/// Whether `path` lies in a Flatpak app's runtime directory (`…/app/<flatpak id>/`).
fn in_flatpak_dir(path: &Path, channel: Channel) -> bool {
    let Some(dir) = path.parent() else {
        return false;
    };
    dir.file_name().and_then(|name| name.to_str()) == Some(channel.flatpak_id())
        && dir
            .parent()
            .and_then(Path::file_name)
            .and_then(|name| name.to_str())
            == Some("app")
}

/// Whether the instance behind a socket runs. A Flatpak app numbers its socket inside its own
/// sandbox (its own PID namespace, or its Flatpak instance id): neither the host nor the
/// sandbox of `flatpak run --command=kopek-cli` can check that number, so a socket there is
/// asked directly (a stale one refuses the connection). Elsewhere the pid is checked.
pub fn live(instance: &Instance, channel: Channel) -> bool {
    if in_flatpak_dir(&instance.path, channel) {
        answers(&instance.path)
    } else {
        pid_alive(instance.pid)
    }
}

/// Whether something listens on the socket. The probe connection is closed at once; the app
/// drops it as a hello that never came.
pub fn answers(path: &Path) -> bool {
    std::os::unix::net::UnixStream::connect(path).is_ok()
}

/// The one instance to talk to: `wanted` (`--instance <pid>`), or the only one.
pub fn choose(found: &[Instance], wanted: Option<u32>) -> Result<Instance, CliError> {
    if let Some(pid) = wanted {
        return found
            .iter()
            .find(|instance| instance.pid == pid)
            .cloned()
            .ok_or_else(|| {
                CliError::new(
                    "APP_NOT_FOUND",
                    format!("no running Kopek with pid {pid}; found: {}", list(found)),
                )
            });
    }
    match found {
        [] => Err(CliError::new(
            "APP_NOT_FOUND",
            "no running Kopek with agent access on: open the app, unlock the vault and turn on Settings › Security › Agents",
        )),
        [one] => Ok(one.clone()),
        _ => Err(CliError::new(
            "USAGE",
            format!(
                "several Kopek instances run; choose one with --instance <pid>: {}",
                list(found)
            ),
        )),
    }
}

fn list(found: &[Instance]) -> String {
    if found.is_empty() {
        return "none".into();
    }
    found
        .iter()
        .map(|instance| format!("{} ({})", instance.pid, instance.path.display()))
        .collect::<Vec<_>>()
        .join(", ")
}

/// Whether a process with `pid` runs as us (signal 0 checks without
/// sending). `EPERM`: it runs, but as another user, so it is not our app.
pub fn pid_alive(pid: u32) -> bool {
    let Ok(pid) = libc::pid_t::try_from(pid) else {
        return false;
    };
    if pid <= 0 {
        return false;
    }
    // SAFETY: `kill` with signal 0 only checks that the process exists.
    let result = unsafe { libc::kill(pid, 0) };
    result == 0
}

/// The socket path as text.
pub fn display(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env(runtime: Option<&Path>) -> Env {
        Env {
            runtime_dir: runtime.map(Path::to_path_buf),
            cache_home: Some(PathBuf::from("/home/ann/.cache")),
            home: Some(PathBuf::from("/home/ann")),
            ..Env::default()
        }
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn the_places_match_the_app_for_both_channels() {
        let runtime = Path::new("/run/user/1000");
        assert_eq!(
            candidate_dirs(Channel::Release, &env(Some(runtime))),
            vec![
                PathBuf::from("/run/user/1000/app/io.kopek.Kopek"),
                PathBuf::from("/run/user/1000/kopek"),
                PathBuf::from("/home/ann/.cache/io.kopek.desktop/agent-sockets"),
            ]
        );
        assert_eq!(
            candidate_dirs(Channel::Dev, &env(Some(runtime))),
            vec![
                PathBuf::from("/run/user/1000/app/dev.kopek.Kopek"),
                PathBuf::from("/run/user/1000/kopek-dev"),
                PathBuf::from("/home/ann/.cache/dev.kopek.desktop/agent-sockets"),
            ]
        );
        assert_eq!(
            candidate_dirs(Channel::Dev, &env(None)),
            vec![PathBuf::from(
                "/home/ann/.cache/dev.kopek.desktop/agent-sockets"
            )]
        );
        assert!(candidate_dirs(Channel::Dev, &Env::default()).is_empty());
    }

    #[test]
    fn sockets_of_live_pids_are_found_in_every_place() {
        let root = tempfile::tempdir().unwrap();
        let runtime = root.path();
        let flatpak = runtime.join("app/dev.kopek.Kopek");
        let native = runtime.join("kopek-dev");
        let release = runtime.join("kopek");
        for dir in [&flatpak, &native, &release] {
            fs::create_dir_all(dir).unwrap();
        }
        fs::write(flatpak.join("agent-41.sock"), b"").unwrap();
        fs::write(native.join("agent-42.sock"), b"").unwrap();
        fs::write(native.join("agent-43.sock"), b"").unwrap();
        fs::write(native.join("quick-add.sock"), b"").unwrap();
        fs::write(release.join("agent-44.sock"), b"").unwrap();
        let dirs = candidate_dirs(Channel::Dev, &env(Some(runtime)));
        let found = instances(&dirs, |instance| instance.pid != 43);
        let pids: Vec<u32> = found.iter().map(|instance| instance.pid).collect();
        assert_eq!(
            pids,
            vec![41, 42],
            "dead 43 and the release channel's 44 are not ours"
        );
        assert_eq!(found[0].path, flatpak.join("agent-41.sock"));
    }

    #[test]
    fn one_instance_is_chosen_or_the_error_lists_them() {
        let one = Instance {
            pid: 42,
            path: PathBuf::from("/run/user/1000/kopek/agent-42.sock"),
        };
        let other = Instance {
            pid: 77,
            path: PathBuf::from("/run/user/1000/kopek/agent-77.sock"),
        };
        assert_eq!(choose(&[], None).unwrap_err().code, "APP_NOT_FOUND");
        assert_eq!(choose(std::slice::from_ref(&one), None).unwrap(), one);
        let several = [one.clone(), other.clone()];
        let error = choose(&several, None).unwrap_err();
        assert_eq!(error.code, "USAGE");
        assert!(
            error.message.contains("42") && error.message.contains("77"),
            "{}",
            error.message
        );
        assert_eq!(choose(&several, Some(77)).unwrap(), other);
        assert_eq!(choose(&several, Some(5)).unwrap_err().code, "APP_NOT_FOUND");
    }

    #[test]
    fn keys_live_in_the_config_dir() {
        let mut env = env(None);
        assert_eq!(
            env.keys_dir().unwrap(),
            Path::new("/home/ann/.config/kopek-cli/agents")
        );
        env.config_home = Some(PathBuf::from("/tmp/config"));
        assert_eq!(
            env.keys_dir().unwrap(),
            Path::new("/tmp/config/kopek-cli/agents")
        );
    }

    #[test]
    fn a_flatpak_socket_is_live_when_it_answers_whatever_its_number() {
        // Inside the sandbox the app numbers its socket in its own PID namespace (here 2):
        // that number says nothing on the host or in the client's own sandbox.
        let root = tempfile::tempdir().unwrap();
        let flatpak = root.path().join("app/dev.kopek.Kopek");
        fs::create_dir_all(&flatpak).unwrap();
        let listening = Instance {
            pid: 2,
            path: flatpak.join("agent-2.sock"),
        };
        let _listener = std::os::unix::net::UnixListener::bind(&listening.path).unwrap();
        let stale = Instance {
            pid: std::process::id(),
            path: flatpak.join(format!("agent-{}.sock", std::process::id())),
        };
        drop(std::os::unix::net::UnixListener::bind(&stale.path).unwrap());
        assert!(live(&listening, Channel::Dev), "answers");
        assert!(!live(&stale, Channel::Dev), "a stale socket of a live pid");
        // A native socket is judged by its pid only.
        let native = Instance {
            pid: std::process::id(),
            path: root.path().join("kopek-dev/agent-1.sock"),
        };
        assert!(live(&native, Channel::Dev));

        let dirs = candidate_dirs(Channel::Dev, &env(Some(root.path())));
        let found = instances(&dirs, |instance| live(instance, Channel::Dev));
        assert_eq!(found, vec![listening]);
    }

    #[test]
    fn our_own_pid_is_alive() {
        assert!(pid_alive(std::process::id()));
        assert!(!pid_alive(0));
    }

    #[test]
    fn a_process_of_another_user_is_not_ours() {
        // SAFETY: `getuid` cannot fail and touches no memory.
        if unsafe { libc::getuid() } != 0 {
            assert!(!pid_alive(1), "init answers EPERM: it runs, but not as us");
        }
    }

    #[test]
    fn a_dir_others_may_write_to_is_skipped() {
        use std::os::unix::fs::PermissionsExt;

        let root = tempfile::tempdir().unwrap();
        let native = root.path().join("kopek-dev");
        fs::create_dir_all(&native).unwrap();
        fs::write(native.join("agent-42.sock"), b"").unwrap();
        let dirs = candidate_dirs(Channel::Dev, &env(Some(root.path())));
        for mode in [0o777, 0o770, 0o722] {
            fs::set_permissions(&native, fs::Permissions::from_mode(mode)).unwrap();
            assert!(instances(&dirs, |_| true).is_empty(), "{mode:o}");
        }
        fs::set_permissions(&native, fs::Permissions::from_mode(0o700)).unwrap();
        assert_eq!(instances(&dirs, |_| true).len(), 1);
        assert!(dir_is_ours(&native));
        // SAFETY: `getuid` cannot fail and touches no memory.
        if unsafe { libc::getuid() } != 0 {
            assert!(!dir_is_ours(Path::new("/")), "root's");
        }
    }
}
