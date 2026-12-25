//! The risk findings of the followed crypto accounts (spec crypto-risks).
//!
//! The list is computed on the call from the vault, what this device's last
//! pass read (`cryptotrack::jobs::live_positions`) and the clock; nothing
//! derived is stored. The two writes only keep or take back the user's
//! «understood» (`Settings::dismissed_crypto_risks`).

use crate::commands::State;

use kopek_model::now_iso;
use kopek_usecases::ipc_contract::cryptotrack::risks::{
    CryptoDismissRiskInput, CryptoRestoreRiskInput, CryptoRisksView,
};

use crate::commands::AppState;
use crate::commands::{with_vault, with_vault_mut};
use crate::cryptotrack::jobs;
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;
use kopek_usecases::usecases::cryptotrack::risks;

/// The findings, worst first, without the dismissed ones, and whether each
/// check could look at all. Read only.
///
/// The health-factor and the range checks read what this device's own pass
/// saw on the chain, so on a device that has only synced they report no data
/// rather than "nothing found".
#[tauri::command]
pub async fn crypto_list_risks(state: State<'_, AppState>) -> Result<CryptoRisksView, IpcError> {
    let live = jobs::live_positions();
    let at = now_iso();
    with_vault(&state, |vault| {
        Ok(risks::crypto_list_risks(&vault.books(), &live, &at))
    })
}

/// Hide a finding at its present severity; it comes back when it gets worse.
#[tauri::command]
pub async fn crypto_dismiss_risk(
    input: CryptoDismissRiskInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        risks::crypto_dismiss_risk(vault, &input.key)
    })
}

/// Take back one «understood», or all of them with no key.
#[tauri::command]
pub async fn crypto_restore_risk(
    input: CryptoRestoreRiskInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        risks::crypto_restore_risk(vault, input.key.as_deref())
    })
}

ipc_commands!(cryptotrack_risks_commands, CRYPTOTRACK_RISKS_NAMES, commands::cryptotrack::risks: [crypto_list_risks, crypto_dismiss_risk, crypto_restore_risk]);
