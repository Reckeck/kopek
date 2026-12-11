//! One read of a Bybit account's card and Funding history, stored as operations of the module
//! (card-fx spec, "Sync and the balance"). The assemblies ([`bybit_card`], [`bybit_funding`]) are
//! pure; this is where their answer meets the document. The scenario that calls it is
//! `usecases::cryptotrack::exchange_history`.
//!
//! Rules:
//!
//! 1. An operation that came back equal changes nothing. A new one is added, its coins registered
//!    as [`register_coin`] does and the account's start moved back when it is earlier.
//! 2. A purchase or refund the assembly could not put together (its rows lie out of the read) and
//!    that is stored with legs keeps its legs and time and takes the new facts (state, points).
//!    One that is not stored is not stored; it is only counted.
//! 3. Purchases a reversal cancelled are removed.
//! 4. The window the pass read in full ([`ExchangeHistoryRead::from_secs`] plus
//!    [`WINDOW_EDGE_SECS`], up to [`ExchangeHistoryRead::to_secs`]) is the truth for `fund:` and
//!    `card-move:` operations: one stored inside it that did not come back is removed. Fills,
//!    transfers, yields, `card:` and `card-refund:` operations are never removed this way.
//! 5. The import settings apply: start date, coins and skipped accounts. No kind switch fits these
//!    records (`trades` is fills, `transfers` moves between own accounts, `earn` payouts), so they
//!    are always on. An operation counts for the coin filter when any of its legs is a wanted coin
//!    and is then stored whole: half a purchase would leave the balance of the other coin wrong.
//!    Funding skipped means nothing here is read, stored or removed.
//! 6. Ids the user refused stay refused.
//!
//! A [`kopek_model::CryptoOverride`] belongs to an operation by its id and is never touched here.
//! One whose operation is removed stays, as everywhere else in the module (the engine lays only
//! the overrides that find their operation); if the operation returns, the correction applies again.

use std::collections::{BTreeSet, HashMap, HashSet};

use kopek_base::error::Result;
use kopek_base::time::unix_secs;
use kopek_model::{
    CardPoint, CardRecord, CryptoTx, CryptoTxKind, FundingRow, ImportSettings, InterTransfer,
    VaultDoc,
};

use super::legacy_bybit::{bybit_account, register_coin};
use crate::sources::bybit::{self, asset_ticker, exec_id_of};
use crate::sources::bybit_card::{self, CardInput};
use crate::sources::bybit_funding;

/// A stored operation this close to the start of the read is not judged: the rows around the edge
/// may have been cut off.
pub const WINDOW_EDGE_SECS: i64 = 60;

const FUND: &str = "fund:";
const CARD_MOVE: &str = "card-move:";
const CARD: &str = "card:";
const CARD_REFUND: &str = "card-refund:";

/// Everything one pass read, and the window it read in full.
#[derive(Debug, Clone, Default)]
pub struct ExchangeHistoryRead {
    pub authorised: Vec<CardRecord>,
    pub cleared: Vec<CardRecord>,
    pub points: Vec<CardPoint>,
    pub funding: Vec<FundingRow>,
    pub own_transfers: Vec<InterTransfer>,
    /// Start of the window read to its end, seconds.
    pub from_secs: i64,
    /// End of the window, seconds.
    pub to_secs: i64,
}

/// What a pass did, in numbers. The first five count operations added.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct HistoryStored {
    pub purchases: u32,
    pub refunds: u32,
    pub conversions: u32,
    pub airdrops: u32,
    pub moves: u32,
    /// Stored operations replaced by a different answer.
    pub updated: u32,
    pub removed: u32,
    /// Purchases and refunds with no rows found and none stored: only counted.
    pub not_matched: u32,
    /// Operations the settings or a refused id left out.
    pub left_out: u32,
}

impl HistoryStored {
    /// Whether the document changed.
    pub fn changed(&self) -> bool {
        self.added() + self.updated + self.removed > 0
    }

    pub fn added(&self) -> u32 {
        self.purchases + self.refunds + self.conversions + self.airdrops + self.moves
    }

    fn count_added(&mut self, event: &CryptoTx) {
        let exec_id = exec_id_of(event).unwrap_or_default();
        let slot = if exec_id.starts_with(CARD_REFUND) {
            &mut self.refunds
        } else if exec_id.starts_with(CARD) {
            &mut self.purchases
        } else if exec_id.starts_with(FUND) && event.kind == CryptoTxKind::Swap {
            &mut self.conversions
        } else if exec_id.starts_with(FUND) && event.kind == CryptoTxKind::Claim {
            &mut self.airdrops
        } else {
            &mut self.moves
        };
        *slot += 1;
    }
}

