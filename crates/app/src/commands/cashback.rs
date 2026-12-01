//! Cashback (receipt-tax-cashback, module 2): the card rule, the proposal, the accrual linked to its purchase.
//! Thin wrappers; the rules live in `kopek-money` and `kopek-usecases`.

use tauri::AppHandle;

use kopek_app_macros::ipc;
use kopek_model::{CashbackProposal, Store, Transaction};
use kopek_usecases::ipc_contract::{
    AddPurchaseWithCashbackInput, BookCashbackInput, CashbackBooked, ProposeCashbackInput,
    PurchaseCashbackView, PurchaseWithCashback, SetCashbackRuleInput,
};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::money::transactions::CreationRules;
use kopek_usecases::usecases::money::{cashback_booking, cashback_rule, rates};

use crate::commands::enrichment::enrich_in_background;
use crate::ipc::commands::ipc_commands;

/// Set or remove the cashback rule of a card or account.
#[ipc(write)]
pub fn set_cashback_rule(
    vault: &mut Session,
    input: SetCashbackRuleInput,
) -> kopek_base::Result<Store> {
    cashback_rule::set_cashback_rule(vault, input)
}

/// What the rule of the paying account proposes for a purchase; `None` without a rule or under its limits.
#[ipc(read)]
pub fn propose_cashback(
    vault: &Session,
    input: ProposeCashbackInput,
) -> kopek_base::Result<Option<CashbackProposal>> {
    Ok(cashback_rule::propose(vault, &input))
}

/// Spent, cashback and net of each purchase asked for, with its accruals: one call per visible page.
#[ipc(read)]
pub fn get_purchase_cashback(
    vault: &Session,
    tx_ids: Vec<String>,
) -> kopek_base::Result<Vec<PurchaseCashbackView>> {
    Ok(cashback_rule::purchase_cashback(vault, &tx_ids))
}

/// The cashback of a purchase that is already saved: the income now, or an expected item.
#[ipc(write)]
pub fn book_cashback(
    vault: &mut Session,
    input: BookCashbackInput,
) -> kopek_base::Result<CashbackBooked> {
    cashback_booking::book_cashback(vault, &input.purchase_id, &input.booking)
}

/// A purchase and its cashback line in one save: both are written, or none.
#[ipc(write)]
pub fn add_purchase_with_cashback(
    vault: &mut Session,
    app: &AppHandle,
    input: AddPurchaseWithCashbackInput,
) -> kopek_base::Result<PurchaseWithCashback> {
    let mut transaction = input.transaction;
    rates::resolve_input_price(vault, &mut transaction)?;
    let rules = CreationRules {
        no_period_rule: transaction.common().no_period_rule,
        ..CreationRules::default()
    };
    let saved = cashback_booking::add_purchase_with_cashback(
        vault,
        transaction.to_transaction(),
        transaction.property_id().as_deref(),
        &rules,
        input.cashback.as_ref(),
    )?;
    enrich_in_background(app, saved.purchase.meta().id.clone());
    Ok(saved)
}

/// The undo of a booking: the accrual goes, and the purchase too when the same save made it.
#[ipc(write)]
pub fn undo_cashback_booking(
    vault: &mut Session,
    booked: CashbackBooked,
) -> kopek_base::Result<()> {
    cashback_booking::undo_cashback_booking(vault, &booked)
}

/// «Отвязать»: an arrived accrual stays as an ordinary cashback income.
#[ipc(write)]
pub fn unlink_cashback(vault: &mut Session, tx_id: String) -> kopek_base::Result<Transaction> {
    cashback_booking::unlink_cashback(vault, &tx_id)
}

ipc_commands!(cashback_commands, CASHBACK_NAMES, commands::cashback: [set_cashback_rule, propose_cashback, get_purchase_cashback, book_cashback, add_purchase_with_cashback, undo_cashback_booking, unlink_cashback]);
