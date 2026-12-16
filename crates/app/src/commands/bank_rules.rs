//! The user's own apps and rules for notifications (spec push-rules).

use kopek_model::{BankRuleDraft, BankRulePreview};
use kopek_usecases::ipc_contract::{
    AddBankAppInput, BankApp, DeleteBankRuleInput, PreviewBankRuleInput, RemoveBankAppInput,
    SaveBankRuleInput, SuggestBankRuleInput,
};
use kopek_usecases::usecases::bank_push::capture_of;
use kopek_usecases::usecases::bank_rules;
use tauri::{AppHandle, State};

use super::bank_push::{on_phone, phone, tell_phone_again};
use super::{with_vault, with_vault_mut};
use crate::commands::AppState;
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The apps of the phone, for the user to pick from. Off Android there are none.
#[tauri::command]
pub async fn list_bank_apps(app: AppHandle) -> Result<Vec<BankApp>, IpcError> {
    on_phone(phone::apps(&app))
}

/// Adds an app and starts reading it; gives its id.
#[tauri::command]
pub async fn add_bank_app(
    input: AddBankAppInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<String, IpcError> {
    let id = with_vault_mut::<_, IpcError>(&state, |vault| {
        bank_rules::add_app(vault, &input.package, &input.name)
    })?;
    tell_phone_again(&app, &state)?;
    Ok(id)
}

#[tauri::command]
pub async fn remove_bank_app(
    input: RemoveBankAppInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut::<_, IpcError>(&state, |vault| bank_rules::remove_app(vault, &input.bank))?;
    tell_phone_again(&app, &state)
}

#[tauri::command]
pub async fn suggest_bank_rule(
    input: SuggestBankRuleInput,
    state: State<'_, AppState>,
) -> Result<BankRuleDraft, IpcError> {
    with_vault(&state, |vault| {
        bank_rules::suggest(&vault.doc, &input.bank, &capture_of(&input.text))
    })
}

#[tauri::command]
pub async fn preview_bank_rule(
    input: PreviewBankRuleInput,
    state: State<'_, AppState>,
) -> Result<BankRulePreview, IpcError> {
    with_vault(&state, |vault| {
        bank_rules::preview(
            &vault.doc,
            &input.bank,
            &input.draft,
            &capture_of(&input.text),
        )
    })
}

#[tauri::command]
pub async fn save_bank_rule(
    input: SaveBankRuleInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        bank_rules::save_rule(vault, &input.bank, input.rule)
    })
}

#[tauri::command]
pub async fn delete_bank_rule(
    input: DeleteBankRuleInput,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        bank_rules::delete_rule(vault, &input.bank, &input.rule_id)
    })
}

ipc_commands!(bank_rules_commands, BANK_RULES_NAMES, commands::bank_rules: [list_bank_apps, add_bank_app, remove_bank_app, suggest_bank_rule, preview_bank_rule, save_bank_rule, delete_bank_rule]);
