//! The app was TradeApp (`dev.tradeapp.desktop`), then Multi Wallet Tracker
//! (`dev.mwt.desktop` dev, `mwt.desktop` release), now Kopek. On the first start under
//! the new identifier its directories, the keyring entries and the autostart entry move
//! over once, so the vault, settings, sync pairing and reminders stay where the user left
//! them. Each channel inherits from its own predecessors only: the release build takes
//! `mwt.desktop`, the dev build `dev.mwt.desktop` and, older still, `dev.tradeapp.desktop`.
//! These old names are the one place they stay in the code.

use std::path::PathBuf;

use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;

const DEV_IDENTIFIER: &str = "dev.kopek.desktop";
const PROD_IDENTIFIER: &str = "io.kopek.desktop";

/// The identifiers the build under `identifier` replaces, newest first.
/// Empty for a build that has none (Android keeps its data per application id).
pub fn predecessors(identifier: &str) -> &'static [&'static str] {
    match identifier {
        DEV_IDENTIFIER => &["dev.mwt.desktop", "dev.tradeapp.desktop"],
        PROD_IDENTIFIER => &["mwt.desktop"],
        _ => &[],
    }
}

/// The `productName`s the autostart entry may have been registered under, newest first.
pub fn predecessor_names(identifier: &str) -> &'static [&'static str] {
    match identifier {
        DEV_IDENTIFIER => &["Multi Wallet Tracker Dev", "TradeApp"],
        PROD_IDENTIFIER => &["Multi Wallet Tracker"],
        _ => &[],
    }
}

/// Move the old directories. Runs before the builder: Tauri opens the window,
/// and with it the webview storage in the new directory, before `setup`.
/// The bases are the ones Tauri's path resolver joins the identifier to.
pub fn migrate_dirs() {
    let identifier = crate::app_id::get();
    let olds = predecessors(identifier);
    if olds.is_empty() {
        return;
    }
    let bases = [
        dirs::data_dir(),
        dirs::config_dir(),
        dirs::data_local_dir(),
        dirs::cache_dir(),
    ];
    let mut moves: Vec<(PathBuf, PathBuf)> = Vec::new();
    for base in bases.into_iter().flatten() {
        let new = base.join(identifier);
        // On Windows and macOS several bases are the same directory.
        if moves.iter().any(|(_, done)| *done == new) {
            continue;
        }
        let candidates: Vec<PathBuf> = olds.iter().map(|old| base.join(old)).collect();
        match kopek_usecases::app_dirs::adopt_legacy_dirs(&candidates, &new) {
            Ok((Some(old), kopek_usecases::app_dirs::LegacyMove::Moved)) => {
                moves.push((old, new));
            }
            Ok((Some(old), kopek_usecases::app_dirs::LegacyMove::KeptNew)) => eprintln!(
                "{} already holds data: keeping it, leaving {} as it is",
                new.display(),
                old.display()
            ),
            Ok(_) => {}
            Err(err) => eprintln!("moving the old data to {}: {err}", new.display()),
        }
    }
    if let (false, Some(config)) = (moves.is_empty(), dirs::config_dir()) {
        crate::commands::vault_recents::rebase_paths(&config.join(identifier), &moves);
    }
}

/// Start with the system under the new name if the old one did.
pub fn migrate_autostart(app: &AppHandle) {
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    for name in predecessor_names(crate::app_id::get()) {
        let mut builder = auto_launch::AutoLaunchBuilder::new();
        builder
            .set_app_name(name)
            .set_app_path(&exe.display().to_string())
            .set_args(&["--hidden"]);
        #[cfg(target_os = "macos")]
        builder.set_macos_launch_mode(auto_launch::MacOSLaunchMode::LaunchAgent);
        // 0.6 defaults to the machine-wide registry key; the old entry lives under the current user.
        #[cfg(windows)]
        builder.set_windows_enable_mode(auto_launch::WindowsEnableMode::CurrentUser);
        let Ok(legacy) = builder.build() else {
            continue;
        };
        if legacy.is_enabled().unwrap_or(false)
            && legacy.disable().is_ok()
            && let Err(err) = app.autolaunch().enable()
        {
            eprintln!("autostart under the new name: {err}");
        }
    }
}

/// Where a secret can be read, written and removed, by keyring service and user.
#[cfg(desktop)]
pub trait SecretStore {
    fn get(&self, service: &str, user: &str) -> Option<String>;
    fn put(&self, service: &str, user: &str, value: &str) -> bool;
    fn delete(&self, service: &str, user: &str);
}

/// The OS keyring.
#[cfg(desktop)]
pub struct Keyring;

#[cfg(desktop)]
impl SecretStore for Keyring {
    fn get(&self, service: &str, user: &str) -> Option<String> {
        keyring::Entry::new(service, user).ok()?.get_password().ok()
    }

