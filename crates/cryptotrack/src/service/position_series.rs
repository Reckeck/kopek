//! A position's value over time, read off the operations the vault keeps.
//!
//! Balances are never stored (spec E4), and the module's snapshots speak for an
//! account or the whole module, not for one position. What does exist per
//! position is its own operations and the module's daily price history. So the
//! series is rebuilt from those: after every deposit or withdrawal, the
//! quantities still held are priced at the cached price of that day.
//!
//! This is the principal as it was moved, not a market reading: an interest a
//! protocol accrues on its own balance, or a pool's fees, are not in it until
//! the final point, which the caller sets to the value the position has now.
//! A day whose price is unknown gives no point (a gap, never a zero).

use std::collections::BTreeMap;

use chrono::NaiveDate;

use crate::engine::{ids, math};
use crate::prices;
use crate::protocols::PositionKey;
use kopek_base::Amount;
use kopek_model::{CryptoAsset, CryptoDirection, CryptoTx, CryptoTxKind, VaultDoc};

/// One reading of a position's principal, at the moment of an operation.
#[derive(Debug, Clone, PartialEq)]
pub struct SeriesPoint {
    /// RFC3339 UTC, the time of the operation.
    pub at: String,
    /// What was held then, at the prices of that day.
    pub value_usd: Amount,
    /// Capital still in then: what went in minus what came back out.
    pub invested_usd: Amount,
}

/// The points of one position, oldest first. Empty when nothing is stored
/// under it.
pub fn position_value_series(
    doc: &VaultDoc,
    key: &PositionKey,
    account_id: &str,
) -> Vec<SeriesPoint> {
    let tracking = key.tracking();
    let mut events: Vec<&CryptoTx> = doc
        .crypto_events
        .iter()
        .filter(|event| event.tracking == tracking && event.account_id == account_id)
        .filter(|event| matches!(event.kind, CryptoTxKind::Stake | CryptoTxKind::Unstake))
        .collect();
    events.sort_by(|left, right| left.time.cmp(&right.time));

    let mut held: BTreeMap<String, (CryptoAsset, Amount)> = BTreeMap::new();
    let mut invested = Some(Amount::ZERO);
    let mut points: Vec<SeriesPoint> = Vec::new();
    for event in events {
        let into_protocol = event.kind == CryptoTxKind::Stake;
        let side = if into_protocol {
            CryptoDirection::Out
        } else {
            CryptoDirection::In
        };
        for leg in event.legs.iter().filter(|leg| leg.direction == side) {
            let slot = held
                .entry(leg.asset.key())
                .or_insert_with(|| (leg.asset.clone(), Amount::ZERO));
            let delta = if into_protocol {
                leg.amount
            } else {
                -leg.amount
            };
            slot.1 = math::add(slot.1, delta).unwrap_or(slot.1);
            let worth = price_then(doc, &leg.asset, &event.time)
                .and_then(|price| math::mul(leg.amount, price));
            invested = match (invested, worth) {
                (Some(sum), Some(worth)) if into_protocol => math::add(sum, worth),
                (Some(sum), Some(worth)) => math::sub(sum, worth),
                _ => None,
            };
        }
        let (Some(value), Some(invested_usd)) = (held_value(doc, &held, &event.time), invested)
        else {
            continue;
        };
        let point = SeriesPoint {
            at: event.time.clone(),
            value_usd: value,
            invested_usd,
        };
        // Two operations of one moment make one point: the later one wins.
        match points.last_mut() {
            Some(last) if last.at == point.at => *last = point,
            _ => points.push(point),
        }
    }
    points
}

fn held_value(
    doc: &VaultDoc,
    held: &BTreeMap<String, (CryptoAsset, Amount)>,
    time: &str,
) -> Option<Amount> {
    let mut total = Amount::ZERO;
    for (asset, quantity) in held.values() {
        if quantity.is_zero() {
            continue;
        }
        let price = price_then(doc, asset, time)?;
        total = math::add(total, math::mul(*quantity, price)?)?;
    }
    Some(total)
}

fn price_then(doc: &VaultDoc, asset: &CryptoAsset, time: &str) -> Option<Amount> {
    let date = NaiveDate::parse_from_str(&ids::day(time), "%Y-%m-%d").ok()?;
    prices::lookup(doc, asset, date).value
}
