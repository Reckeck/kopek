//! Android side of notices while the app is closed (`crates/plugin-notify`):
//! the Keystore key that wraps the key of the notification snapshot, the
//! plan Android fires from and the journal of what it showed. The rules are
//! in `notify_plan.rs`; here are only the calls.

use std::collections::HashSet;

use tauri::AppHandle;
use tauri_plugin_notify::{BgChannel, BgNotice, BgPlan, NotifyBgExt, PLAN_VERSION};

use kopek_model::NoticeRecord;

use crate::notify_plan::{PlanDraft, PlanStep, ShownEntry};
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

fn wire(draft: PlanDraft) -> BgPlan {
    BgPlan {
        version: PLAN_VERSION,
        vault_id: draft.vault_id,
        written_at_ms: draft.written_at_ms,
        channel: BgChannel {
            id: draft.channel_id,
            name: draft.channel_name,
            description: draft.channel_description,
        },
        summary_title: draft.summary_title,
        summary_body: draft.summary_body,
        hidden_body: draft.hidden_body,
        notices: draft
            .notices
            .into_iter()
            .map(|notice| BgNotice {
                key: notice.key,
                category: notice.category,
                title: notice.title,
                body: notice.body,
                link: notice.link,
                at: notice.at,
                at_ms: notice.at_ms,
            })
            .collect(),
    }
}

/// Bring Android's plan in line with the kept snapshot and the vault's log
/// (`logged`): hand it a new plan when what may fire changed, take the plan
/// away when nothing may. A call that failed leaves the memory as it was, so
/// the next look tries again. Returns whether the memory changed.
pub fn sync_plan(
    app: &AppHandle,
    memory: &mut NotifyMemory,
    logged: &HashSet<String>,
    now: i64,
    ru: bool,
    force: bool,
) -> bool {
    match crate::notify_plan::next_step(memory, logged, now, ru, force) {
        PlanStep::Keep => false,
        PlanStep::Arm(draft, digest) => {
            if app.notify_bg().arm(&wire(*draft)).is_err() {
                return false;
            }
            memory.armed = true;
            memory.plan_digest = Some(digest);
            true
        }
        PlanStep::Disarm => {
            // Android still holds the plan when this fails: it stays armed here too.
            if app.notify_bg().disarm().is_err() {
                return false;
            }
            let changed = memory.armed || memory.plan_digest.is_some();
            memory.armed = false;
            memory.plan_digest = None;
            changed
        }
    }
}

/// After a start: `armed` is what Android really holds, not what the kept
/// file remembers (a plan lost with the app's data, or armed and not saved).
pub fn reconcile(app: &AppHandle, memory: &mut NotifyMemory) {
    let Ok(status) = app.notify_bg().status() else {
        return;
    };
    if memory.armed != status.armed {
        memory.armed = status.armed;
        // Whatever Android holds is not known to be this plan: hand it over anew.
        memory.plan_digest = None;
    }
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

/// Take what Android showed into `shown`; what was new comes back, for the
/// bell. With a snapshot that can be kept it is saved and Android drops the
/// entries at once (a crash in between only hands them over again). Without
/// one the entries stay in Android's journal until they are in the vault's
/// log: [`ack_merged`].
pub fn drain(app: &AppHandle, memory: &mut NotifyMemory) -> Vec<NoticeRecord> {
    let Ok(journal) = app.notify_bg().take_shown() else {
        return Vec::new();
    };
    if journal.is_empty() {
        return Vec::new();
    }
    let count = u32::try_from(journal.len()).unwrap_or(u32::MAX);
    let entries = journal
        .into_iter()
        .map(|entry| ShownEntry {
            key: entry.key,
            category: entry.category,
            title: entry.title,
            body: entry.body,
            link: entry.link,
            at: entry.at,
            delivered_at: entry.delivered_at,
        })
        .collect();
    let fresh = crate::notify_plan::drain_into(memory, crate::notify_plan::records(entries));
    crate::notify_store::save(app, memory);
    if memory.persistent {
        let _ = app.notify_bg().ack_shown(count);
        memory.journal_unacked = 0;
    } else {
        memory.journal_unacked = count;
    }
    fresh
}

/// What was drained with nowhere to keep it is in the vault's log now (or
/// was refused for good): Android may drop it.
pub fn ack_merged(app: &AppHandle, memory: &mut NotifyMemory) {
    if memory.journal_unacked > 0 && app.notify_bg().ack_shown(memory.journal_unacked).is_ok() {
        memory.journal_unacked = 0;
    }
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
