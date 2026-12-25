//! Android side of notices while the app is closed, killed or the phone has
//! rebooted:
//!
//! - a non-exportable AES key of the Android Keystore (no user
//!   authentication, StrongBox when the phone has one) that wraps the key of
//!   the app's notification snapshot and seals the plugin's own files;
//! - a **plan**: the notices that may be shown, already stripped of what must
//!   stay hidden, which Kotlin fires from alarms with no vault and no Rust;
//! - a **journal** of what Kotlin showed, which the app drains into the
//!   vault's notice log at the next unlock.
//!
//! The plugin knows nothing of Kopek's model: a category is the serde name
//! the app gave it, passed through untouched. Off Android every call answers
//! that it is not supported.

use std::marker::PhantomData;

use serde::{Deserialize, Serialize};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Manager, Runtime};

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "io.kopek.notify";

/// The version of [`BgPlan`] and of the files Kotlin keeps; an unknown one is
/// discarded there and the next plan replaces it.
pub const PLAN_VERSION: u32 = 1;

pub type Result<T> = std::result::Result<T, String>;

/// One notice of a plan: everything here may be shown on a locked phone.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgNotice {
    pub key: String,
    pub category: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    /// RFC3339, as the app keeps it.
    pub at: String,
    /// The same moment in Unix milliseconds, what an alarm takes.
    pub at_ms: i64,
}

/// The notification channel the notices go to; Kotlin creates it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgChannel {
    pub id: String,
    pub name: String,
    pub description: String,
}

/// What Kotlin may show while the vault is locked.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgPlan {
    pub version: u32,
    pub vault_id: String,
    pub written_at_ms: i64,
    pub channel: BgChannel,
    /// Title and body of the one notice that stands for the overdue ones
    /// beyond the first few; `{count}` in the body is replaced by Kotlin.
    pub summary_title: String,
    pub summary_body: String,
    /// What a locked screen shows instead of a notice's body.
    pub hidden_body: String,
    pub notices: Vec<BgNotice>,
}

/// A notice Kotlin showed, waiting to be merged into the vault's log.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgShown {
    pub key: String,
    pub category: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    pub at: String,
    /// RFC3339, when Android showed it.
    pub delivered_at: String,
}

/// What stands between a plan and the user seeing its notices.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BgStatus {
    pub notifications_allowed: bool,
    pub exact_alarms_allowed: bool,
    pub keystore_ok: bool,
    /// Kotlin holds a plan it can fire from.
    pub armed: bool,
}

#[derive(Serialize, Deserialize)]
struct Hex {
    hex: String,
}

#[derive(Serialize)]
struct Open {
    open: bool,
}

#[derive(Serialize)]
struct Count {
    count: u32,
}

#[derive(Deserialize)]
struct Shown {
    shown: Vec<BgShown>,
}

/// `app.notify_bg()`.
pub struct NotifyBg<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: tauri::plugin::PluginHandle<R>,
    _runtime: PhantomData<fn() -> R>,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn unhex(text: &str) -> Result<Vec<u8>> {
    if !text.len().is_multiple_of(2) {
        return Err("odd hex".into());
    }
    (0..text.len())
        .step_by(2)
        .map(|at| {
            text.get(at..at + 2)
                .and_then(|pair| u8::from_str_radix(pair, 16).ok())
                .ok_or_else(|| "bad hex".to_string())
        })
        .collect()
}

impl<R: Runtime> NotifyBg<R> {
    /// `secret` sealed with the Keystore key (IV + AES-GCM).
    pub fn wrap(&self, secret: &[u8]) -> Result<Vec<u8>> {
        let out: Hex = self.run("wrap", Hex { hex: hex(secret) })?;
        unhex(&out.hex)
    }

    /// The inverse of [`Self::wrap`].
    pub fn unwrap(&self, sealed: &[u8]) -> Result<Vec<u8>> {
        let out: Hex = self.run("unwrap", Hex { hex: hex(sealed) })?;
        unhex(&out.hex)
    }

    /// Seal and keep the plan, arm the alarm of its earliest notice and the
    /// periodic catch-up work.
    pub fn arm(&self, plan: &BgPlan) -> Result<()> {
        self.run::<serde::de::IgnoredAny, _>("arm", plan)
            .map(|_| ())
    }

    /// Delete the plan, cancel the alarm and the work.
    pub fn disarm(&self) -> Result<()> {
        self.run::<serde::de::IgnoredAny, _>("disarm", ())
            .map(|_| ())
    }

    /// The vault is open: the app tells the notices itself and Kotlin stays
    /// silent. The flag lives in the process, so its death means "locked".
    pub fn set_open(&self, open: bool) -> Result<()> {
        self.run::<serde::de::IgnoredAny, _>("setOpen", Open { open })
            .map(|_| ())
    }