    fn put(&self, service: &str, user: &str, value: &str) -> bool {
        keyring::Entry::new(service, user).is_ok_and(|entry| entry.set_password(value).is_ok())
    }

    fn delete(&self, service: &str, user: &str) {
        if let Ok(entry) = keyring::Entry::new(service, user) {
            entry.delete_credential().ok();
        }
    }
}

/// The secret the old identifiers kept under `user`, copied under `identifier` and removed
/// from the old service only once the copy is written. `None` when there was none or the
/// copy failed (the old one stays). Call it only when `identifier` has no entry of its own.
#[cfg(desktop)]
pub fn adopt_secret(store: &impl SecretStore, identifier: &str, user: &str) -> Option<String> {
    for old in predecessors(identifier) {
        let Some(value) = store.get(old, user) else {
            continue;
        };
        if !store.put(identifier, user, &value) {
            return None;
        }
        store.delete(old, user);
        return Some(value);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_channel_inherits_its_own_data_only() {
        assert_eq!(
            predecessors("dev.kopek.desktop"),
            ["dev.mwt.desktop", "dev.tradeapp.desktop"]
        );
        assert_eq!(predecessors("io.kopek.desktop"), ["mwt.desktop"]);
        assert!(predecessors("dev.kopek.app").is_empty());
        assert!(predecessors("io.kopek.app").is_empty());
    }

    #[test]
    fn the_autostart_names_are_the_old_product_names() {
        assert_eq!(
            predecessor_names("dev.kopek.desktop"),
            ["Multi Wallet Tracker Dev", "TradeApp"]
        );
        assert_eq!(
            predecessor_names("io.kopek.desktop"),
            ["Multi Wallet Tracker"]
        );
    }

    #[cfg(desktop)]
    mod keyring {
        use std::cell::RefCell;
        use std::collections::HashMap;

        use super::super::*;

        #[derive(Default)]
        struct Memory {
            entries: RefCell<HashMap<(String, String), String>>,
            refuse_writes: bool,
        }

        impl Memory {
            fn with(service: &str, user: &str, value: &str) -> Self {
                let memory = Self::default();
                memory
                    .entries
                    .borrow_mut()
                    .insert((service.to_owned(), user.to_owned()), value.to_owned());
                memory
            }

            fn has(&self, service: &str, user: &str) -> bool {
                self.entries
                    .borrow()
                    .contains_key(&(service.to_owned(), user.to_owned()))
            }
        }

        impl SecretStore for Memory {
            fn get(&self, service: &str, user: &str) -> Option<String> {
                self.entries
                    .borrow()
                    .get(&(service.to_owned(), user.to_owned()))
                    .cloned()
            }

            fn put(&self, service: &str, user: &str, value: &str) -> bool {
                if self.refuse_writes {
                    return false;
                }
                self.entries
                    .borrow_mut()
                    .insert((service.to_owned(), user.to_owned()), value.to_owned());
                true
            }

            fn delete(&self, service: &str, user: &str) {
                self.entries
                    .borrow_mut()
                    .remove(&(service.to_owned(), user.to_owned()));
            }
        }

        const DEV: &str = "dev.kopek.desktop";

        #[test]
        fn an_old_secret_moves_to_the_new_service() {
            let store = Memory::with("dev.mwt.desktop", "sync-device-key", "secret");
            assert_eq!(
                adopt_secret(&store, DEV, "sync-device-key").as_deref(),
                Some("secret")
            );
            assert!(!store.has("dev.mwt.desktop", "sync-device-key"));
            assert_eq!(store.get(DEV, "sync-device-key").as_deref(), Some("secret"));
        }

        #[test]
        fn the_oldest_name_is_still_read() {
            let store = Memory::with("dev.tradeapp.desktop", "notification-snapshot", "k");
            assert_eq!(
                adopt_secret(&store, DEV, "notification-snapshot").as_deref(),
                Some("k")
            );
            assert!(!store.has("dev.tradeapp.desktop", "notification-snapshot"));
        }

        #[test]
        fn a_failed_write_keeps_the_old_secret() {
            let mut store = Memory::with("dev.mwt.desktop", "sync-device-key", "secret");
            store.refuse_writes = true;
            assert_eq!(adopt_secret(&store, DEV, "sync-device-key"), None);
            assert!(store.has("dev.mwt.desktop", "sync-device-key"));
        }

        #[test]
        fn another_channel_does_not_take_the_secret() {
            let store = Memory::with("dev.mwt.desktop", "sync-device-key", "secret");
            assert_eq!(
                adopt_secret(&store, "io.kopek.desktop", "sync-device-key"),
                None
            );
            assert!(store.has("dev.mwt.desktop", "sync-device-key"));
        }

        #[test]
        fn nothing_to_adopt_is_none() {
            assert_eq!(
                adopt_secret(&Memory::default(), DEV, "sync-device-key"),
                None
            );
        }
    }
}
