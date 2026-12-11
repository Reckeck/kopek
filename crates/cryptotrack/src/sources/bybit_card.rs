//! Card purchases of Bybit as operations of the module: a pure function from what the card reads
//! returned (authorisations, cleared records, points, Funding account rows) to operations.
//!
//! Rules (card-fx spec, "Coins, and how a purchase is put together"):
//!
//! 1. A purchase is `card:{lifecycle}` (its own `txnId` when the record names no lifecycle): the
//!    authorisation and the cleared record are one operation, dated by the authorisation. A cleared
//!    record whose authorisation fell outside the read still makes the purchase, dated by itself.
//!    Declined, zero-amount and reversed records make none. A refund is `card-refund:{txnId}`: an
//!    operation of its own, whatever lifecycle it names, so it can never overwrite a purchase.
//!    These are the `exec_id`s; the operation's id is [`ids::event`] over them, per account.
//! 2. Its legs are the net per currency of the card rows that belong to it ([`rows`]).
//! 3. Rows belong to a purchase only when the charged currency leaves in exactly the authorised
//!    sum: the coins go at the authorisation, and the shop may clear another amount later.
//!    A row that matches nothing becomes `card-move:{currcCursor}`, so the balance is right even
//!    when a purchase is not recognised. Nothing is guessed. A pair of equal dollar rows, in and
//!    out in the same second, is dropped: it only passed through.
//! 4. The purchase facts are [`CryptoPurchase`], general for any provider.
//!
//! A purchase whose rows were not found (older than the read, or two purchases too close to tell
//! apart) is **not** an operation: with no legs it would change no balance and invent no coins,
//! yet it would stand in the list as an expense nothing backs. It comes back in
//! [`CardAssembly::unmatched`] instead, complete, so the caller can show or retry it; the rows the
//! read did find stay as `card-move` operations.
//!
//! The output does not depend on the order of the input.

use std::collections::{BTreeMap, BTreeSet};

use chrono::DateTime;
use kopek_base::Amount;
use kopek_model::{
    CardPoint, CardRecord, CardSide, CardTradeStatus, CryptoPurchase, CryptoTx, CryptoTxKind,
    FundingDirection, FundingRow, PurchaseState, TrackingRef,
};

use super::bybit::{EXCHANGE, EXCHANGE_CHAIN, exchange_asset};
use crate::engine::{ids, math};
use crate::validate::Validate;
use rows::Rows;

mod rows;
#[cfg(test)]
mod tests;

/// The Funding row type of a card movement (`showBusiType`).
pub const FUNDING_CARD_KIND: &str = "fundingAccountRecordBybitCard";

/// The dollar the card settles in; its in-and-out pairs are the card passing money through.
const DOLLAR: &str = "USD";

/// What one card read returned.
#[derive(Debug, Clone, Copy)]
pub struct CardInput<'a> {
    pub account_id: &'a str,
    pub authorised: &'a [CardRecord],
    pub cleared: &'a [CardRecord],
    pub points: &'a [CardPoint],
    pub funding: &'a [FundingRow],
}

/// What was left aside, in numbers.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct CardCounts {
    /// Purchases that became operations.
    pub purchases: usize,
    /// Refunds that became operations.
    pub refunds: usize,
    /// Card rows that matched nothing and became `card-move` operations.
    pub moved_rows: usize,
    /// Dollar rows dropped as in-and-out pairs.
    pub cancelled_rows: usize,
    /// Records that make no purchase: declined, zero, reversed, a side not known.
    pub ignored_records: usize,
}

/// The assembled operations and what did not fit.
#[derive(Debug, Clone, PartialEq)]
pub struct CardAssembly {
    /// Purchases, refunds and `card-move` rows, by time then id.
    pub operations: Vec<CryptoTx>,
    /// Purchases and refunds with no rows found: complete, legs empty, not operations.
    pub unmatched: Vec<CryptoTx>,
    /// Ids of purchases a reversal cancelled with nothing cleared. One stored earlier as pending
    /// is no purchase any more, and the caller drops it; this list is how it knows.
    pub reversed: Vec<String>,
    pub counts: CardCounts,
}

/// Longest text a purchase keeps; a longer one is cut, never a reason to lose the purchase.
const MAX_TEXT_CHARS: usize = 200;
/// A currency code longer than this is not one.
const MAX_CURRENCY_CHARS: usize = 16;

