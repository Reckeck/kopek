//! The developer vault browser: three read commands over the open vault.
//!
//! The gate lives in this file: every `#[cfg(debug_assertions)]` below (the handlers and their
//! entries in the list) plus the one on `kopek_usecases::service::vault_browser`. A release
//! build registers none of them. Widening the gate (a `dev-gate` module) is a change of these
//! attributes only.
//!
//! Each handler copies what it needs under the guard and returns; nothing awaits under it.

#[cfg(debug_assertions)]
use kopek_usecases::ipc_contract::{
    DevRecordInput, DevRecordsInput, DevRecordsPage, DevVaultOverview,
};
#[cfg(debug_assertions)]
use kopek_usecases::service::vault_browser;

#[cfg(debug_assertions)]
use crate::commands::{AppState, State, VaultSlot, require_vault};
#[cfg(debug_assertions)]
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The file card and one row per `VaultDoc` field. Side files are stat-ed, never opened.
#[cfg(debug_assertions)]
#[tauri::command]
pub async fn dev_vault_overview(state: State<'_, AppState>) -> Result<DevVaultOverview, IpcError> {
    let guard = require_vault(&state)?;
    let vault = guard.vault()?;
    vault_browser::overview(&vault.doc, &vault.path).map_err(IpcError::from)
}

/// A page of a collection's rows; `query` filters by the masked content.
#[cfg(debug_assertions)]
#[tauri::command]
pub async fn dev_vault_records(
    input: DevRecordsInput,
    state: State<'_, AppState>,
) -> Result<DevRecordsPage, IpcError> {
    let guard = require_vault(&state)?;
    vault_browser::records(&guard.vault()?.doc, &input).map_err(IpcError::from)
}

/// One record (or a whole single) as JSON, with the mask applied.
#[cfg(debug_assertions)]
#[tauri::command]
pub async fn dev_vault_record(
    input: DevRecordInput,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, IpcError> {
    let guard = require_vault(&state)?;
    vault_browser::record(&guard.vault()?.doc, &input.collection, input.index)
        .map_err(IpcError::from)
}

ipc_commands!(dev_vault_commands, DEV_VAULT_NAMES, commands::dev_vault: [#[cfg(debug_assertions)] dev_vault_overview, #[cfg(debug_assertions)] dev_vault_records, #[cfg(debug_assertions)] dev_vault_record]);