    /// What Kotlin showed and the app has not taken yet, oldest first. The
    /// entries stay until [`Self::ack_shown`].
    pub fn take_shown(&self) -> Result<Vec<BgShown>> {
        let out: Shown = self.run("takeShown", ())?;
        Ok(out.shown)
    }

    /// Drop the first `count` entries of the journal: they are kept by the app.
    pub fn ack_shown(&self, count: u32) -> Result<()> {
        self.run::<serde::de::IgnoredAny, _>("ackShown", Count { count })
            .map(|_| ())
    }

    pub fn status(&self) -> Result<BgStatus> {
        self.run("status", ())
    }

    /// Open the system page where exact alarms are allowed for this app.
    pub fn open_exact_alarm_settings(&self) -> Result<()> {
        self.run::<serde::de::IgnoredAny, _>("openExactAlarmSettings", ())
            .map(|_| ())
    }

    #[cfg(target_os = "android")]
    fn run<T: serde::de::DeserializeOwned, P: Serialize>(
        &self,
        command: &str,
        payload: P,
    ) -> Result<T> {
        self.handle
            .run_mobile_plugin(command, payload)
            .map_err(|err| err.to_string())
    }

    #[cfg(not(target_os = "android"))]
    fn run<T, P: Serialize>(&self, command: &str, _payload: P) -> Result<T> {
        Err(format!("{command}: Android only"))
    }
}

pub trait NotifyBgExt<R: Runtime> {
    fn notify_bg(&self) -> &NotifyBg<R>;
}

impl<R: Runtime, T: Manager<R>> NotifyBgExt<R> for T {
    fn notify_bg(&self) -> &NotifyBg<R> {
        self.state::<NotifyBg<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("notify")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            let notify = NotifyBg {
                handle: api.register_android_plugin(PLUGIN_IDENTIFIER, "NotifyPlugin")?,
                _runtime: PhantomData,
            };
            #[cfg(not(target_os = "android"))]
            let notify = {
                let _ = api;
                NotifyBg::<R> {
                    _runtime: PhantomData,
                }
            };
            app.manage(notify);
            Ok(())
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_survive_hex() {
        let bytes: Vec<u8> = (0..=255).collect();
        assert_eq!(unhex(&hex(&bytes)), Ok(bytes));
        assert!(unhex("abc").is_err());
        assert!(unhex("zz").is_err());
    }

    /// Kotlin reads the plan by these names: a rename here is a new version.
    #[test]
    fn a_plan_goes_to_kotlin_in_camel_case() {
        let plan = BgPlan {
            version: PLAN_VERSION,
            vault_id: "vault".into(),
            written_at_ms: 1,
            channel: BgChannel {
                id: "kopek-notices".into(),
                name: "Notices".into(),
                description: "Reminders".into(),
            },
            summary_title: "Kopek".into(),
            summary_body: "{count} more".into(),
            hidden_body: "Details after unlocking".into(),
            notices: vec![BgNotice {
                key: "reminder:one:2026-12-25T10:00:00Z".into(),
                category: "reminder".into(),
                title: "Reminder".into(),
                body: "Pay".into(),
                link: None,
                at: "2026-12-25T10:00:00Z".into(),
                at_ms: 1_798_192_800_000,
            }],
        };
        let json = serde_json::to_value(&plan).expect("a plan is plain data");
        assert_eq!(json["version"], 1);
        assert_eq!(json["vaultId"], "vault");
        assert_eq!(json["writtenAtMs"], 1);
        assert_eq!(json["summaryBody"], "{count} more");
        assert_eq!(json["hiddenBody"], "Details after unlocking");
        assert_eq!(json["notices"][0]["atMs"], 1_798_192_800_000_i64);
        assert!(json["notices"][0]["link"].is_null());
    }

    #[test]
    fn a_journal_entry_comes_from_kotlin_in_camel_case() {
        let shown: Shown = serde_json::from_str(
            r#"{"shown":[{"key":"k","category":"reminder","title":"t","body":"b","link":null,
                "at":"2026-12-25T10:00:00Z","deliveredAt":"2026-12-25T10:00:05Z"}]}"#,
        )
        .expect("the journal's shape");
        assert_eq!(shown.shown.len(), 1);
        assert_eq!(shown.shown[0].delivered_at, "2026-12-25T10:00:05Z");
    }

    #[test]
    fn a_status_comes_from_kotlin_in_camel_case() {
        let status: BgStatus = serde_json::from_str(
            r#"{"notificationsAllowed":true,"exactAlarmsAllowed":false,"keystoreOk":true,"armed":true}"#,
        )
        .expect("the status's shape");
        assert!(status.notifications_allowed);
        assert!(!status.exact_alarms_allowed);
        assert!(status.keystore_ok);
        assert!(status.armed);
    }
}
