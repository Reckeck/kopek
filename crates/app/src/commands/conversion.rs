//! Paying in another currency (card-fx): the conversion report and the account setting. Thin wrappers; the rules
//! live in `kopek-money` and `kopek-usecases`.

use kopek_app_macros::ipc;
use kopek_model::Store;
use kopek_money::payment_cost::PaymentCost;
use kopek_reports::conversion::ConversionReport;
use kopek_usecases::ipc_contract::{ConversionReportInput, SetForeignSpendInput};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::money::conversion;

use crate::ipc::commands::ipc_commands;

/// «Конвертация»: what the payments in other currencies of `from..=to` cost, for all accounts or one.
#[ipc(read)]
pub fn get_conversion_report(
    vault: &Session,
    input: ConversionReportInput,
) -> kopek_base::Result<ConversionReport> {
    conversion::get_conversion_report(vault, &input)
}

/// What one payment cost in the end (price, loss, cashback, net); `None` without a receipt.
#[ipc(read)]
pub fn get_payment_cost(vault: &Session, tx_id: String) -> kopek_base::Result<Option<PaymentCost>> {
    conversion::get_payment_cost(vault, &tx_id)
}

/// Set or remove the «payment in another currency» setting of an account.
#[ipc(write)]
pub fn set_foreign_spend(
    vault: &mut Session,
    input: SetForeignSpendInput,
) -> kopek_base::Result<Store> {
    conversion::set_foreign_spend(vault, input)
}

ipc_commands!(conversion_commands, CONVERSION_NAMES, commands::conversion: [get_conversion_report, get_payment_cost, set_foreign_spend]);