/// One purchase before its rows are looked for.
struct Purchase {
    /// The `exec_id` of the operation.
    id: String,
    time_ms: i64,
    purchase: CryptoPurchase,
    /// What its rows have to add up to, in `currency`.
    charged: Amount,
    currency: Option<String>,
    /// The coins a refund gave back, as its record names them.
    coins_back: Option<(String, Amount)>,
}

/// Operations of one card read.
pub fn assemble(input: &CardInput<'_>) -> CardAssembly {
    let mut counts = CardCounts::default();
    let mut records: Vec<&CardRecord> = input
        .authorised
        .iter()
        .chain(input.cleared.iter())
        .collect();
    records
        .sort_by(|left, right| (left.time_ms, &left.txn_id).cmp(&(right.time_ms, &right.txn_id)));
    records.dedup_by(|later, earlier| later.txn_id == earlier.txn_id);

    let mut groups: BTreeMap<String, Group<'_>> = BTreeMap::new();
    let mut refunds: Vec<Purchase> = Vec::new();
    for record in records {
        let key = key_of(record);
        match record.side {
            CardSide::Authorisation if moves_money(record) => {
                groups.entry(key).or_default().auth.get_or_insert(record);
            }
            CardSide::Authorisation if record.trade_status == CardTradeStatus::Reversed => {
                groups.entry(key).or_default().reversed = true;
            }
            CardSide::AuthorisationReversal => groups.entry(key).or_default().reversed = true,
            CardSide::Cleared if moves_money(record) => {
                groups.entry(key).or_default().cleared.get_or_insert(record);
            }
            CardSide::Refund if moves_money(record) => {
                let mut refund = from_record(record, PurchaseState::Refund, None, record.time_ms);
                refund.id = format!("card-refund:{}", record.txn_id);
                refunds.push(refund);
            }
            _ => counts.ignored_records += 1,
        }
    }

    let points = earned_points(input.points);
    let mut reversed = BTreeSet::new();
    let mut purchases: Vec<Purchase> = Vec::new();
    for (key, group) in groups {
        match group.settle(&key, &points) {
            Settled::Purchase(purchase) => purchases.push(*purchase),
            Settled::Reversed => {
                reversed.insert(operation_id(input.account_id, &format!("card:{key}")));
            }
            Settled::Nothing => counts.ignored_records += 1,
        }
    }
    purchases.sort_by(|left, right| (left.time_ms, &left.id).cmp(&(right.time_ms, &right.id)));
    refunds.sort_by(|left, right| (left.time_ms, &left.id).cmp(&(right.time_ms, &right.id)));

    let mut rows = Rows::new(input.funding, FUNDING_CARD_KIND);
    let mut operations = Vec::new();
    let mut unmatched = Vec::new();
    let mut legs_of: BTreeMap<String, Vec<kopek_model::CryptoLeg>> = BTreeMap::new();
    claim_purchases(&mut rows, &purchases, &mut legs_of);
    for purchase in purchases {
        match legs_of.remove(&purchase.id) {
            Some(legs) => {
                counts.purchases += 1;
                operations.extend(operation(input.account_id, &purchase, legs));
            }
            None => unmatched.extend(operation(input.account_id, &purchase, Vec::new())),
        }
    }
    for refund in refunds {
        let leg = refund.coins_back.clone().and_then(|(currency, amount)| {
            rows.claim_refund(refund.time_ms.div_euclid(1000), &currency, amount)
        });
        match leg {
            Some(leg) => {
                counts.refunds += 1;
                operations.extend(operation(input.account_id, &refund, vec![leg]));
            }
            None => unmatched.extend(operation(input.account_id, &refund, Vec::new())),
        }
    }

    let (moves, cancelled) = move_rows(rows.unclaimed());
    counts.cancelled_rows = cancelled;
    for row in moves {
        counts.moved_rows += 1;
        operations.extend(move_operation(input.account_id, row));
    }
    operations.sort_by(|left, right| (&left.time, &left.id).cmp(&(&right.time, &right.id)));
    unmatched.sort_by(|left, right| (&left.time, &left.id).cmp(&(&right.time, &right.id)));
    CardAssembly {
        operations,
        unmatched,
        reversed: reversed.into_iter().collect(),
        counts,
    }
}

