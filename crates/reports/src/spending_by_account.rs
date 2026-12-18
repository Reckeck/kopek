//! Spending by account (budget-v2 R7): what each wallet paid out over a period, in the report currency and in the
//! currencies it was paid in, split into mandatory and flexible. Income, transfers and savings moves are not
//! spending and stay out; an operation without a rate is counted, not summed.

use std::collections::BTreeMap;

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{LegRole, Transaction};
use kopek_money::books::Books;
use kopek_money::tree::find_store;
use kopek_money::worth::FlowClass;
use serde::{Deserialize, Serialize};

use crate::month_flow::NativeAmount;
use crate::overview::{Ctx, ReportFilter, report_ctx, report_flows};

/// One wallet's spending over the period.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AccountSpending {
    pub store_id: String,
    pub name: String,
    /// Mandatory plus flexible, in the report currency.
    pub base: Amount,
    /// What was paid, per currency it was paid in as booked (not converted), by code.
    pub native: Vec<NativeAmount>,
    /// Fixed-class spending, in the report currency.
    pub mandatory: Amount,
    /// Daily-class spending, in the report currency.
    pub flexible: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SpendingByAccount {
    pub currency: String,
    /// Biggest `base` first.
    pub rows: Vec<AccountSpending>,
    /// Operations left out of the sums for want of a rate.
    pub skipped_no_rate: u32,
}

#[derive(Default)]
struct Totals {
    mandatory: Amount,
    flexible: Amount,
    native: BTreeMap<String, Amount>,
}

/// The wallet that paid an operation and what it paid, in its own currency (upper case): the principal leg
/// that went out.
fn payer(tx: &Transaction) -> Option<(String, Amount, String)> {
    tx.legs()
        .into_iter()
        .find(|leg| {
            leg.role == LegRole::Principal && leg.amount.is_negative() && !leg.amount.is_zero()
        })
        .map(|leg| {
            (
                leg.store_id,
                leg.amount.abs(),
                leg.asset.symbol.to_uppercase(),
            )
        })
}

/// The spending of the months `filter` covers (`from`, `to` as `YYYY-MM`, read by `filter.basis`), per wallet.
pub fn spending_by_account(
    books: &Books<'_>,
    filter: &ReportFilter,
    now: i64,
    zone: &str,
) -> Result<SpendingByAccount> {
    let ctx = report_ctx(books, filter, now, zone)?;
    let mut by_store: BTreeMap<String, Totals> = BTreeMap::new();
    let mut skipped_no_rate = 0;
    for flow in report_flows(books, &ctx, ctx.start(), ctx.end()) {
        if !matches!(flow.class, FlowClass::Fixed | FlowClass::Daily) {
            continue;
        }
        if !flow.priced() {
            skipped_no_rate += 1;
            continue;
        }
        let Some(tx) = books
            .spending_transactions()
            .find(|tx| tx.meta().id == flow.tx_id)
        else {
            continue;
        };
        let Some((store_id, amount, code)) = payer(tx) else {
            continue;
        };
        let refund = books.crypto_purchases().refunds.contains(&flow.tx_id);
        let value = ctx.shown(flow.value, Ctx::flow_month(&flow));
        let totals = by_store.entry(store_id).or_default();
        if flow.class == FlowClass::Fixed {
            totals.mandatory += value;
        } else {
            totals.flexible += value;
        }
        *totals.native.entry(code).or_default() += if refund { -amount } else { amount };
    }
    let mut rows: Vec<AccountSpending> = by_store
        .into_iter()
        .map(|(store_id, totals)| AccountSpending {
            name: find_store(books.doc(), &store_id)
                .map(|store| store.name.clone())
                .unwrap_or_default(),
            base: totals.mandatory + totals.flexible,
            native: totals
                .native
                .into_iter()
                .map(|(currency, amount)| NativeAmount { currency, amount })
                .collect(),
            mandatory: totals.mandatory,
            flexible: totals.flexible,
            store_id,
        })
        .collect();
    rows.sort_by_key(|row| std::cmp::Reverse(row.base));
    Ok(SpendingByAccount {
        currency: ctx.currency,
        rows,
        skipped_no_rate,
    })
}
