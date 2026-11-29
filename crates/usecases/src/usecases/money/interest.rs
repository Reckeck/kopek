//! Scenarios of the interest area: terms of an account, the key-rate merge and
//! the monthly posting of interest. Each decides in `money::interest`, then
//! writes (the key-rate merge, which the refresh persists once at its end,
//! writes nothing).

use chrono::NaiveDate;

use crate::Amount;
use crate::error::{Error, Result};
use crate::model::deposit::{DepositTerms, InterestCheck, KeyRatePoint};
use crate::model::ids::StoreId;
use crate::model::store::Store;
use crate::model::transaction::Transaction;
use crate::money::interest::{merge_key_rates, plan_deposit_terms, plan_due_interest};
use crate::service::Session;

/// Set or clear the terms of a savings account, deposit or ПДС.
pub fn set_deposit_terms(
    vault: &mut Session,
    store_id: &StoreId,
    terms: Option<DepositTerms>,
) -> Result<Store> {
    let terms = plan_deposit_terms(&vault.doc, store_id, terms)?;
    vault.transact(|tx| {
        let store = tx
            .doc_mut()
            .stores
            .iter_mut()
            .find(|store| store.id == store_id.as_str())
            .ok_or_else(|| Error::Missing(format!("store {store_id}")))?;
        store.deposit = terms;
        Ok(store.clone())
    })
}

/// Merge fetched key-rate points into the cache. Does not persist.
pub fn apply_key_rates(vault: &mut Session, fresh: &[KeyRatePoint]) {
    vault.doc.key_rates = merge_key_rates(&vault.doc.key_rates, fresh);
}

/// Book the latest interest payout on every account that asks for it, once
/// (`money::interest_payout`): older payouts may already be in the ledger by
/// hand, and guessing them would count them twice. Each booking waits for the
/// user to say it matches the bank (`interest_check`).
pub fn post_due_interest(vault: &mut Session, today: NaiveDate) -> Result<u32> {
    let drafts = plan_due_interest(&vault.books(), today);
    let count = drafts.len() as u32;
    for mut draft in drafts {
        crate::usecases::money::transactions::prepare_transaction(vault, &mut draft)?;
        if let Transaction::Topup(topup) = &draft
            && let Some(terms) = vault
                .doc
                .stores
                .iter_mut()
                .find(|store| store.id == topup.store_id)
                .and_then(|store| store.deposit.as_mut())
        {
            terms.interest_check = Some(InterestCheck {
                tx_id: topup.meta.id.clone(),
                booked: topup.amount,
                confirmed: false,
            });
        }
        vault.doc.transactions.push(draft);
    }
    if count > 0 {
        crate::usecases::money::portfolio::recompute_holdings(vault);
        vault.transact(|tx| {
            tx.touch();
            Ok(())
        })?;
    }
    Ok(count)
}

/// Q110: answer the question about the interest the app booked on `store_id`:
/// the operation gets `amount` (the bank's real sum, or the booked one when it
/// matched) and the check is `confirmed`. Undo calls it with the earlier sum
/// and `confirmed: false`. The date and the category stay.
pub fn check_interest(
    vault: &mut Session,
    store_id: &StoreId,
    amount: Amount,
    confirmed: bool,
) -> Result<Store> {
    if !amount.is_positive() {
        return Err(Error::InvalidInput("the amount must be above zero".into()));
    }
    let check = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == store_id.as_str())
        .ok_or_else(|| Error::Missing(format!("store {store_id}")))?
        .deposit
        .as_ref()
        .and_then(|terms| terms.interest_check.clone())
        .ok_or_else(|| Error::InvalidInput("no interest waits for a check".into()))?;
    let mut tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == check.tx_id)
        .cloned()
        .ok_or_else(|| Error::Missing("transaction".into()))?;
    let Transaction::Topup(topup) = &mut tx else {
        return Err(Error::InvalidInput("the interest is not a top-up".into()));
    };
    if topup.amount != amount {
        topup.amount = amount;
        crate::usecases::money::transactions::update_transaction(vault, &check.tx_id, tx)?;
    }
    vault.transact(|tx| {
        let store = tx
            .doc_mut()
            .stores
            .iter_mut()
            .find(|store| store.id == store_id.as_str())
            .ok_or_else(|| Error::Missing(format!("store {store_id}")))?;
        if let Some(found) = store
            .deposit
            .as_mut()
            .and_then(|terms| terms.interest_check.as_mut())
        {
            found.confirmed = confirmed;
        }
        Ok(store.clone())
    })
}
