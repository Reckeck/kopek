//! Android side of notices while the app is closed (`crates/plugin-notify`):
//! the Keystore key that wraps the key of the notification snapshot, the
//! plan Android fires from and the journal of what it showed. The rules are
//! in `notify_plan.rs`; here are only the calls.

use std::collections::HashSet;

use tauri::AppHandle;
use tauri_plugin_notify::NotifyBgExt;

use kopek_model::NoticeRecord;

use crate::notify_store::NotifyMemory;

/// `secret` encrypted with a non-exportable Keystore key; `None` when the
/// Keystore refused.
pub fn wrap_secret(app: &AppHandle, secret: &[u8]) -> Option<Vec<u8>> {
    app.notify_bg().wrap(secret).ok()
}

/// The inverse of [`wrap_secret`].
pub fn unwrap_secret(app: &AppHandle, sealed: &[u8]) -> Option<Vec<u8>> {
    app.notify_bg().unwrap(sealed).ok()
}

/// Hand Android the plan of the kept snapshot, or take it away when there is
/// nothing it may fire (a sync client, system notices off, no Keystore).
/// What the vault's log holds is `memory.logged`.
pub fn push_plan(app: &AppHandle, memory: &mut NotifyMemory, now: i64, ru: bool) {
    let shown: HashSet<String> = memory
        .shown
        .iter()
        .map(|record| record.key.clone())
        .collect();
    let plan = memory
        .snapshot
        .as_ref()
        .filter(|_| memory.persistent)
        .and_then(|snapshot| crate::notify_plan::plan(snapshot, &shown, &memory.logged, now, ru));
    memory.armed = match plan {
        Some(plan) => app.notify_bg().arm(&plan).is_ok(),
        None => {
            let _ = app.notify_bg().disarm();
            false
        }
    };
}

/// Take the plan away: the sandbox is open, nothing of the real vault fires.
pub fn disarm(app: &AppHandle, memory: &mut NotifyMemory) {
    let _ = app.notify_bg().disarm();
    memory.armed = false;
}

/// The notification id Android's plan shows a notice under: Kotlin's
/// `key.hashCode()`. The app shows the same notice under the same id, so one
/// told by both replaces itself instead of doubling.
pub fn notice_id(key: &str) -> i32 {
    crate::notify_plan::java_hash(key)
}

/// The vault is open (the app tells the notices) or locked (Android does).
pub fn set_open(app: &AppHandle, open: bool) {
    let _ = app.notify_bg().set_open(open);
}

/// Take what Android showed into `shown` and keep it, then let Android drop
/// it. What was new comes back, for the bell. Saved before the ack: a crash
/// in between only hands the same entries over again.
pub fn drain(app: &AppHandle, memory: &mut NotifyMemory) -> Vec<NoticeRecord> {
    let Ok(journal) = app.notify_bg().take_shown() else {
        return Vec::new();
    };
    if journal.is_empty() {
        return Vec::new();
    }
    let count = u32::try_from(journal.len()).unwrap_or(u32::MAX);
    let fresh = crate::notify_plan::drain_into(memory, crate::notify_plan::records(journal));
    crate::notify_store::save(app, memory);
    if memory.persistent {
        let _ = app.notify_bg().ack_shown(count);
    }
    fresh
}

/// What stands between the notices and a closed app; `None` when the plugin
/// did not answer.
pub fn status(app: &AppHandle) -> Option<tauri_plugin_notify::BgStatus> {
    app.notify_bg().status().ok()
}

/// Open the system page of exact alarms; `false` when it could not be opened.
pub fn open_exact_alarm_settings(app: &AppHandle) -> bool {
    app.notify_bg().open_exact_alarm_settings().is_ok()
}
