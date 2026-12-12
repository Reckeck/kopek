//! The agent's Ed25519 key, one file per agent name:
//! `<keys dir>/<name>.key`, the directory 0700 and the file 0600. A key file
//! anyone else may read is refused. The file is JSON: the name, the agent id
//! the app gave (once paired) and the PKCS#8 key in hex.

use std::fs;
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use ring::rand::SystemRandom;
use ring::signature::{Ed25519KeyPair, KeyPair};
use serde_json::{Value, json};

use crate::auth::{hex, unhex};
use crate::error::CliError;

pub struct AgentKey {
    pub name: String,
    /// The app's id for this agent, known after pairing.
    pub agent: Option<String>,
    pkcs8: Vec<u8>,
    pair: Ed25519KeyPair,
}

/// Never prints the private key.
impl std::fmt::Debug for AgentKey {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("AgentKey")
            .field("name", &self.name)
            .field("agent", &self.agent)
            .field("public_key", &self.public_key())
            .finish_non_exhaustive()
    }
}

impl AgentKey {
    /// A fresh key for `name`.
    pub fn generate(name: &str) -> Result<Self, CliError> {
        check_name(name)?;
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new())
            .map_err(|_| CliError::new("KEY", "could not make a key"))?;
        Self::from_pkcs8(name, None, pkcs8.as_ref().to_vec())
    }

    fn from_pkcs8(name: &str, agent: Option<String>, pkcs8: Vec<u8>) -> Result<Self, CliError> {
        let pair = Ed25519KeyPair::from_pkcs8(&pkcs8)
            .map_err(|_| CliError::new("KEY", "the key file holds no Ed25519 key"))?;
        Ok(Self {
            name: name.into(),
            agent,
            pkcs8,
            pair,
        })
    }

    /// The public key as the app stores it: 64 lowercase hex digits.
    pub fn public_key(&self) -> String {
        hex(self.pair.public_key().as_ref())
    }

    pub fn sign(&self, message: &[u8]) -> String {
        hex(self.pair.sign(message).as_ref())
    }
}

/// A name is also a file name: letters, digits, `.`, `_`, `-`, at most 64, not starting with `.`.
pub fn check_name(name: &str) -> Result<(), CliError> {
    let fine = !name.is_empty()
        && name.len() <= 64
        && !name.starts_with('.')
        && name
            .chars()
            .all(|symbol| symbol.is_ascii_alphanumeric() || matches!(symbol, '.' | '_' | '-'));
    if fine {
        Ok(())
    } else {
        Err(CliError::new(
            "USAGE",
            "the agent name is 1-64 letters, digits, '.', '_' or '-' and does not start with '.'",
        ))
    }
}

pub fn key_path(dir: &Path, name: &str) -> PathBuf {
    dir.join(format!("{name}.key"))
}

fn io(error: &std::io::Error, path: &Path) -> CliError {
    CliError::new("KEY", format!("{}: {error}", path.display()))
}

/// Store `key` (replacing its file atomically), making the directory 0700.
pub fn save(dir: &Path, key: &AgentKey) -> Result<PathBuf, CliError> {
    check_name(&key.name)?;
    fs::DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(dir)
        .map_err(|error| io(&error, dir))?;
    fs::set_permissions(dir, fs::Permissions::from_mode(0o700)).map_err(|error| io(&error, dir))?;
    let path = key_path(dir, &key.name);
    let temporary = dir.join(format!(".{}.key.tmp", key.name));
    let _ = fs::remove_file(&temporary);
    let body = json!({
        "name": key.name,
        "agent": key.agent,
        "pkcs8": hex(&key.pkcs8),
    });
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&temporary)
        .map_err(|error| io(&error, &temporary))?;
    file.write_all(body.to_string().as_bytes())
        .and_then(|()| file.sync_all())
        .map_err(|error| io(&error, &temporary))?;
    fs::rename(&temporary, &path).map_err(|error| io(&error, &path))?;
    Ok(path)
}

/// Read the key of `name`; a file others may read or write is refused.
pub fn load(dir: &Path, name: &str) -> Result<AgentKey, CliError> {
    check_name(name)?;
    let path = key_path(dir, name);
    let meta = fs::symlink_metadata(&path).map_err(|_| {
        CliError::new(
            "NOT_PAIRED",
            format!("no key for agent `{name}`: run `pair --name {name}` first"),
        )
    })?;
    if !meta.is_file() {
        return Err(CliError::new(
            "KEY",
            format!("{} is not a file", path.display()),
        ));
    }
    let mode = meta.permissions().mode() & 0o777;
    if mode & 0o077 != 0 {
        return Err(CliError::new(
            "KEY_MODE",
            format!(
                "{} is readable by others (mode {mode:o}); run `chmod 600` on it or pair again",
                path.display()
            ),
        ));
    }
    let text = fs::read_to_string(&path).map_err(|error| io(&error, &path))?;
    let body: Value = serde_json::from_str(&text)
        .map_err(|_| CliError::new("KEY", format!("{} is not a key file", path.display())))?;
    let pkcs8 = body["pkcs8"]
        .as_str()
        .and_then(unhex)
        .ok_or_else(|| CliError::new("KEY", format!("{} holds no key", path.display())))?;
    AgentKey::from_pkcs8(name, body["agent"].as_str().map(str::to_owned), pkcs8)
}

