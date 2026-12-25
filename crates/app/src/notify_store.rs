//! The notification snapshot kept for a locked vault (plan §14, option B).
//!
//! It lives in memory, and on disk only encrypted (XChaCha20-Poly1305) with a
//! random key kept in the OS keyring (Secret Service, Keychain, Credential
//! Manager). On Android the key lies next to the snapshot, wrapped by a
//! non-exportable key of the Android Keystore (`crates/plugin-notify`).
//! Without either it stays in memory: reminders still come while the app
//! runs, just not after a restart. Never written in the clear.

use std::collections::HashMap;
use std::path::PathBuf;
use std::time::Instant;

use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use tauri::{AppHandle, Manager};

use kopek_model::NoticeRecord;
use kopek_reports::notify_snapshot::{AlertBase, NotificationSnapshot};

#[cfg(desktop)]
const KEYRING_USER: &str = "notification-snapshot";
const FILE_NAME: &str = "notify-snapshot.bin";
/// Android: the snapshot key, wrapped by the Keystore.
#[cfg(any(target_os = "android", test))]
const KEY_FILE_NAME: &str = "notify-key.bin";
const NONCE_LEN: usize = 24;

/// What the scheduler keeps between ticks for notices while locked.
#[derive(Default)]
pub struct NotifyMemory {
    pub snapshot: Option<NotificationSnapshot>,
    /// Shown while the vault was locked; merged into its log at unlock.
    pub shown: Vec<NoticeRecord>,
    /// Alerts that fired while locked: `(alert_id, when)`.
    pub fired_alerts: Vec<(String, String)>,
    /// What each fired alert looked like when it was checked, by alert id.
    pub fired_bases: HashMap<String, AlertBase>,
    /// Whether the snapshot can be kept on disk (a keyring answered).
    pub persistent: bool,
    /// Android fires the scheduled notices from a plan it was handed: the
    /// locked app then tells none itself. Always false elsewhere.
    pub armed: bool,
    /// Android: the digest of the plan it was handed (`notify_plan::digest`),
    /// to hand over a new one only when what may fire changed.
    #[cfg(any(target_os = "android", test))]
    pub plan_digest: Option<u64>,
    /// Android: journal entries drained with nowhere to keep them, waiting
    /// to be dropped there once they are in the vault's log.
    #[cfg(target_os = "android")]
    pub journal_unacked: u32,
    pub last_snapshot: Option<Instant>,
    pub last_alert_check: Option<Instant>,
}

/// Every field defaults: a snapshot written by another build is missing
/// whatever was added since, and losing one collection must not throw the
/// rest of the file away.
#[derive(Default, serde::Serialize, serde::Deserialize)]
#[serde(default)]
struct Stored {
    snapshot: Option<NotificationSnapshot>,
    shown: Vec<NoticeRecord>,
    fired_alerts: Vec<(String, String)>,
    /// Absent in a file of an older build: those firings apply as before.
    fired_bases: HashMap<String, AlertBase>,
    /// Android holds a plan of this snapshot (see `NotifyMemory::armed`).
    armed: bool,
    /// The digest of that plan.
    plan_digest: Option<u64>,
}

fn file(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(FILE_NAME))
}

#[cfg(desktop)]
fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[cfg(desktop)]
fn unhex(text: &str) -> Option<[u8; 32]> {
    let mut out = [0u8; 32];
    if text.len() != 64 {
        return None;
    }
    for (index, slot) in out.iter_mut().enumerate() {
        *slot = u8::from_str_radix(text.get(index * 2..index * 2 + 2)?, 16).ok()?;
    }
    Some(out)
}

/// The snapshot key from the keyring, made on first use. `None` without one.
#[cfg(desktop)]
fn key(_app: &AppHandle) -> Option<[u8; 32]> {
    let entry = keyring::Entry::new(crate::app_id::get(), KEYRING_USER).ok()?;
    match entry.get_password() {
        Ok(stored) => unhex(&stored),
        Err(keyring::Error::NoEntry) => {
            if let Some(stored) = crate::legacy::adopt_secret(
                &crate::legacy::Keyring,
                crate::app_id::get(),
                KEYRING_USER,
            ) {
                return unhex(&stored);
            }
            let fresh: [u8; 32] = rand::random();
            entry.set_password(&hex(&fresh)).ok()?;
            Some(fresh)
        }
        Err(_) => None,
    }
}