/// Legs for every purchase that its rows settle, repeating until nothing new settles: a purchase
/// whose window held a neighbour's rows settles once the neighbour has taken them.
fn claim_purchases(
    rows: &mut Rows,
    purchases: &[Purchase],
    legs_of: &mut BTreeMap<String, Vec<kopek_model::CryptoLeg>>,
) {
    loop {
        let mut progress = false;
        for purchase in purchases {
            let Some(currency) = purchase.currency.as_deref() else {
                continue;
            };
            if legs_of.contains_key(&purchase.id) {
                continue;
            }
            let at_secs = purchase.time_ms.div_euclid(1000);
            if let Some(legs) = rows.claim_purchase(at_secs, purchase.charged, currency) {
                legs_of.insert(purchase.id.clone(), legs);
                progress = true;
            }
        }
        if !progress {
            return;
        }
    }
}

/// The two records of one purchase.
#[derive(Default)]
struct Group<'a> {
    auth: Option<&'a CardRecord>,
    cleared: Option<&'a CardRecord>,
    reversed: bool,
}

enum Settled {
    Purchase(Box<Purchase>),
    Reversed,
    Nothing,
}

impl Group<'_> {
    fn settle(&self, key: &str, points: &BTreeMap<String, Amount>) -> Settled {
        let (state, first) = match (self.cleared, self.auth) {
            (Some(cleared), _) => (PurchaseState::Cleared, self.auth.unwrap_or(cleared)),
            (None, Some(auth)) if !self.reversed => (PurchaseState::Pending, auth),
            (None, _) if self.reversed => return Settled::Reversed,
            _ => return Settled::Nothing,
        };
        let facts = self.cleared.unwrap_or(first);
        let earned = self
            .cleared
            .and_then(|cleared| points.get(&cleared.txn_id).copied());
        let mut purchase = from_record(facts, state, earned, first.time_ms);
        if let Some(other) = self.auth.filter(|_| self.cleared.is_some()) {
            fill_gaps(&mut purchase.purchase, other);
        }
        purchase.charged = first.charged.unwrap_or(purchase.charged);
        purchase.currency = clean(first.charged_currency.as_deref());
        purchase.id = format!("card:{key}");
        Settled::Purchase(Box::new(purchase))
    }
}

/// What a record that moves money says, as a purchase dated `time_ms`.
fn from_record(
    record: &CardRecord,
    state: PurchaseState,
    points: Option<Amount>,
    time_ms: i64,
) -> Purchase {
    Purchase {
        id: format!("card:{}", key_of(record)),
        time_ms,
        charged: record.charged.unwrap_or(Amount::ZERO),
        currency: clean(record.charged_currency.as_deref()),
        coins_back: record
            .coins_back
            .filter(|amount| amount.is_positive())
            .zip(clean(record.coins_back_currency.as_deref()))
            .map(|(amount, currency)| (currency, amount)),
        purchase: CryptoPurchase {
            price: record.price,
            price_currency: clean(record.price_currency.as_deref()),
            network_amount: record.network_amount,
            fee: record.fee,
            charged: record.charged,
            charged_currency: clean(record.charged_currency.as_deref()),
            shop: short(record.shop.as_deref()),
            country: short(record.country.as_deref()),
            mcc: short(record.mcc.as_deref()),
            points,
            state,
        },
    }
}

/// A fact the cleared record lacks is taken from the authorisation.
fn fill_gaps(purchase: &mut CryptoPurchase, auth: &CardRecord) {
    purchase.price = purchase.price.or(auth.price);
    purchase.network_amount = purchase.network_amount.or(auth.network_amount);
    purchase.fee = purchase.fee.or(auth.fee);
    purchase.shop = purchase.shop.take().or_else(|| short(auth.shop.as_deref()));
    purchase.country = purchase
        .country
        .take()
        .or_else(|| short(auth.country.as_deref()));
    purchase.mcc = purchase.mcc.take().or_else(|| short(auth.mcc.as_deref()));
    if purchase.price_currency.is_none() {
        purchase.price_currency = clean(auth.price_currency.as_deref());
    }
}

fn clean(text: Option<&str>) -> Option<String> {
    text.map(|text| text.trim().to_ascii_uppercase())
        .filter(|text| !text.is_empty() && text.chars().count() <= MAX_CURRENCY_CHARS)
}

fn short(text: Option<&str>) -> Option<String> {
    text.map(|text| text.trim().chars().take(MAX_TEXT_CHARS).collect::<String>())
        .filter(|text| !text.is_empty())
}

/// The lifecycle id, else the record's own transaction id.
fn key_of(record: &CardRecord) -> String {
    record
        .lifecycle_id
        .as_deref()
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .unwrap_or(&record.txn_id)
        .to_owned()
}

/// A record that moves money: not declined, not reversed, and a positive charge.
fn moves_money(record: &CardRecord) -> bool {
    !matches!(
        record.trade_status,
        CardTradeStatus::Declined | CardTradeStatus::Reversed
    ) && record.charged.is_some_and(|charged| charged.is_positive())
}

