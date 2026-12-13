//! The DeFi positions an address holds inside a protocol.
//!
//! Owner: spec D0 (stage 3), with `service/cryptotrack/positions.rs`. The
//! stored shape and its sync rule exist from E0, so DeFi needs no further
//! change of the vault schema.
//!
//! The command puts three things together: the stored positions and their
//! operations (the vault), what this device's last pass read
//! (`cryptotrack::jobs::live_positions`) and the clock. Everything money is
//! folded here and now — nothing derived is stored.

use crate::commands::State;

use kopek_model::now_iso;
use kopek_usecases::ipc_contract::cryptotrack::positions::{PositionValuePoint, PositionView};

use crate::commands::AppState;
use crate::commands::with_vault;
use crate::cryptotrack::jobs;
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;
use kopek_usecases::usecases::cryptotrack::{position_history, positions};

/// The positions of the followed accounts, open ones first. Read only.
///
/// A figure the stored document cannot answer for — a pool's uncollected
/// fees, the adapter's `approximate` — is absent on a device that has only
/// synced, never a zero.
#[tauri::command]
pub async fn crypto_list_positions(
    state: State<'_, AppState>,
) -> Result<Vec<PositionView>, IpcError> {
    let live = jobs::live_positions();
    let at = now_iso();
    with_vault(&state, |vault| {
        Ok(positions::crypto_list_positions(&vault.books(), &live, &at))
    })
}

/// The value of one position (`position_id` is its record key) or, without
/// one, of all of them over time, oldest first. Read only; see
/// `usecases::cryptotrack::position_history` for what the points mean.
#[tauri::command]
pub async fn crypto_positions_value_history(
    state: State<'_, AppState>,
    position_id: Option<String>,
) -> Result<Vec<PositionValuePoint>, IpcError> {
    let live = jobs::live_positions();
    let at = now_iso();
    with_vault(&state, |vault| {
        let books = vault.books();
        let views = positions::crypto_list_positions(&books, &live, &at);
        Ok(position_history::crypto_positions_value_history(
            &books,
            &views,
            &at,
            position_id.as_deref(),
        ))
    })
}

ipc_commands!(cryptotrack_positions_commands, CRYPTOTRACK_POSITIONS_NAMES, commands::cryptotrack::positions: [crypto_list_positions, crypto_positions_value_history]);