/// The names with a key file.
pub fn names(dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut found: Vec<String> = entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_str()?.strip_suffix(".key")?.to_owned();
            check_name(&name).ok().map(|()| name)
        })
        .collect();
    found.sort();
    found
}

/// The name to use: `wanted`, or the only key there is.
pub fn pick(dir: &Path, wanted: Option<&str>) -> Result<String, CliError> {
    if let Some(name) = wanted {
        return Ok(name.to_owned());
    }
    match names(dir).as_slice() {
        [] => Err(CliError::new(
            "NOT_PAIRED",
            "no agent key: run `pair --name <name>` first",
        )),
        [one] => Ok(one.clone()),
        several => Err(CliError::new(
            "USAGE",
            format!(
                "several agent keys; choose one with --name: {}",
                several.join(", ")
            ),
        )),
    }
}

/// Delete the key of `name`.
pub fn remove(dir: &Path, name: &str) -> Result<PathBuf, CliError> {
    check_name(name)?;
    let path = key_path(dir, name);
    fs::remove_file(&path)
        .map_err(|_| CliError::new("NOT_PAIRED", format!("no key for agent `{name}`")))?;
    Ok(path)
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::MetadataExt;

    use super::*;

    #[test]
    fn a_saved_key_is_0600_in_a_0700_dir_and_loads_back() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("kopek-cli/agents");
        let mut key = AgentKey::generate("helper").unwrap();
        key.agent = Some("agent-abc".into());
        let path = save(&dir, &key).unwrap();
        assert_eq!(fs::metadata(&dir).unwrap().mode() & 0o777, 0o700);
        assert_eq!(fs::metadata(&path).unwrap().mode() & 0o777, 0o600);
        let loaded = load(&dir, "helper").unwrap();
        assert_eq!(loaded.public_key(), key.public_key());
        assert_eq!(loaded.agent.as_deref(), Some("agent-abc"));
        assert_eq!(key.public_key().len(), 64);
        assert_eq!(names(&dir), vec!["helper".to_owned()]);
        assert_eq!(pick(&dir, None).unwrap(), "helper");
    }

    #[test]
    fn a_looser_key_file_is_refused() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        let path = save(dir, &AgentKey::generate("helper").unwrap()).unwrap();
        for mode in [0o640, 0o604, 0o660] {
            fs::set_permissions(&path, fs::Permissions::from_mode(mode)).unwrap();
            assert_eq!(
                load(dir, "helper").unwrap_err().code,
                "KEY_MODE",
                "{mode:o}"
            );
        }
        fs::set_permissions(&path, fs::Permissions::from_mode(0o400)).unwrap();
        assert!(load(dir, "helper").is_ok());
    }

    #[test]
    fn a_looser_existing_dir_is_tightened() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("agents");
        fs::create_dir(&dir).unwrap();
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o755)).unwrap();
        save(&dir, &AgentKey::generate("helper").unwrap()).unwrap();
        assert_eq!(fs::metadata(&dir).unwrap().mode() & 0o777, 0o700);
    }

    #[test]
    fn names_that_are_not_plain_file_names_are_refused() {
        for name in ["", ".hidden", "a/b", "../x", &"n".repeat(65), "имя"] {
            assert!(check_name(name).is_err(), "{name}");
        }
        check_name("claude-code_1.2").unwrap();
    }

    #[test]
    fn missing_garbage_and_removed_keys() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path();
        assert_eq!(load(dir, "helper").unwrap_err().code, "NOT_PAIRED");
        assert_eq!(pick(dir, None).unwrap_err().code, "NOT_PAIRED");
        let garbage = key_path(dir, "broken");
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&garbage)
            .unwrap()
            .write_all(b"{\"pkcs8\":\"zz\"}")
            .unwrap();
        assert_eq!(load(dir, "broken").unwrap_err().code, "KEY");
        save(dir, &AgentKey::generate("helper").unwrap()).unwrap();
        assert_eq!(pick(dir, None).unwrap_err().code, "USAGE", "two keys");
        remove(dir, "helper").unwrap();
        assert!(!key_path(dir, "helper").exists());
        assert_eq!(remove(dir, "helper").unwrap_err().code, "NOT_PAIRED");
    }
}