/// The snapshot key from `notify-key.bin`, wrapped by the Android Keystore;
/// made on first use and kept for the life of the process, so the Keystore
/// is asked once and not at every save. `None` when the Keystore refuses:
/// the snapshot then stays in memory, as before.
#[cfg(target_os = "android")]
fn key(app: &AppHandle) -> Option<[u8; 32]> {
    static KEY: std::sync::OnceLock<[u8; 32]> = std::sync::OnceLock::new();
    if let Some(known) = KEY.get() {
        return Some(*known);
    }
    let path = app.path().app_config_dir().ok()?.join(KEY_FILE_NAME);
    let found = wrapped_key(
        &path,
        |secret| crate::platform_notify::wrap_secret(app, secret),
        |sealed| crate::platform_notify::unwrap_secret(app, sealed),
    )?;
    Some(*KEY.get_or_init(|| found))
}

/// No keyring and no plugin on iOS: the snapshot stays in memory.
#[cfg(target_os = "ios")]
fn key(_app: &AppHandle) -> Option<[u8; 32]> {
    None
}

/// The key kept wrapped in `path`. A file that does not unwrap to a key (a
/// first start, a restored backup — Keystore keys do not travel — or a
/// damaged file) is replaced by a fresh key: the snapshot it sealed is
/// unreadable anyway and the next lock writes a new one. `None` when the
/// fresh key cannot be wrapped or kept: nothing is then written to disk.
#[cfg(any(target_os = "android", test))]
fn wrapped_key(
    path: &std::path::Path,
    wrap: impl Fn(&[u8]) -> Option<Vec<u8>>,
    unwrap: impl Fn(&[u8]) -> Option<Vec<u8>>,
) -> Option<[u8; 32]> {
    let kept = std::fs::read(path)
        .ok()
        .and_then(|sealed| unwrap(&sealed))
        .and_then(|plain| <[u8; 32]>::try_from(plain.as_slice()).ok());
    if kept.is_some() {
        return kept;
    }
    let fresh: [u8; 32] = rand::random();
    let sealed = wrap(&fresh)?;
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    kopek_usecases::vault_io::local::atomic_write(path, &sealed).ok()?;
    Some(fresh)
}

/// Read what was kept on disk, if the keyring (the Keystore on Android) opens it.
pub fn load(app: &AppHandle) -> NotifyMemory {
    let Some(key) = key(app) else {
        return NotifyMemory::default();
    };
    let mut memory = NotifyMemory {
        persistent: true,
        ..NotifyMemory::default()
    };
    let Some(bytes) = file(app).and_then(|path| std::fs::read(path).ok()) else {
        return memory;
    };
    if bytes.len() <= NONCE_LEN {
        return memory;
    }
    let (nonce, sealed) = bytes.split_at(NONCE_LEN);
    let Ok(cipher) = XChaCha20Poly1305::new_from_slice(&key) else {
        return memory;
    };
    let Ok(nonce) = XNonce::try_from(nonce) else {
        return memory;
    };
    let Ok(plain) = cipher.decrypt(&nonce, sealed) else {
        return memory;
    };
    match serde_json::from_slice::<Stored>(&plain) {
        Ok(stored) => {
            memory.snapshot = stored.snapshot;
            memory.shown = stored.shown;
            memory.fired_alerts = stored.fired_alerts;
            memory.fired_bases = stored.fired_bases;
            memory.armed = stored.armed;
            #[cfg(any(target_os = "android", test))]
            {
                memory.plan_digest = stored.plan_digest;
            }
        }
        // It decrypted, so the keyring key is right and the file is ours:
        // nothing to retry, but a silent empty snapshot would look like a
        // first start for ever.
        Err(err) => eprintln!("notifications: the kept snapshot is unreadable: {err}"),
    }
    memory
}

/// Android: read what was kept on disk off the setup hook and take it into
/// the app's memory. The key comes from a blocking call into the Keystore
/// plugin, which must not hold the thread that starts the app: the
/// scheduler thread calls this before its first tick.
#[cfg(target_os = "android")]
pub fn load_late(app: &AppHandle) {
    let loaded = load(app);
    let state = app.state::<crate::commands::AppState>();
    let mut memory = state
        .notify
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    adopt(&mut memory, loaded);
    crate::platform_notify::reconcile(app, &mut memory);
}

