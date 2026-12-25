//! Android side of notices while the app is closed (`crates/plugin-notify`):
//! the Keystore key that wraps the key of the notification snapshot.

use tauri::AppHandle;
use tauri_plugin_notify::NotifyBgExt;

/// `secret` encrypted with a non-exportable Keystore key; `None` when the
/// Keystore refused.
pub fn wrap_secret(app: &AppHandle, secret: &[u8]) -> Option<Vec<u8>> {
    app.notify_bg().wrap(secret).ok()
}

/// The inverse of [`wrap_secret`].
pub fn unwrap_secret(app: &AppHandle, sealed: &[u8]) -> Option<Vec<u8>> {
    app.notify_bg().unwrap(sealed).ok()
}
