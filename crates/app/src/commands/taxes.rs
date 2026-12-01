//! Taxes and reporting (redesign v3.5, ADR 07): «Налоги и отчётность».

use tauri::State;

use mwt_model::Store;
use mwt_usecases::ipc_contract::{TaxBoardView, TaxSettingsView, UpdateTaxSettingsInput};
use mwt_usecases::usecases::taxes::{board, business, settings};

use crate::commands::AppState;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The user's calendar day: the default tax year and the «checked on» date.
fn today() -> chrono::NaiveDate {
    chrono::Local::now().date_naive()
}

/// The tax object and one year's values (`example` until the user confirms them); the year defaults to this one.
#[tauri::command]
pub async fn get_tax_settings(
    year: Option<i32>,
    state: State<'_, AppState>,
) -> Result<TaxSettingsView, IpcError> {
    with_vault(&state, |vault| {
        Ok(settings::get_tax_settings(vault, year, today()))
    })
}

/// Changes only the given parts; a year saved with `confirm` stops being an example.
#[tauri::command]
pub async fn update_tax_settings(
    input: UpdateTaxSettingsInput,
    state: State<'_, AppState>,
) -> Result<TaxSettingsView, IpcError> {
    with_vault_mut(&state, |vault| {
        settings::update_tax_settings(vault, input, today())
    })
}

/// v35-q1: mark or unmark a business account; its money leaves «Можно потратить» until withdrawn to a personal one.
#[tauri::command]
pub async fn set_store_business(
    id: String,
    business: bool,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        business::set_store_business(vault, &id, business)
    })
}

/// «Налоги»: the year's estimate for the regime (default: this year); an estimate, never a filing.
#[tauri::command]
pub async fn get_tax_board(
    year: Option<i32>,
    state: State<'_, AppState>,
) -> Result<TaxBoardView, IpcError> {
    with_vault(&state, |vault| {
        Ok(board::get_tax_board(vault, year, today()))
    })
}

ipc_commands!(taxes_commands, TAXES_NAMES, commands::taxes: [get_tax_settings, update_tax_settings, set_store_business, get_tax_board]);
