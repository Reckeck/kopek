//! Which Funding rows belong to which card purchase or refund.
//!
//! A purchase is recognised by the sum of its rows, never by a guess: the rows of its window
//! count only when the charged currency leaves the account in exactly the amount the card
//! charged. A row is used once.

use std::collections::BTreeMap;

use kopek_base::Amount;
use kopek_model::{CryptoDirection, CryptoLeg, FundingDirection, FundingRow};

use super::super::bybit::exchange_asset;
use crate::engine::math;

/// How far before an authorisation its rows may be, in seconds.
const BEFORE_SECS: i64 = 10;
/// How far after an authorisation its rows may be, in seconds.
const AFTER_SECS: i64 = 30;
/// A refund's coins may arrive up to a day before the refund's own record, in seconds.
const REFUND_EARLY_SECS: i64 = 24 * 60 * 60;

/// The card rows of one read, each claimable once.
pub(super) struct Rows {
    rows: Vec<FundingRow>,
    used: Vec<bool>,
}

impl Rows {
    /// The rows of type `kind`, one per cursor, in a fixed order whatever order they came in.
    pub(super) fn new(rows: &[FundingRow], kind: &str) -> Self {
        let mut kept: Vec<FundingRow> = rows
            .iter()
            .filter(|row| row.kind == kind)
            .cloned()
            .collect();
        kept.sort_by(|left, right| {
            (left.time_secs, &left.cursor_id).cmp(&(right.time_secs, &right.cursor_id))
        });
        kept.dedup_by(|later, earlier| later.cursor_id == earlier.cursor_id);
        let used = vec![false; kept.len()];
        Self { rows: kept, used }
    }

    /// The legs of a purchase authorised at `at_secs` and charged `charged` in `currency`: the net of
    /// its rows per currency. `None` unless the rows of the window take exactly `charged` of
    /// `currency` out of the account; then the rows are used.
    pub(super) fn claim_purchase(
        &mut self,
        at_secs: i64,
        charged: Amount,
        currency: &str,
    ) -> Option<Vec<CryptoLeg>> {
        let window = self.unused_in(at_secs - BEFORE_SECS, at_secs + AFTER_SECS);
        let mut out = Amount::ZERO;
        for &at in &window {
            let row = &self.rows[at];
            if row.direction == FundingDirection::Out && same_coin(&row.currency, currency) {
                out = math::add(out, row.amount)?;
            }
        }
        if window.is_empty() || out != charged {
            return None;
        }
        let legs = net_legs(window.iter().map(|&at| &self.rows[at]))?;
        for at in window {
            self.used[at] = true;
        }
        Some(legs)
    }

    /// The leg of a refund of `coin`/`amount` dated `at_secs`: an `In` row of the same coin and
    /// amount at or after a day before the refund, the nearest in time first. The row is used.
    pub(super) fn claim_refund(
        &mut self,
        at_secs: i64,
        coin: &str,
        amount: Amount,
    ) -> Option<CryptoLeg> {
        let found = (0..self.rows.len())
            .filter(|&at| {
                let row = &self.rows[at];
                !self.used[at]
                    && row.direction == FundingDirection::In
                    && same_coin(&row.currency, coin)
                    && row.amount == amount
                    && row.time_secs >= at_secs - REFUND_EARLY_SECS
            })
            .min_by_key(|&at| {
                (
                    (self.rows[at].time_secs - at_secs).abs(),
                    self.rows[at].time_secs,
                    self.rows[at].cursor_id.clone(),
                )
            })?;
        self.used[found] = true;
        Some(CryptoLeg {
            direction: CryptoDirection::In,
            asset: exchange_asset(&self.rows[found].currency),
            amount,
            counterparty: None,
        })
    }

    /// The rows nothing claimed, in the fixed order.
    pub(super) fn unclaimed(&self) -> Vec<&FundingRow> {
        (0..self.rows.len())
            .filter(|&at| !self.used[at])
            .map(|at| &self.rows[at])
            .collect()
    }

    fn unused_in(&self, from_secs: i64, to_secs: i64) -> Vec<usize> {
        (0..self.rows.len())
            .filter(|&at| {
                !self.used[at] && (from_secs..=to_secs).contains(&self.rows[at].time_secs)
            })
            .collect()
    }
}

fn same_coin(left: &str, right: &str) -> bool {
    left.trim().eq_ignore_ascii_case(right.trim())
}

/// The net of `rows` per currency as legs: a positive net comes in, a negative net goes out, a
/// zero net makes no leg. In a fixed order.
fn net_legs<'a>(rows: impl Iterator<Item = &'a FundingRow>) -> Option<Vec<CryptoLeg>> {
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
