//! Android side of bank notifications (spec bank-push): a notification listener that looks into the banks the
//! user switched on and nothing else, and a queue sealed with a Keystore key, where what it saw waits for the
//! vault to open.
//!
//! Off Android every call answers that it is not supported.

use std::marker::PhantomData;

use serde::{Deserialize, Serialize};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Manager, Runtime};

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "io.kopek.bankpush";

pub type Result<T> = std::result::Result<T, String>;

/// Whether notifications can be read, and what the queue holds.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Access {
    /// The user gave the app notification access.
    pub granted: bool,
    /// The system keeps the listener bound.
    pub connected: bool,
    pub waiting: u32,
    /// Notifications lost since the last drain.
    pub dropped: u32,
    /// Milliseconds since 1970, 0 when nothing was captured yet.
    pub last_capture: i64,
}

/// A captured notification. No `Debug`: it must not reach a log by accident.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    /// Its name in the queue, for [`BankPush::remove`].
    pub name: String,
    pub package: String,
    pub key: String,
    pub posted_ms: i64,
    pub title: String,
    pub text: String,
    pub big_text: String,
}

#[derive(Deserialize)]
struct Records {
    records: Vec<Record>,
}

/// An app the user can open from the launcher.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct App {
    pub package: String,
    pub name: String,
    /// It has a notification on the screen now.
    pub notifies: bool,
}

#[derive(Deserialize)]
struct Apps {
    apps: Vec<App>,
}

/// The words of the app's own notice that something waits for review. `{count}` in the text becomes the number.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Notice {
    /// The name of the notices in the phone's settings.
    pub channel: String,
    pub title: String,
    pub text: String,
}

#[derive(Serialize)]
struct Allow {
    packages: Vec<String>,
    notice: Option<Notice>,
}

#[derive(Serialize)]
struct Remove {
    names: Vec<String>,
}

/// `app.bank_push()`.
pub struct BankPush<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: tauri::plugin::PluginHandle<R>,
    _runtime: PhantomData<fn() -> R>,
}

impl<R: Runtime> BankPush<R> {
    pub fn state(&self) -> Result<Access> {
        self.run("state", ())
    }

    /// Opens the system's page where the user gives the access.
    pub fn open_settings(&self) -> Result<()> {
        self.call("openSettings", ())
    }

    /// The apps of the phone, to pick from.
    pub fn apps(&self) -> Result<Vec<App>> {
        Ok(self.run::<Apps, _>("apps", ())?.apps)
    }

    /// The Android packages to look into; none switches the capture off. Without `notice` the phone says nothing
    /// about what it captured.
    pub fn allow(&self, packages: Vec<String>, notice: Option<Notice>) -> Result<()> {
        self.call("allow", Allow { packages, notice })
    }

    /// Takes the notifications still shown, and asks for the listener back when the system let go of it.
    pub fn refresh(&self) -> Result<()> {
        self.call("refresh", ())
    }

    /// What waits in the queue, oldest first. It stays there until [`Self::remove`].
    pub fn read(&self) -> Result<Vec<Record>> {
        Ok(self.run::<Records, _>("read", ())?.records)
    }

    /// Deletes the records the vault has taken.
    pub fn remove(&self, names: Vec<String>) -> Result<()> {
        self.call("remove", Remove { names })
    }

    /// Deletes everything that waits.
    pub fn clear(&self) -> Result<()> {
        self.call("clear", ())
    }

    fn call<P: Serialize>(&self, command: &str, payload: P) -> Result<()> {
        self.run::<serde::de::IgnoredAny, _>(command, payload)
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

pub trait BankPushExt<R: Runtime> {
    fn bank_push(&self) -> &BankPush<R>;
}

impl<R: Runtime, T: Manager<R>> BankPushExt<R> for T {
    fn bank_push(&self) -> &BankPush<R> {
        self.state::<BankPush<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("bankpush")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            let bank_push = BankPush {
                handle: api.register_android_plugin(PLUGIN_IDENTIFIER, "BankPushPlugin")?,
                _runtime: PhantomData,
            };
            #[cfg(not(target_os = "android"))]
            let bank_push = {
                let _ = api;
                BankPush::<R> {
                    _runtime: PhantomData,
                }
            };
            app.manage(bank_push);
            Ok(())
        })
        .build()
}