/// Earned points per purchase transaction, once per points record.
fn earned_points(points: &[CardPoint]) -> BTreeMap<String, Amount> {
    let mut seen = BTreeSet::new();
    let mut by_purchase: BTreeMap<String, Amount> = BTreeMap::new();
    for point in points {
        let Some(txn_id) = point.purchase_txn_id.as_deref() else {
            continue;
        };
        if point.side != Some(1) || !point.points.is_positive() || !seen.insert(point.id.clone()) {
            continue;
        }
        let slot = by_purchase.entry(txn_id.to_owned()).or_insert(Amount::ZERO);
        *slot = math::add(*slot, point.points).unwrap_or(*slot);
    }
    by_purchase
}

/// The cursors of the dollar rows of one second and amount, by direction.
#[derive(Default)]
struct Sides<'a> {
    ins: Vec<&'a str>,
    outs: Vec<&'a str>,
}

/// The rows that stay as operations of their own, and how many were dropped as dollar pairs.
fn move_rows(rows: Vec<&FundingRow>) -> (Vec<&FundingRow>, usize) {
    let mut sides: BTreeMap<(i64, Amount), Sides<'_>> = BTreeMap::new();
    for row in &rows {
        if row.currency.trim().eq_ignore_ascii_case(DOLLAR) {
            let slot = sides.entry((row.time_secs, row.amount)).or_default();
            match row.direction {
                FundingDirection::In => slot.ins.push(&row.cursor_id),
                FundingDirection::Out => slot.outs.push(&row.cursor_id),
            }
        }
    }
    let mut dropped: BTreeSet<&str> = BTreeSet::new();
    for side in sides.values() {
        let pairs = side.ins.len().min(side.outs.len());
        dropped.extend(side.ins.iter().take(pairs));
        dropped.extend(side.outs.iter().take(pairs));
    }
    let cancelled = dropped.len();
    let kept = rows
        .into_iter()
        .filter(|row| !dropped.contains(row.cursor_id.as_str()))
        .collect();
    (kept, cancelled)
}

fn rfc3339(secs: i64) -> Option<String> {
    DateTime::from_timestamp(secs, 0).map(|moment| moment.format("%Y-%m-%dT%H:%M:%SZ").to_string())
}

/// A purchase or a refund as an operation; `None` when its time cannot be written or it is refused.
fn operation(
    account_id: &str,
    purchase: &Purchase,
    legs: Vec<kopek_model::CryptoLeg>,
) -> Option<CryptoTx> {
    build(
        account_id,
        &purchase.id,
        rfc3339(purchase.time_ms.div_euclid(1000))?,
        legs,
        Some(purchase.purchase.clone()),
    )
}

/// A card row that belongs to no purchase, as an operation of its own.
fn move_operation(account_id: &str, row: &FundingRow) -> Option<CryptoTx> {
    let direction = match row.direction {
        FundingDirection::In => kopek_model::CryptoDirection::In,
        FundingDirection::Out => kopek_model::CryptoDirection::Out,
    };
    let leg = kopek_model::CryptoLeg {
        direction,
        asset: exchange_asset(&row.currency),
        amount: row.amount,
        counterparty: None,
    };
    build(
        account_id,
        &format!("card-move:{}", row.cursor_id),
        rfc3339(row.time_secs)?,
        vec![leg],
        None,
    )
}

fn tracking_of(exec_id: &str) -> TrackingRef {
    TrackingRef::ExchangeHistory {
        exchange: EXCHANGE.to_owned(),
        exec_id: exec_id.to_owned(),
    }
}

fn operation_id(account_id: &str, exec_id: &str) -> String {
    ids::event(account_id, &tracking_of(exec_id))
}

fn build(
    account_id: &str,
    exec_id: &str,
    time: String,
    legs: Vec<kopek_model::CryptoLeg>,
    purchase: Option<CryptoPurchase>,
) -> Option<CryptoTx> {
    let event = CryptoTx {
        id: operation_id(account_id, exec_id),
        chain: EXCHANGE_CHAIN,
        account_id: account_id.to_owned(),
        time,
        block: None,
        from: String::new(),
        to: String::new(),
        legs,
        gas: None,
        protocol: Some(EXCHANGE.to_owned()),
        method: None,
        kind: CryptoTxKind::Transfer,
        raw: None,
        purchase,
        tracking: tracking_of(exec_id),
    };
    event.validate().ok()?;
    Some(event)
}
