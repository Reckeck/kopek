//! Card purchases of the crypto module (card-fx D18, D20): attach a purchase to an outgoing move, and the rows a
//! budget or report figure counts. Thin wrappers over `usecases::cryptotrack::purchases`; the rules live in
//! `kopek-money`. Nothing here creates or edits an operation: the purchase lives on the operation's correction.

use kopek_app_macros::ipc;
use kopek_usecases::ipc_contract::cryptotrack::purchases::{
    CardPurchaseRow, CryptoSetPurchaseInput, ListCardPurchasesInput,
};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::cryptotrack::purchases;
use tauri::AppHandle;

use crate::commands::app_settings::current_zone;
use crate::ipc::commands::ipc_commands;

/// Attach a purchase (price, currency, shop) to an outgoing move of the module, or take it off with `null`.
#[ipc(write)]
pub fn set_crypto_purchase(
    vault: &mut Session,
    input: CryptoSetPurchaseInput,
) -> kopek_base::Result<()> {
    purchases::crypto_set_purchase(vault, &input)
}

/// The card purchases a budget category or a report row counts, newest first.
#[ipc(read)]
pub fn list_card_purchases(
    vault: &Session,
    app: &AppHandle,
    input: ListCardPurchasesInput,
) -> kopek_base::Result<Vec<CardPurchaseRow>> {
    purchases::list_card_purchases(&vault.books(), &input, &current_zone(app))
}

ipc_commands!(cryptotrack_purchases_commands, CRYPTOTRACK_PURCHASES_NAMES, commands::cryptotrack::purchases: [set_crypto_purchase, list_card_purchases]);