/// What the document and the settings say about the pass.
#[derive(Debug, Clone, Copy)]
pub struct HistoryRules<'rules> {
    /// Ids settled the user's way (refused, booked in the ledger), not those of operations held.
    pub refused: &'rules HashSet<String>,
    pub settings: &'rules ImportSettings,
    /// The settings send the Funding account nowhere.
    pub fund_skipped: bool,
}

impl HistoryRules<'_> {
    fn wants(&self, event: &CryptoTx) -> bool {
        let Some(exec_id) = exec_id_of(event) else {
            return false;
        };
        if self.refused.contains(exec_id) {
            return false;
        }
        if let (Some(since), Some(at)) = (
            self.settings.since.as_deref().and_then(unix_secs),
            unix_secs(&event.time),
        ) && at < since
        {
            return false;
        }
        self.settings.coins.is_empty()
            || event
                .legs
                .iter()
                .filter_map(|leg| asset_ticker(&leg.asset))
                .any(|ticker| self.settings.coins.contains(&ticker.to_ascii_uppercase()))
    }
}

/// Store one read into `doc` for the exchange wallet `root`. Does not save.
pub fn store_history(
    doc: &mut VaultDoc,
    root: &str,
    rules: &HistoryRules<'_>,
    read: &ExchangeHistoryRead,
) -> Result<HistoryStored> {
    let mut out = HistoryStored::default();
    if rules.fund_skipped {
        return Ok(out);
    }
    let account_id = bybit::account_id_for(root);
    let card = bybit_card::assemble(&CardInput {
        account_id: &account_id,
        authorised: &read.authorised,
        cleared: &read.cleared,
        points: &read.points,
        funding: &read.funding,
    });
    let funding = bybit_funding::assemble(&account_id, &read.funding, &read.own_transfers);
    let came_back: HashSet<&str> = card
        .operations
        .iter()
        .chain(&funding.operations)
        .map(|event| event.id.as_str())
        .collect();

    let mut writes: Vec<CryptoTx> = Vec::new();
    for event in card.operations.iter().chain(&funding.operations) {
        if rules.wants(event) {
            writes.push(event.clone());
        } else {
            out.left_out += 1;
        }
    }
    for event in &card.unmatched {
        match doc
            .crypto_events
            .iter()
            .find(|have| have.id == event.id && !have.legs.is_empty())
        {
            Some(have) => {
                let mut kept = have.clone();
                kept.purchase = event.purchase.clone();
                writes.push(kept);
            }
            None => out.not_matched += 1,
        }
    }

    let from = read.from_secs.saturating_add(WINDOW_EDGE_SECS);
    let gone: HashSet<String> = doc
        .crypto_events
        .iter()
        .filter(|event| event.account_id == account_id)
        .filter(|event| {
            card.reversed.contains(&event.id) || fell_out(event, &came_back, from, read.to_secs)
        })
        .map(|event| event.id.clone())
        .collect();

    let mut index: HashMap<String, usize> = doc
        .crypto_events
        .iter()
        .enumerate()
        .map(|(position, event)| (event.id.clone(), position))
        .collect();
    let earliest = writes
        .iter()
        .filter(|event| !index.contains_key(&event.id))
        .map(|event| event.time.as_str())
        .min()
        .map(str::to_owned);
    if let Some(earliest) = earliest {
        bybit_account(doc, root, &earliest)?;
    }
    for event in writes {
        match index.get(&event.id) {
            Some(&position) if doc.crypto_events[position] == event => {}
            Some(&position) => {
                register_coins(doc, &event);
                doc.crypto_events[position] = event;
                out.updated += 1;
            }
            None => {
                register_coins(doc, &event);
                out.count_added(&event);
                index.insert(event.id.clone(), doc.crypto_events.len());
                doc.crypto_events.push(event);
            }
        }
    }
    let before = doc.crypto_events.len();
    doc.crypto_events.retain(|event| !gone.contains(&event.id));
    out.removed = (before - doc.crypto_events.len()) as u32;
    doc.crypto_events
        .sort_by(|left, right| (&left.time, &left.id).cmp(&(&right.time, &right.id)));
    Ok(out)
}

/// A `fund:` or `card-move:` operation inside the window read in full that the read did not give.
fn fell_out(event: &CryptoTx, came_back: &HashSet<&str>, from: i64, to: i64) -> bool {
    let Some(exec_id) = exec_id_of(event) else {
        return false;
    };
    (exec_id.starts_with(FUND) || exec_id.starts_with(CARD_MOVE))
        && !came_back.contains(event.id.as_str())
        && unix_secs(&event.time).is_some_and(|at| at >= from && at <= to)
}

fn register_coins(doc: &mut VaultDoc, event: &CryptoTx) {
    let coins: BTreeSet<&str> = event
        .legs
        .iter()
        .filter_map(|leg| asset_ticker(&leg.asset))
        .collect();
    for coin in coins {
        register_coin(doc, coin);
    }
}
