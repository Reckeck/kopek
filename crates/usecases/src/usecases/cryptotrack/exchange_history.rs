//! Scenarios of an exchange account's card and Funding history (card-fx spec, "Sync and the
//! balance"): storing one read as operations of the module, and bringing the module's balance to
//! the live one. The rules are in `cryptotrack::service::exchange_history` and
//! `cryptotrack::service::exchange_balance`; the HTTP stays behind the exchange client.
//!
//! Each scenario edits the document through the rules, folds the holdings again so the capital
//! follows, and ends in one `transact` that writes only if something changed.

use crate::cryptotrack::exchange_sync::{
    account_skipped, decided_import_ids, import_settings, root_of,
};
use crate::cryptotrack::service::exchange_balance::{self as balance, LiveBalances};
use crate::cryptotrack::service::exchange_history::{self as history, HistoryRules};
use crate::cryptotrack::service::legacy_bybit::{bybit_account, bybit_event_ids, register_coin};
use crate::cryptotrack::service::recompute;
use crate::cryptotrack::service::tokens::counts_asset;
use crate::cryptotrack::sources::bybit;
use crate::error::Result;
use crate::exchange::CoinBalance;
use crate::model::vault::ACCOUNT_FUND;
use crate::service::Session;
use crate::usecases::cryptotrack::legacy_bybit::exchange_is_engine_driven;
use crate::usecases::cryptotrack::recompute::refold_holdings;

pub use crate::cryptotrack::service::exchange_history::{ExchangeHistoryRead, HistoryStored};

/// What bringing the module to the live balance did.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct ModuleReconciled {
    /// Openings written or replaced.
    pub openings: u32,
    /// Differences of the day written or replaced.
    pub differences: u32,
    /// Coins left out of the comparison (negative sum, unreadable amount).
    pub left_out: Vec<String>,
    /// The document changed (an opening or a difference was written or replaced).
    pub changed: bool,
}

/// Store one read of the card and Funding history of the exchange wallet `store_id` belongs to,
/// by the import settings. One `transact`; a pass that changes nothing writes nothing.
///
/// `now` caps the end of the window read: nothing after it can be judged missing.
pub fn store_exchange_history(
    vault: &mut Session,
    store_id: &str,
    mut read: history::ExchangeHistoryRead,
    now: i64,
) -> Result<HistoryStored> {
    read.to_secs = read.to_secs.min(now);
    let (root, settings, refused, fund_skipped) = {
        let books = vault.books();
        let root = root_of(&books, store_id);
        let settings = import_settings(&books, &root)?;
        let held = bybit_event_ids(books.doc());
        let refused = decided_import_ids(books.doc())
            .into_iter()
            .filter(|id| !held.contains(id))
            .collect();
        let fund_skipped = account_skipped(&books, &settings, Some(ACCOUNT_FUND));
        (root, settings, refused, fund_skipped)
    };
    let rules = HistoryRules {
        refused: &refused,
        settings: &settings,
        fund_skipped,
    };
    let stored = history::store_history(&mut vault.doc, &root, &rules, &read)?;
    commit(vault, stored.changed())?;
    Ok(stored)
}

/// Bring the module's balance of the exchange wallet to the live one, per coin, as adjustments of
/// the module. `balances` is what each exchange account holds now, by account name.
///
/// Nothing is done unless the balance was read in full (`complete`) and the history to its end
/// (`history_complete`), the wallet is driven by the module, and the settings allow it
/// (`auto_reconcile`). With a coin filter only those coins are compared; an account the settings
/// skip is left out of the live sum.
pub fn reconcile_exchange_module(
    vault: &mut Session,
    store_id: &str,
    balances: &[(String, Vec<CoinBalance>)],
    complete: bool,
    history_complete: bool,
    now: i64,
) -> Result<ModuleReconciled> {
    let (root, only, live) = {
        let books = vault.books();
        let root = root_of(&books, store_id);
        let settings = import_settings(&books, &root)?;
        if !complete
            || !history_complete
            || !settings.auto_reconcile
            || !exchange_is_engine_driven(books.doc(), &root)
        {
            return Ok(ModuleReconciled::default());
        }
        let rows = balances
            .iter()
            .filter(|(account, _)| !account_skipped(&books, &settings, Some(account)))
            .flat_map(|(_, coins)| coins.iter())
            .map(|row| (row.coin.as_str(), row.amount.as_str()));
        (
            root.clone(),
            settings.coins.clone(),
            LiveBalances::sum(rows),
        )
    };
    let at = crate::calendar::iso(now);
    let account_id = bybit::account_id_for(&root);
    let mut changed = false;
    if !vault
        .doc
        .crypto_accounts
        .iter()
        .any(|account| account.id == account_id)
    {
        bybit_account(&mut vault.doc, &root, &at)?;
        changed = true;
    }
    let tokens_before = vault.doc.crypto_tokens.clone();
    let mut coins = balance::compared_coins(&vault.doc, &root, &live, &only);
    for coin in &coins {
        register_coin(&mut vault.doc, coin);
    }
    coins.retain(|coin| counts_asset(&vault.doc, &bybit::exchange_asset(coin)));
    let events = balance::exchange_adjustments(&vault.books(), &root, &at, &live, &coins)?;
    let (openings, differences) = balance::count_kinds(&events);
    changed |= vault.doc.crypto_tokens != tokens_before;
    changed |= recompute::store_adjustments(&mut vault.doc, events);
    changed |= mark_speaks_for(&mut vault.doc, &account_id, &at, &coins);
    commit(vault, changed)?;
    Ok(ModuleReconciled {
        openings,
        differences,
        left_out: live.left_out.into_iter().collect(),
        changed,
    })
}

/// Note the coins the account now speaks for; reports whether that changed.
fn mark_speaks_for(
    doc: &mut crate::model::vault::VaultDoc,
    account_id: &str,
    at: &str,
    coins: &std::collections::BTreeSet<String>,
) -> bool {
    let Some(account) = doc
        .crypto_accounts
        .iter_mut()
        .find(|account| account.id == account_id)
    else {
        return false;
    };
    let next = balance::next_speaks_for(account.speaks_for.as_ref(), at, coins);
    let changed = account.speaks_for.as_ref() != Some(&next);
    account.speaks_for = Some(next);
    changed
}

/// Fold the holdings again and write once, if anything changed.
fn commit(vault: &mut Session, changed: bool) -> Result<()> {
    let moved = changed && refold_holdings(vault);
    vault.transact(|tx| {
        tx.touch_if(changed || moved);
        Ok(())
    })
}

#[path = "exchange_pass.rs"]
mod pass;
pub use pass::{HistoryOutcome, PassEnd, finish_import_run, history_plan, store_history_pass};

#[cfg(test)]
#[path = "exchange_pass_tests.rs"]
mod pass_tests;
#[cfg(test)]
#[path = "exchange_history_tests.rs"]
mod tests;
