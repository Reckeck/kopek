//! Phone-only window behaviour, as commands that do nothing on a desktop:
//! the colour of the system bar icons, «minimise» on the system Back and the secure-window flag.
//! `async` on purpose: a sync command runs on the Android UI thread, and the
//! plugin call it makes waits for that thread, so it would deadlock.

use crate::ipc::commands::ipc_commands;
use tauri::AppHandle;

/// Light icons on a dark theme, dark ones on a light theme.
#[tauri::command]
pub async fn set_system_bars(app: AppHandle, dark: bool) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        use tauri_plugin_insets::InsetsExt;
        app.insets().set_bar_style(dark)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, dark);
        Ok(())
    }
}

/// Back on the home screen: the app goes to the background, it does not quit.
#[tauri::command]
pub async fn move_to_back(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        use tauri_plugin_insets::InsetsExt;
        app.insets().move_to_back()
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(())
    }
}

/// `FLAG_SECURE` on the window while a pairing QR and its code are on screen: no screenshot, no screen
/// recording, a blank thumbnail in the app switcher.
#[tauri::command]
pub async fn secure_screen(app: AppHandle, on: bool) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        use tauri_plugin_insets::InsetsExt;
        app.insets().secure_screen(on)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, on);
        Ok(())
    }
}

ipc_commands!(mobile_commands, MOBILE_NAMES, commands::mobile: [set_system_bars, move_to_back, secure_screen]);
