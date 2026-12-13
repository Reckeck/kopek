//! Planned and in-transit money (redesign v3.4, ADR 06): the list «Запланировано и в пути» and its writes.

use crate::commands::State;

use kopek_model::{ExpectedItem, ExpectedState};
use kopek_usecases::ipc_contract::{
    CloseDepositInput, DepositClosePreview, DepositReturnPreview, ExpectedInput, ExpectedView,
    InTransitSummary, MatchExpectedInput, PlanDistributionPartInput, ReturnToDepositInput,
    SettleExpectedInput, SettledExpected, UpdateExpectedInput,
};
use kopek_usecases::usecases::planning::{
    deposit_close, deposit_return, distribution_plan, expected,
};

use crate::commands::AppState;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The user's calendar day: «Просрочено» is read against it.
fn today() -> chrono::NaiveDate {
    chrono::Local::now().date_naive()
}

/// Open items by their last day, then the settled and cancelled ones; `overdue` and `own_money` are derived.
#[tauri::command]
pub async fn list_expected(state: State<'_, AppState>) -> Result<Vec<ExpectedView>, IpcError> {
    with_vault(&state, |vault| Ok(expected::list_expected(vault, today())))
}

#[tauri::command]
pub async fn create_expected(
    input: ExpectedInput,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| expected::create_expected(vault, input))
}

#[tauri::command]
pub async fn update_expected(
    input: UpdateExpectedInput,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        expected::update_expected(vault, &input.id, input.item)
    })
}

/// Planned ↔ in transit, cancel, reopen; arrival is `settle_expected` (a later row).
#[tauri::command]
pub async fn set_expected_state(
    id: String,
    expected_state: ExpectedState,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        expected::set_expected_state(vault, &id, expected_state)
    })
}

/// «Пришло»: books the operation (or links `tx_id` within ±2 %) and marks the item arrived.
#[tauri::command]
pub async fn settle_expected(
    input: SettleExpectedInput,
    state: State<'_, AppState>,
) -> Result<SettledExpected, IpcError> {
    with_vault_mut(&state, |vault| expected::settle_expected(vault, input))
}

/// The undo of «Пришло»: a booked operation goes, the item is open again.
#[tauri::command]
pub async fn unsettle_expected(
    settled: SettledExpected,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| expected::unsettle_expected(vault, &settled))
}

/// The open items an arriving operation may be (same store and asset, ±2 %, the window ± 3 days).
#[tauri::command]
pub async fn match_expected(
    input: MatchExpectedInput,
    state: State<'_, AppState>,
) -> Result<Vec<ExpectedItem>, IpcError> {
    with_vault(&state, |vault| expected::match_expected(vault, &input))
}

/// Own and outside money on the way, each account's incoming and outgoing, the reserve (T106).
#[tauri::command]
pub async fn get_in_transit_summary(
    state: State<'_, AppState>,
) -> Result<InTransitSummary, IpcError> {
    with_vault(&state, |vault| {
        Ok(expected::in_transit_summary(
            vault,
            today(),
            chrono::Utc::now().timestamp(),
        ))
    })
}

/// What closing a deposit gives today: the sum back, the interest an early closing loses, the maturity.
#[tauri::command]
pub async fn preview_deposit_close(
    store_id: String,
    state: State<'_, AppState>,
) -> Result<DepositClosePreview, IpcError> {
    with_vault(&state, |vault| {
        deposit_close::preview_deposit_close(vault, &store_id, today())
    })
}

/// «Закрыть вклад»: the balance goes «в пути» to an own account; no transfer is booked.
#[tauri::command]
pub async fn close_deposit(
    input: CloseDepositInput,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        deposit_close::close_deposit(vault, input, today())
    })
}

/// v34-q6 «Вернуть на вклад»: what the waiting earned on the deposit, offered only.
#[tauri::command]
pub async fn preview_return_to_deposit(
    expected_id: String,
    state: State<'_, AppState>,
) -> Result<DepositReturnPreview, IpcError> {
    with_vault(&state, |vault| {
        deposit_return::preview_return_to_deposit(vault, &expected_id, today())
    })
}

/// v34-q6 «Вернуть на вклад»: the closing is cancelled; the accepted interest is booked on the deposit.
#[tauri::command]
pub async fn return_to_deposit(
    input: ReturnToDepositInput,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        deposit_return::return_to_deposit(vault, input, today())
    })
}

/// BQ8 «Переведу позже»: a distribution part's transfer becomes a planned item that reserves its money.
#[tauri::command]
pub async fn plan_distribution_part(
    input: PlanDistributionPartInput,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        distribution_plan::plan_distribution_part(vault, input)
    })
}

/// BQ8 «Перевёл»: the planned part's transfer is booked, the part done.
#[tauri::command]
pub async fn complete_distribution_part(
    id: String,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        distribution_plan::complete_distribution_part(vault, &id)
    })
}

/// BQ8 «Не буду»: the planned part leaves the distribution, its money stays on the card.
#[tauri::command]
pub async fn drop_distribution_part(
    id: String,
    state: State<'_, AppState>,
) -> Result<ExpectedItem, IpcError> {
    with_vault_mut(&state, |vault| {
        distribution_plan::drop_distribution_part(vault, &id)
    })
}

ipc_commands!(expected_commands, EXPECTED_NAMES, commands::expected: [plan_distribution_part, complete_distribution_part, drop_distribution_part, preview_deposit_close, close_deposit, preview_return_to_deposit, return_to_deposit, get_in_transit_summary, list_expected, create_expected, update_expected, set_expected_state, settle_expected, unsettle_expected, match_expected]);
