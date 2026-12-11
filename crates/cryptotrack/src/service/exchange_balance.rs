//! The live balance of an exchange wallet against the module (card-fx spec, "Sync and the
//! balance"): the same adjustments a network account gets ([`super::recompute::reconcile_balances`]),
//! an opening once and later a difference of the day, as operations of the module. The scenario that
//! calls it is `usecases::cryptotrack::exchange_history`.
//!
//! Rules:
//!
//! 1. The live balance of a coin is the sum over the accounts the import reads (Funding, Unified,
//!    Earn); an account the settings skip is left out, because the module holds nothing of it either.
//! 2. A coin whose sum is negative (borrowing on Unified) or has an amount that cannot be read
//!    exactly is **left out** and named in [`LiveBalances::left_out`]: no quantity is invented,
//!    and the module's holding of it stays as the operations make it.
//! 3. The comparison is explicit ([`compared_coins`]): the live coins, every coin the module holds
//!    for the account (compared with zero when the exchange lists none) and every coin held by
//!    hand in the wallet's tree. With a coin filter, only those coins. A coin the fold does not
//!    count (a rejected token) is left out by the caller: the fold would give it 0 and every pass
//!    would find the whole live quantity missing. The reading is never given to the engine as
//!    complete, so what is not named is never zeroed.
//! 4. The coins compared are what the account then speaks for ([`next_speaks_for`]).

use std::collections::{BTreeMap, BTreeSet};

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{CryptoTx, SpeaksFor, VaultDoc};
use kopek_money::books::Books;

use super::recompute::{self, CryptoBatch};
use super::speaks_for;
use crate::engine::{Adjustment, ids, math};
use crate::sources::bybit::{self, asset_ticker, exchange_asset};

/// What the exchange holds now, per coin, and the coins that could not be taken as they are.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct LiveBalances {
    /// Upper-case ticker to the sum over the accounts.
    pub coins: BTreeMap<String, Amount>,
    /// Coins left out of the comparison: negative sum or an unreadable amount.
    pub left_out: BTreeSet<String>,
}

impl LiveBalances {
    /// Add up `(coin, amount)` rows, one per coin and account.
    pub fn sum<'row>(rows: impl IntoIterator<Item = (&'row str, &'row str)>) -> Self {
        let mut coins: BTreeMap<String, Amount> = BTreeMap::new();
        let mut left_out = BTreeSet::new();
        for (coin, amount) in rows {
            let coin = coin.trim().to_ascii_uppercase();
            if coin.is_empty() {
                continue;
            }
            let summed = Amount::parse(amount.trim()).ok().and_then(|parsed| {
                math::add(coins.get(&coin).copied().unwrap_or(Amount::ZERO), parsed)
            });
            match summed {
                Some(total) => {
                    coins.insert(coin, total);
                }
                None => {
                    left_out.insert(coin);
                }
            }
        }
        for coin in &left_out {
            coins.remove(coin);
        }
        let negative: Vec<String> = coins
            .iter()
            .filter(|(_, total)| total.is_negative())
            .map(|(coin, _)| coin.clone())
            .collect();
        for coin in negative {
            coins.remove(&coin);
            left_out.insert(coin);
        }
        Self { coins, left_out }
    }
}

/// The coins to compare with the live balance, upper case: the live ones, every coin the module
/// holds for the account (against zero when the exchange lists none) and every spot coin held by
/// hand or by an old import in the wallet's tree, so a coin the exchange no longer has is covered
/// too. Left out: the coins in `live.left_out` and, with a filter (`only`), the other coins.
pub fn compared_coins(
    doc: &VaultDoc,
    root: &str,
    live: &LiveBalances,
    only: &[String],
) -> BTreeSet<String> {
    let account_id = bybit::account_id_for(root);
    let tree = speaks_for::counted_stores(doc, root);
    let mut coins: BTreeSet<String> = live.coins.keys().cloned().collect();
    coins.extend(
        doc.crypto_events
            .iter()
            .filter(|event| event.account_id == account_id)
            .flat_map(|event| event.legs.iter())
            .filter_map(|leg| asset_ticker(&leg.asset))
            .map(str::to_ascii_uppercase),
    );
    coins.extend(
        doc.holdings
            .iter()
            .filter(|holding| tree.contains(&holding.store_id))
            .filter(|holding| !holding.asset.is_derivative() && !is_money(&holding.asset))
            .map(|holding| holding.asset.symbol.to_ascii_uppercase()),
    );
    coins.retain(|coin| !live.left_out.contains(coin) && (only.is_empty() || only.contains(coin)));
    coins
}

/// Plain money (a currency), not a coin the exchange tokenises as `Fiat`-chain `exchange_asset`.
fn is_money(asset: &kopek_model::AssetRef) -> bool {
    asset.is_fiat() && asset.contract.is_none()
}

/// The adjustments the live balances ask of the module for the exchange wallet `root`, read on
/// the day of `read_at`, for `coins` ([`compared_coins`], without those the fold does not count).
/// Reads only; the caller stores them with [`recompute::store_adjustments`]. The wallet's
/// followed account must exist.
pub fn exchange_adjustments(
    books: &Books<'_>,
    root: &str,
    read_at: &str,
    live: &LiveBalances,
    coins: &BTreeSet<String>,
) -> Result<Vec<CryptoTx>> {
    let account_id = bybit::account_id_for(root);
    let request = CryptoBatch {
        account_id: &account_id,
        read_at,
        start: None,
        history_done: true,
        balances_complete: false,
    };
    let target = recompute::batch_target(books.doc(), &request)?;
    let balances = coins
        .iter()
        .map(|coin| {
            let held = live.coins.get(coin).copied().unwrap_or(Amount::ZERO);
            (exchange_asset(coin), held)
        })
        .collect();
    Ok(recompute::reconcile_balances(books, &request, &target, balances).0)
}

/// What the account speaks for after a reconcile of `coins` at `at`: the moment of the first one
/// is kept.
pub fn next_speaks_for(
    previous: Option<&SpeaksFor>,
    at: &str,
    coins: &BTreeSet<String>,
) -> SpeaksFor {
    SpeaksFor {
        since: previous.map_or_else(|| at.to_owned(), |speaks| speaks.since.clone()),
        coins: coins.iter().cloned().collect(),
    }
}

/// How many of `events` are openings and how many are differences of a day.
pub fn count_kinds(events: &[CryptoTx]) -> (u32, u32) {
    let kind = |event: &CryptoTx| ids::adjustment(&event.id);
    let openings = events
        .iter()
        .filter(|event| kind(event) == Some(Adjustment::Opening))
        .count();
    let differences = events
        .iter()
        .filter(|event| kind(event) == Some(Adjustment::Reconciled))
        .count();
    (openings as u32, differences as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(text: &str) -> Amount {
        Amount::parse(text).unwrap()
    }

    #[test]
    fn the_coins_of_the_accounts_are_added_and_what_cannot_be_trusted_is_left_out() {
        let live = LiveBalances::sum([
            ("usdt", "10.5"),
            ("USDT", "4.5"),
            ("BTC", "2"),
            ("BTC", "-3"),
            ("ETH", "1"),
            ("ETH", "not a number"),
            ("SOL", "-1"),
            ("DOGE", "5"),
            ("DOGE", "-2"),
        ]);
        assert_eq!(
            live.coins,
            BTreeMap::from([
                ("DOGE".to_owned(), amount("3")),
                ("USDT".to_owned(), amount("15"))
            ])
        );
        assert_eq!(
            live.left_out,
            BTreeSet::from(["BTC".to_owned(), "ETH".to_owned(), "SOL".to_owned()])
        );
    }
}
