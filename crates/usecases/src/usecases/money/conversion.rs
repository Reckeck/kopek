//! Paying in another currency (card-fx): the conversion report of a period and the account setting that opens Quick
//! add in another currency. The sums are `kopek-reports::conversion`; the cost of one payment is
//! `kopek-money::payment_cost`.

use std::collections::HashSet;

use chrono::NaiveDate;

use crate::error::{Error, Result};
use crate::ipc_contract::{ConversionReportInput, SetForeignSpendInput};
use crate::service::Session;
use kopek_model::Store;
use kopek_money::foreign_spend::check_foreign_spend;
use kopek_money::payment_cost::{PaymentCost, payment_cost};
use kopek_money::tree::subtree_ids;
use kopek_reports::conversion::{ConversionReport, conversion_report};

fn parse_day(raw: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d")
        .map_err(|_| Error::InvalidInput(format!("a date must look like YYYY-MM-DD: {raw}")))
}

/// What the payments in other currencies of `from..=to` cost, for all accounts or one with its sub-accounts.
pub fn get_conversion_report(
    vault: &Session,
    input: &ConversionReportInput,
) -> Result<ConversionReport> {
    let (from, to) = (parse_day(&input.from)?, parse_day(&input.to)?);
    if from > to {
        return Err(Error::InvalidInput(
            "the period ends before it starts".into(),
        ));
    }
    let scope = match input.store_id.as_deref() {
        Some(id) => {
            if !vault.doc.stores.iter().any(|store| store.id == id) {
                return Err(Error::Missing(format!("store {id}")));
            }
            let mut scope: HashSet<String> = subtree_ids(&vault.doc, id).into_iter().collect();
            scope.insert(id.to_string());
            Some(scope)
        }
        None => None,
    };
    Ok(conversion_report(&vault.books(), from, to, scope.as_ref()))
}

/// The cost of one payment for its card (card-fx D6); `None` for an operation without a receipt.
pub fn get_payment_cost(vault: &Session, tx_id: &str) -> Result<Option<PaymentCost>> {
    let books = vault.books();
    let tx = books
        .spending_transactions()
        .find(|tx| tx.meta().id == tx_id)
        .ok_or_else(|| Error::Missing(format!("transaction {tx_id}")))?;
    Ok(payment_cost(&books, tx))
}

/// Set or remove the «payment in another currency» setting of an account. It is validated before anything is written.
pub fn set_foreign_spend(vault: &mut Session, input: SetForeignSpendInput) -> Result<Store> {
    let store = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == input.store_id)
        .ok_or_else(|| Error::Missing(format!("store {}", input.store_id)))?;
    if let Some(setting) = &input.setting {
        check_foreign_spend(store, setting)?;
    }
    let setting = input.setting.map(|mut setting| {
        setting.currency = setting.currency.map(|code| code.trim().to_lowercase());
        setting
    });
    vault.transact(|tx| {
        tx.collection::<Store>().update(&input.store_id, |store| {
            store.foreign_spend = setting;
            store.clone()
        })
    })
}
