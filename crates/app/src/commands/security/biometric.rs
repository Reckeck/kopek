//! Quick unlock of a level-3 vault (H7A). The password is bound to the device by
//! the OS (`crate::biometric`); here are the commands, the level check and the
//! hand-over to the ordinary unlock. Errors go out as `"BIOMETRIC_*: message"`.

use std::path::Path;

use crate::commands::State;
use kopek_usecases::ipc_contract::security::{
    BiometricConfirmation, BiometricEnableInput, BiometricPurpose, BiometricState,
    BiometricUnlockInput, SecurityLevel,
};
use kopek_usecases::ipc_contract::{UnlockInput, VaultInfo};
use kopek_usecases::service::security_level::level_of_vault_file;
use tauri::{AppHandle, Manager};

use crate::biometric::{
    BioError, Clock, SecretCheck, Spent, SystemClock, judge_open, release_and_check, system_gate,
};
use crate::commands::{AppState, app_settings, require_vault};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// Quick unlock exists only for level 3; below it the state is `Unavailable`.
pub(crate) fn state_of(app: &AppHandle, path: &Path) -> BiometricState {
    let level_three = level_of_vault_file(path).is_ok_and(|level| level == SecurityLevel::Crypto);
    if !level_three {
        return BiometricState::Unavailable;
    }
    system_gate(&app_settings::config_dir(app)).state(&path.to_string_lossy())
}

/// The state for the vault file the lock screen shows (it is not open yet).
#[tauri::command]
pub async fn biometric_state(
    input: BiometricUnlockInput,
    app: AppHandle,
) -> Result<BiometricState, IpcError> {
    let path = crate::platform_fs::resolve_vault_to_open(&app, &input.path)?;
    Ok(state_of(&app, &path))
}

/// Bind the password of the open vault to the device. The password is checked
/// here first, so a typo cannot become the quick-unlock secret.
#[tauri::command]
pub async fn biometric_enable(
    input: BiometricEnableInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<BiometricState, IpcError> {
    let path = {
        let guard = require_vault(&state)?;
        let vault = guard.as_ref().ok_or("Vault is locked")?;
        if vault.security_level() != SecurityLevel::Crypto {
            return Err(BioError::Unavailable.to_ipc().into());
        }
        vault.check_password(&input.password)?;
        vault.path.clone()
    };
    let dir = app_settings::config_dir(&app);
    let id = path.to_string_lossy().into_owned();
    let secret = zeroize::Zeroizing::new(input.password.into_bytes());
    tokio::task::spawn_blocking(move || system_gate(&dir).enable(&id, &secret))
        .await
        .map_err(|_| BioError::Failed.to_ipc())?
        .map_err(BioError::to_ipc)?;
    Ok(state_of(&app, &path))
}

#[tauri::command]
pub async fn biometric_disable(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<BiometricState, IpcError> {
    let path = {
        let guard = require_vault(&state)?;
        guard.as_ref().ok_or("Vault is locked")?.path.clone()
    };
    system_gate(&app_settings::config_dir(&app)).disable(&path.to_string_lossy());
    Ok(state_of(&app, &path))
}

/// Release the password after the OS gesture and open the vault with it. This is
/// not a typed password: the 7-day window keeps running.
#[tauri::command]
pub async fn biometric_unlock(
    input: BiometricUnlockInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<VaultInfo, IpcError> {
    let path = crate::platform_fs::resolve_vault_to_open(&app, &input.path)?;
    if state_of(&app, &path) == BiometricState::Unavailable {
        return Err(BioError::Unavailable.to_ipc().into());
    }
    let dir = app_settings::config_dir(&app);
    let id = path.to_string_lossy().into_owned();
    let mut secret = tokio::task::spawn_blocking(move || system_gate(&dir).unlock(&id))
        .await
        .map_err(|_| BioError::Failed.to_ipc())?
        .map_err(BioError::to_ipc)?;
    // The bytes move into the string, which `unlock_with` wipes: no copy is left behind.
    let password =
        String::from_utf8(std::mem::take(&mut *secret)).map_err(|_| BioError::Failed.to_ipc())?;
    let opened = crate::commands::auth::unlock_with(
        UnlockInput {
            path: input.path,
            password,
        },
        &app,
        &state,
        false,
    )
    .await;
    if let Err(message) = &opened
        && message.to_string().starts_with("SECRET")
    {
        // The stored password no longer opens the vault: the binding is stale.
        system_gate(&app_settings::config_dir(&app)).disable(&path.to_string_lossy());
        return Err(BioError::Invalidated.to_ipc().into());
    }
    opened
}

/// Fingerprint instead of retyping the password of the open vault. Only while
/// quick entry is on and its 7-day window is open; the released password is
/// checked against the open vault here and never leaves. Typing the password
/// is what extends the window, so this does not.
#[tauri::command]
pub async fn biometric_confirm(
    purpose: BiometricPurpose,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<BiometricConfirmation, IpcError> {
    let path = {
        let guard = require_vault(&state)?;
        let vault = guard.as_ref().ok_or("Vault is locked")?;
        if vault.security_level() != SecurityLevel::Crypto {
            return Err(BioError::Unavailable.to_ipc().into());
        }
        vault.path.clone()
    };
    let dir = app_settings::config_dir(&app);
    let id = path.to_string_lossy().into_owned();
    let vault_id = id.clone();
    let checking = app.clone();
    let open_path = path.clone();
    tokio::task::spawn_blocking(move || {
        release_and_check(&system_gate(&dir), &id, |secret| {
            let state = checking.state::<AppState>();
            let Ok(guard) = state.vault.lock() else {
                return SecretCheck::NotOpen;
            };
            let open = guard.as_ref();
            judge_open(open.map(|vault| vault.path.as_path()), &open_path, || {
                open.is_some_and(|vault| vault.check_password(secret).is_ok())
            })
        })
    })
    .await
    .map_err(|_| BioError::Failed.to_ipc())?
    .map_err(BioError::to_ipc)?;
    let mut confirmations = state
        .confirmations
        .lock()
        .map_err(|_| BioError::Failed.to_ipc())?;
    Ok(confirmations.issue(purpose, &vault_id, SystemClock.now()))
}

/// What a send was authorised by: the typed password, or a spent confirmation
/// (which names the vault it was for, and cannot be made without being spent).
pub(crate) enum Presence<'input> {
    Password(&'input str),
    Confirmed(Spent),
}

/// Spend `confirmation` when there is one, else take the typed password.
pub(crate) fn presence_of<'input>(
    app: &AppHandle,
    purpose: BiometricPurpose,
    password: &'input str,
    confirmation: Option<&str>,
) -> Result<Presence<'input>, IpcError> {
    let Some(token) = confirmation else {
        return Ok(Presence::Password(password));
    };
    let state = app.state::<AppState>();
    let vault_id = {
        let guard = require_vault(&state)?;
        let vault = guard.as_ref().ok_or("Vault is locked")?;
        vault.path.to_string_lossy().into_owned()
    };
    let spent = state
        .confirmations
        .lock()
        .map_err(|_| IpcError::from(BioError::Failed.to_ipc()))?
        .consume(token, purpose, &vault_id, SystemClock.now())
        .map_err(|err| IpcError::from(err.to_ipc()))?;
    Ok(Presence::Confirmed(spent))
}

ipc_commands!(security_biometric_commands, SECURITY_BIOMETRIC_NAMES, commands::security::biometric: [biometric_state, biometric_enable, biometric_disable, biometric_unlock, biometric_confirm]);
