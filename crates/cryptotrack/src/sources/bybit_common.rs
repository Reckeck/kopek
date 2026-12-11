//! What the Bybit sources that write operations from Funding rows share: how an operation is
//! built and identified, and how rows turn into legs. Private to `sources`.

use std::collections::BTreeMap;

use chrono::DateTime;
use kopek_base::Amount;
use kopek_model::{
    CryptoDirection, CryptoLeg, CryptoPurchase, CryptoTx, CryptoTxKind, FundingDirection,
    FundingRow, TrackingRef,
};

use super::bybit::{EXCHANGE, EXCHANGE_CHAIN, exchange_asset};
use crate::engine::{ids, math};
use crate::validate::Validate;

pub(super) fn rfc3339(secs: i64) -> Option<String> {
    DateTime::from_timestamp(secs, 0).map(|moment| moment.format("%Y-%m-%dT%H:%M:%SZ").to_string())
}

fn tracking_of(exec_id: &str) -> TrackingRef {
    TrackingRef::ExchangeHistory {
        exchange: EXCHANGE.to_owned(),
        exec_id: exec_id.to_owned(),
    }
}

pub(super) fn operation_id(account_id: &str, exec_id: &str) -> String {
    ids::event(account_id, &tracking_of(exec_id))
}

/// What an operation is, apart from where it comes from and when.
pub(super) struct Shape {
    pub kind: CryptoTxKind,
    pub method: Option<String>,
    pub legs: Vec<CryptoLeg>,
    pub purchase: Option<CryptoPurchase>,
}

/// An operation of the exchange account; `None` when validation refuses it.
pub(super) fn build(
    account_id: &str,
    exec_id: &str,
    time: String,
    shape: Shape,
) -> Option<CryptoTx> {
    let event = CryptoTx {
        id: operation_id(account_id, exec_id),
        chain: EXCHANGE_CHAIN,
        account_id: account_id.to_owned(),
        time,
        block: None,
        from: String::new(),
        to: String::new(),
        legs: shape.legs,
        gas: None,
        protocol: Some(EXCHANGE.to_owned()),
        method: shape.method,
        kind: shape.kind,
        raw: None,
        purchase: shape.purchase,
        tracking: tracking_of(exec_id),
    };
    event.validate().ok()?;
    Some(event)
}

/// The one leg a row makes.
pub(super) fn row_leg(row: &FundingRow) -> CryptoLeg {
    CryptoLeg {
        direction: match row.direction {
            FundingDirection::In => CryptoDirection::In,
            FundingDirection::Out => CryptoDirection::Out,
        },
        asset: exchange_asset(&row.currency),
        amount: row.amount,
        counterparty: None,
    }
}

pub(super) fn same_coin(left: &str, right: &str) -> bool {
    left.trim().eq_ignore_ascii_case(right.trim())
}

/// The net of `rows` per currency as legs: a positive net comes in, a negative net goes out, a
/// zero net makes no leg. In a fixed order.
pub(super) fn net_legs<'a>(rows: impl Iterator<Item = &'a FundingRow>) -> Option<Vec<CryptoLeg>> {
    let mut net: BTreeMap<String, Amount> = BTreeMap::new();
    for row in rows {
        let signed = match row.direction {
            FundingDirection::In => row.amount,
            FundingDirection::Out => -row.amount,
        };
        let slot = net
            .entry(row.currency.trim().to_ascii_uppercase())
            .or_insert(Amount::ZERO);
        *slot = math::add(*slot, signed)?;
    }
    Some(
        net.into_iter()
            .filter(|(_, amount)| !amount.is_zero())
            .map(|(currency, amount)| CryptoLeg {
                direction: if amount.is_negative() {
                    CryptoDirection::Out
                } else {
                    CryptoDirection::In
                },
                asset: exchange_asset(&currency),
                amount: amount.abs(),
                counterparty: None,
            })
            .collect(),
    )
}