/// Take what was read from disk into a memory that may have been written to
/// since the app started (a vault opened and locked before the read came
/// back): what is there stays, what was kept is added in front, nothing is
/// told twice.
#[cfg(any(target_os = "android", test))]
fn adopt(memory: &mut NotifyMemory, loaded: NotifyMemory) {
    memory.persistent = memory.persistent || loaded.persistent;
    if memory.snapshot.is_none() {
        memory.snapshot = loaded.snapshot;
        memory.armed = loaded.armed;
        memory.plan_digest = loaded.plan_digest;
    }
    let mut shown: Vec<NoticeRecord> = loaded
        .shown
        .into_iter()
        .filter(|kept| !memory.shown.iter().any(|record| record.key == kept.key))
        .collect();
    shown.append(&mut memory.shown);
    memory.shown = shown;
    let mut fired: Vec<(String, String)> = loaded
        .fired_alerts
        .into_iter()
        .filter(|(kept, _)| !memory.fired_alerts.iter().any(|(id, _)| id == kept))
        .collect();
    fired.append(&mut memory.fired_alerts);
    memory.fired_alerts = fired;
    for (id, base) in loaded.fired_bases {
        memory.fired_bases.entry(id).or_insert(base);
    }
}

/// Keep the memory on disk, encrypted; nothing is written without a key.
pub fn save(app: &AppHandle, memory: &mut NotifyMemory) {
    let Some(key) = key(app) else {
        memory.persistent = false;
        return;
    };
    memory.persistent = true;
    let Some(path) = file(app) else { return };
    let stored = Stored {
        snapshot: memory.snapshot.clone(),
        shown: memory.shown.clone(),
        fired_alerts: memory.fired_alerts.clone(),
        fired_bases: memory.fired_bases.clone(),
        armed: memory.armed,
        #[cfg(any(target_os = "android", test))]
        plan_digest: memory.plan_digest,
        #[cfg(not(any(target_os = "android", test)))]
        plan_digest: None,
    };
    let Ok(plain) = serde_json::to_vec(&stored) else {
        return;
    };
    let Ok(cipher) = XChaCha20Poly1305::new_from_slice(&key) else {
        return;
    };
    let nonce: [u8; NONCE_LEN] = rand::random();
    let Ok(sealed) = cipher.encrypt(&XNonce::from(nonce), plain.as_slice()) else {
        return;
    };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let mut bytes = nonce.to_vec();
    bytes.extend_from_slice(&sealed);
    let _ = kopek_usecases::vault_io::local::atomic_write(&path, &bytes);
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A snapshot file of a build that did not have a field yet still loads,
    /// with that field at its default.
    #[test]
    fn a_snapshot_from_an_older_build_loads_with_defaults() {
        let stored: Stored = serde_json::from_slice(b"{}").expect("a file from before the fields");
        assert!(stored.snapshot.is_none());
        assert!(stored.shown.is_empty());
        assert!(stored.fired_alerts.is_empty());
        assert!(stored.fired_bases.is_empty());
        assert!(!stored.armed);

        let partial: Stored = serde_json::from_slice(br#"{"shown":[]}"#).expect("older file");
        assert!(partial.fired_alerts.is_empty());
    }

    fn record(key: &str) -> NoticeRecord {
        kopek_model::notice(
            kopek_model::NoticeCategory::Reminder,
            key.to_string(),
            "Reminder",
            "Pay".to_string(),
            None,
            "2026-12-25T10:00:00Z".to_string(),
        )
    }

    fn snapshot(vault_id: &str) -> NotificationSnapshot {
        NotificationSnapshot {
            vault_id: vault_id.into(),
            ..NotificationSnapshot::default()
        }
    }

    /// The usual start: nothing happened before the late read came back.
    #[test]
    fn a_late_load_fills_an_untouched_memory() {
        let mut memory = NotifyMemory::default();
        let loaded = NotifyMemory {
            snapshot: Some(snapshot("kept")),
            shown: vec![record("one")],
            fired_alerts: vec![("alert".into(), "2026-12-25T10:00:00Z".into())],
            persistent: true,
            ..NotifyMemory::default()
        };
        adopt(&mut memory, loaded);
        assert!(memory.persistent);
        assert_eq!(
            memory.snapshot.map(|kept| kept.vault_id),
            Some("kept".into())
        );
        assert_eq!(memory.shown.len(), 1);
        assert_eq!(memory.fired_alerts.len(), 1);
    }

    /// A vault was opened and locked before the read came back: its newer
    /// snapshot stays, what was kept is not lost and nothing doubles.
    #[test]
    fn a_late_load_keeps_what_was_written_meanwhile() {
        let mut memory = NotifyMemory {
            snapshot: Some(snapshot("fresh")),
            shown: vec![record("two"), record("one")],
            fired_alerts: vec![("alert".into(), "later".into())],
            ..NotifyMemory::default()
        };
        let loaded = NotifyMemory {
            snapshot: Some(snapshot("kept")),
            shown: vec![record("zero"), record("one")],
            fired_alerts: vec![
                ("alert".into(), "earlier".into()),
                ("other".into(), "earlier".into()),
            ],
            persistent: true,
            ..NotifyMemory::default()
        };
        adopt(&mut memory, loaded);
        assert!(memory.persistent);
        assert_eq!(
            memory.snapshot.map(|kept| kept.vault_id),
            Some("fresh".into())
        );
        let keys: Vec<&str> = memory
            .shown
            .iter()
            .map(|record| record.key.as_str())
            .collect();
        assert_eq!(keys, vec!["zero", "two", "one"]);
        assert_eq!(
            memory.fired_alerts,
            vec![
                ("other".to_string(), "earlier".to_string()),
                ("alert".to_string(), "later".to_string()),
            ]
        );
    }

    /// A stand-in for the Keystore: reversible, and plainly not the secret.
    fn fake_wrap(secret: &[u8]) -> Option<Vec<u8>> {
        Some(secret.iter().map(|byte| byte ^ 0x5a).collect())
    }

    #[test]
    fn a_wrapped_key_is_made_once_and_read_back() {
        let dir = tempfile::tempdir().expect("a temp dir");
        let path = dir.path().join("config").join(KEY_FILE_NAME);

        let first = wrapped_key(&path, fake_wrap, fake_wrap).expect("a key on first use");
        let on_disk = std::fs::read(&path).expect("the wrapped key is kept");
        assert_ne!(
            on_disk,
            first.to_vec(),
            "the key is never kept in the clear"
        );
        assert_eq!(fake_wrap(&on_disk), Some(first.to_vec()));

        let second = wrapped_key(&path, fake_wrap, fake_wrap).expect("the same key");
        assert_eq!(second, first);
    }

    /// A restored backup: the file is there, the Keystore key is another.
    #[test]
    fn a_key_that_does_not_unwrap_is_replaced() {
        let dir = tempfile::tempdir().expect("a temp dir");
        let path = dir.path().join(KEY_FILE_NAME);
        let first = wrapped_key(&path, fake_wrap, fake_wrap).expect("a key");

        let second = wrapped_key(&path, fake_wrap, |_sealed| None).expect("a fresh key");
        assert_ne!(second, first);
        assert_eq!(
            wrapped_key(&path, fake_wrap, fake_wrap),
            Some(second),
            "the fresh key is the one kept"
        );
    }

    #[test]
    fn a_wrapped_key_of_a_wrong_length_is_replaced() {
        let dir = tempfile::tempdir().expect("a temp dir");
        let path = dir.path().join(KEY_FILE_NAME);
        std::fs::write(&path, fake_wrap(b"short").expect("wrapped")).expect("written");

        let key = wrapped_key(&path, fake_wrap, fake_wrap).expect("a fresh key");
        assert_eq!(wrapped_key(&path, fake_wrap, fake_wrap), Some(key));
    }

    /// The Keystore refuses: memory only, and nothing lands on disk.
    #[test]
    fn without_a_keystore_there_is_no_key_and_no_file() {
        let dir = tempfile::tempdir().expect("a temp dir");
        let path = dir.path().join(KEY_FILE_NAME);

        assert_eq!(wrapped_key(&path, |_secret| None, |_sealed| None), None);
        assert!(!path.exists());
    }

    #[test]
    fn a_key_survives_hex() {
        let key: [u8; 32] = rand::random();
        assert_eq!(unhex(&hex(&key)), Some(key));
        assert_eq!(unhex("zz"), None);
    }
}
