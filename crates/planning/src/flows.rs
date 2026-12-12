//! Money flows of the budget: every operation of a period classified once
//! (`classify_flow`) and valued in one currency at the rate of its day, plus
//! the spending of shared events that has no payment of mine behind it. The
//! queries take the `Books` of one request, so a request builds its rates
//! once.

use chrono::{Months, NaiveDate};
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::{Calendar, first_of_month, month_key, parse_month};
use kopek_base::time::secs_or_now;
use kopek_household::shared_events::analytics::{category_group, extras_between, value_in};
use kopek_model::VaultDoc;
use kopek_model::{CategoryGroup, Leg, LegRole, MonthShare, Transaction};
use kopek_money::books::Books;
use kopek_money::rates::RateBook;
use kopek_money::receipt::receipt_override;
use kopek_money::shared_ratios::SharedExtra;
use kopek_money::worth::{FlowClass, category_group as tx_group, classify_flow, spending};

/// Which date a flow counts by: the month its operation is «for» (`Period`)
/// or the month of the money date (`MoneyDate`, the reading before periods).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Basis {
    Period,
    MoneyDate,
}

#[derive(Debug, Clone)]
pub struct Flow {
    /// The money date.
    pub date: NaiveDate,
    /// The month `YYYY-MM` the flow counts in under the basis it was read by.
    pub month: String,
    pub class: FlowClass,
    /// In the requested currency.
    pub value: Amount,
    /// The tax withheld from an income, in the requested currency; `value` is the net after it. Zero otherwise.
    pub withheld: Amount,
    pub categories: Vec<String>,
    pub stores: Vec<String>,
    pub tx_id: String,
    /// Currencies (upper case) of the sides that had no rate; empty = priced.
    pub missing: Vec<String>,
}

impl Flow {
    pub fn priced(&self) -> bool {
        self.missing.is_empty()
    }
}

/// Where a transaction lands in the budget: the one classification.
pub(crate) fn classify(books: &Books<'_>, tx: &Transaction) -> FlowClass {
    let class = classify_flow(books.doc(), tx);
    if class == FlowClass::Ignored
        && books
            .crypto_purchases()
            .outside_budget
            .contains(&tx.meta().id)
    {
        return match tx_group(books.doc(), tx) {
            Some(CategoryGroup::Service) => FlowClass::Ignored,
            group => spending(group),
        };
    }
    class
}

/// Value of one leg in `currency` at `secs`; `None` without a rate.
pub fn leg_value_in(book: &RateBook, leg: &Leg, currency: &str, secs: i64) -> Option<Amount> {
    let qty = leg.amount.abs();
    if leg.asset.is_fiat() && leg.asset.symbol.eq_ignore_ascii_case(currency) {
        return Some(qty);
    }
    let usd = leg
        .price_usd
        .or_else(|| book.price_at(&leg.asset.key(), secs))?;
    book.convert(qty * usd, "usd", currency, secs)
}

/// What a flow is worth to the budget: the money that came in for income
/// and money entering the budget, the money (and fees) that went out for
/// everything else; a payment with a receipt in `currency` counts the receipt amount for its principal leg
/// (receipt D3). Also the currencies of the sides without a rate,
/// which count as zero.
pub(crate) fn flow_value(
    book: &RateBook,
    tx: &Transaction,
    class: FlowClass,
    currency: &str,
) -> (Amount, Vec<String>) {
    let secs = secs_or_now(&tx.meta().timestamp);
    let incoming = matches!(class, FlowClass::Income | FlowClass::BudgetIn);
    let mut total = Amount::ZERO;
    let mut missing: Vec<String> = Vec::new();
    let receipt = receipt_override(tx, currency).filter(|_| !incoming);
    for leg in tx.legs() {
        let counts = match leg.role {
            LegRole::Principal => leg.amount.is_positive() == incoming,
            LegRole::Fee => !incoming,
            // A correction is neither income nor spending.
            LegRole::Pnl | LegRole::Adjustment => false,
        };
        if !counts || leg.amount.is_zero() {
            continue;
        }
        if leg.role == LegRole::Principal
            && let Some(receipt_amount) = receipt
        {
            total += receipt_amount;
            continue;
        }
        match leg_value_in(book, &leg, currency, secs) {
            Some(value) => total += value,
            None => {
                let code = leg.asset.symbol.to_uppercase();
                if !missing.contains(&code) {
                    missing.push(code);
                }
            }
        }
    }
    (total, missing)
}

/// What a flow moved in its own currency (upper case): the principal side that came in for income and money
/// entering the budget, the one that went out for everything else.
pub fn native_amount(tx: &Transaction, class: FlowClass) -> Option<(Amount, String)> {
    let incoming = matches!(class, FlowClass::Income | FlowClass::BudgetIn);
    tx.legs()
        .into_iter()
        .find(|leg| {
            leg.role == LegRole::Principal
                && !leg.amount.is_zero()
                && leg.amount.is_positive() == incoming
        })
        .map(|leg| (leg.amount.abs(), leg.asset.symbol.to_uppercase()))
}

/// What the income `tx` is worth in `currency` at its own moment; `None` when a side has no rate.
pub fn flow_value_in(book: &RateBook, tx: &Transaction, currency: &str) -> Option<Amount> {
    let (value, missing) = flow_value(book, tx, FlowClass::Income, currency);
    missing.is_empty().then_some(value)
}

/// The flows of one operation: its own, and for a card purchase of a wallet outside the budget the same value
/// coming back into the budget (D19), so what the wallet's top-up took out is not charged twice. A refund gives both
/// negative.
fn flows_of_operation(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    tx: &Transaction,
) -> Vec<Flow> {
    let Some(flow) = payment_flow(books, cal, currency, tx) else {
        return Vec::new();
    };
    if !books
        .crypto_purchases()
        .outside_budget
        .contains(&flow.tx_id)
    {
        return vec![flow];
    }
    let back = Flow {
        class: FlowClass::BudgetIn,
        categories: Vec::new(),
        withheld: Amount::ZERO,
        ..flow.clone()
    };
    vec![flow, back]
}

/// The flow of one operation of mine, counted in the month of its money date;
/// a payment made for a shared event counts for my part of it only.
fn payment_flow(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    tx: &Transaction,
) -> Option<Flow> {
    let class = crate::plan_items::booked_class(books, tx);
    if class == FlowClass::Ignored {
        return None;
    }
    let secs = secs_or_now(&tx.meta().timestamp);
    let (mut value, missing) = flow_value(books.rate_book(), tx, class, currency);
    value = crate::flows_cashback::net_of_cashback(books, tx, class, currency, value);
    if let Some(ratio) = books.shared_ratios().get(&tx.meta().id) {
        value = value * *ratio;
    }
    let date = cal.date_of(secs);
    if books.crypto_purchases().refunds.contains(&tx.meta().id) {
        value = -value;
    }
    let withheld = crate::flows_withheld::withheld_in(tx, class, value);
    Some(Flow {
        date,
        month: month_key(date),
        class,
        value,
        withheld,
        categories: tx.meta().categories.clone(),
        stores: tx.legs().into_iter().map(|leg| leg.store_id).collect(),
        tx_id: tx.meta().id.clone(),
        missing,
    })
}

/// The flows of my own operations paid in `[from, to)`, the card purchases of the crypto module among them (a
/// refund counts negative, in the month it came back, D17).
fn payment_flows(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    from: i64,
    to: i64,
) -> Vec<Flow> {
    books
        .spending_transactions()
        .filter(|tx| {
            let secs = secs_or_now(&tx.meta().timestamp);
            secs >= from && secs < to
        })
        .flat_map(|tx| flows_of_operation(books, cal, currency, tx))
        .collect()
}

/// The spending flow of each card purchase of the crypto module paid in `[from, to)`, valued exactly as the budget's
/// flows are (`payment_flow`: the same rates, net of cashback, a refund negative); a purchase the budget does not count
/// has none. For the drill-down behind a budget figure (D20): the D19 flow that comes back into the budget is not here.
pub fn card_purchase_flows(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    from: i64,
    to: i64,
) -> Vec<Flow> {
    books
        .crypto_purchases()
        .payments
        .iter()
        .filter(|tx| {
            let secs = secs_or_now(&tx.meta().timestamp);
            secs >= from && secs < to
        })
        .filter_map(|tx| payment_flow(books, cal, currency, tx))
        .collect()
}

/// What a card purchase of the crypto module is worth in `currency`, a refund negative, `None` without a rate: the
/// budget's own flow when the budget counts it (the same rates, net of cashback), else what the payment moved and its
/// fee (a business wallet's purchase, outside the household budget). What a list of operations shows and sums for it.
pub fn card_purchase_value(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    tx: &Transaction,
) -> Option<Amount> {
    if let Some(flow) = payment_flow(books, cal, currency, tx) {
        return flow.priced().then_some(flow.value);
    }
    let (value, missing) = flow_value(books.rate_book(), tx, FlowClass::Daily, currency);
    let refund = books.crypto_purchases().refunds.contains(&tx.meta().id);
    missing
        .is_empty()
        .then_some(if refund { -value } else { value })
}

/// One spending flow of mine in the event currency, valued in `currency`.
fn event_flow(
    doc: &VaultDoc,
    book: &RateBook,
    cal: &Calendar,
    currency: &str,
    extra: &SharedExtra,
) -> Flow {
    let (value, missing) = value_in(book, extra, currency);
    let date: NaiveDate = cal.date_of(extra.secs);
    Flow {
        date,
        month: month_key(date),
        class: spending(category_group(doc, &extra.category)),
        value,
        withheld: Amount::ZERO,
        categories: vec![extra.category.clone()],
        stores: Vec::new(),
        tx_id: extra.tag.clone(),
        missing,
    }
}

/// Spending that has no payment of mine behind it: my part of other
/// people's purchases and what I wrote off, over entries the caller already
/// collected (`Books` keeps them, so a request collects them once).
pub(crate) fn extra_flows_from(
    doc: &VaultDoc,
    extras: &[SharedExtra],
    book: &RateBook,
    cal: &Calendar,
    currency: &str,
    from: i64,
    to: i64,
) -> Vec<Flow> {
    extras_between(extras, from, to)
        .map(|extra| event_flow(doc, book, cal, currency, extra))
        .filter(|flow| flow.class != FlowClass::Ignored)
        .collect()
}

/// Classified flows in `[from, to)`, valued in `currency`, over the books of
/// one request: the rates and the shared-event figures are built once and
/// shared.
pub fn flows_between(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    from: i64,
    to: i64,
) -> Vec<Flow> {
    let mut flows = payment_flows(books, cal, currency, from, to);
    flows.extend(extra_flows_from(
        books.doc(),
        books.shared_extras(),
        books.rate_book(),
        cal,
        currency,
        from,
        to,
    ));
    flows
}

/// Places of a month's part of a flow value. Always two: the app rounds money
/// to two places everywhere (`round_places(.., 2)`) and keeps no per-currency
/// places table.
const PART_PLACES: u32 = 2;

/// `value` cut by the shares of a spread, valued once (R7): every part but
/// the last is rounded down, the last gets the residual, so the parts sum to
/// `value` exactly (P7). `None` when the shares carry nothing to cut by.
fn split_by_shares(value: Amount, shares: &[MonthShare]) -> Option<Vec<(String, Amount)>> {
    let total = shares.iter().try_fold(Decimal::ZERO, |sum, share| {
        sum.checked_add(share.amount.into_inner())
    })?;
    let last = shares.len().checked_sub(1)?;
    if total.is_zero() {
        return None;
    }
    let value = value.into_inner();
    let mut given = Decimal::ZERO;
    let mut parts = Vec::with_capacity(shares.len());
    for (index, share) in shares.iter().enumerate() {
        let part = if index == last {
            value.checked_sub(given)?
        } else {
            share_of(value, share.amount.into_inner(), total)?
                .round_dp_with_strategy(PART_PLACES, RoundingStrategy::ToZero)
        };
        given = given.checked_add(part)?;
        parts.push((share.month.clone(), Amount::new(part)));
    }
    Some(parts)
}

/// `value * share / total`; for amounts near the decimal limit the product
/// does not fit, so the quotient is taken first (a little less exact).
fn share_of(value: Decimal, share: Decimal, total: Decimal) -> Option<Decimal> {
    match value.checked_mul(share) {
        Some(product) => product.checked_div(total),
        None => value.checked_div(total)?.checked_mul(share),
    }
}

/// The month an operation without a spread counts in (P3, P4, Q3): the one
/// month of a period inside a month, otherwise the month of the money date.
fn whole_month(tx: &Transaction, money_month: &str) -> String {
    let Some(period) = &tx.meta().period else {
        return money_month.to_string();
    };
    let bounds = (
        NaiveDate::parse_from_str(&period.start, "%Y-%m-%d"),
        NaiveDate::parse_from_str(&period.end, "%Y-%m-%d"),
    );
    match bounds {
        (Ok(start), Ok(end)) if month_key(start) == month_key(end) => month_key(start),
        _ => money_month.to_string(),
    }
}

/// The months `YYYY-MM` an operation counts in under the period reading, oldest first: the months of its spread,
/// otherwise its one month.
pub fn period_months(tx: &Transaction, money_month: &str) -> Vec<String> {
    let mut months: Vec<String> = tx
        .meta()
        .spread
        .iter()
        .flat_map(|spread| spread.shares.iter().map(|share| share.month.clone()))
        .collect();
    if months.is_empty() {
        months.push(whole_month(tx, money_month));
    }
    months.sort();
    months.dedup();
    months
}

/// The flows of one operation under the period reading: one flow per month of
/// its spread, otherwise the one flow counted whole in its month.
fn period_flows_of(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    tx: &Transaction,
) -> Vec<Flow> {
    flows_of_operation(books, cal, currency, tx)
        .into_iter()
        .flat_map(|flow| spread_flow(tx, flow))
        .collect()
}

fn spread_flow(tx: &Transaction, flow: Flow) -> Vec<Flow> {
    let shares = tx.meta().spread.as_ref().map(|spread| &spread.shares);
    let parts = shares.and_then(|shares| split_by_shares(flow.value, shares));
    match parts {
        Some(parts) => {
            let withheld = shares
                .and_then(|shares| split_by_shares(flow.withheld, shares))
                .unwrap_or_default();
            parts
                .into_iter()
                .enumerate()
                .map(|(index, (month, value))| Flow {
                    month,
                    value,
                    withheld: withheld.get(index).map_or(Amount::ZERO, |(_, part)| *part),
                    ..flow.clone()
                })
                .collect()
        }
        None => {
            let month = whole_month(tx, &flow.month);
            vec![Flow { month, ..flow }]
        }
    }
}

/// Whether the month `YYYY-MM` overlaps `[from, to)`.
fn month_overlaps(cal: &Calendar, month: &str, from: i64, to: i64) -> bool {
    let Some(first) = parse_month(month).map(first_of_month) else {
        return false;
    };
    let next = first
        .checked_add_months(Months::new(1))
        .unwrap_or(NaiveDate::MAX);
    cal.start_of(first) < to && cal.start_of(next) > from
}

/// The months a period or spread of `tx` touches, as `YYYY-MM` keys.
fn touched_months(tx: &Transaction) -> Vec<String> {
    let meta = tx.meta();
    let mut months: Vec<String> = meta
        .spread
        .iter()
        .flat_map(|spread| spread.shares.iter().map(|share| share.month.clone()))
        .collect();
    if let Some(period) = &meta.period {
        for bound in [&period.start, &period.end] {
            if let Ok(day) = NaiveDate::parse_from_str(bound, "%Y-%m-%d") {
                months.push(month_key(day));
            }
        }
    }
    months
}

/// Whether `tx` can have a flow in `[from, to)` under the period reading: its
/// money date is inside, or a month it touches overlaps the window. Anything
/// else is skipped before it is valued.
pub(crate) fn may_reach_window(cal: &Calendar, tx: &Transaction, from: i64, to: i64) -> bool {
    let secs = secs_or_now(&tx.meta().timestamp);
    (secs >= from && secs < to)
        || touched_months(tx)
            .iter()
            .any(|month| month_overlaps(cal, month, from, to))
}

/// Whether a month's flow of `tx` belongs to `[from, to)`: an operation
/// without a period by its money date (as `flows_between`); one with a period
/// also when the month it counts in overlaps the window.
fn in_window(cal: &Calendar, tx: &Transaction, flow: &Flow, from: i64, to: i64) -> bool {
    let secs = secs_or_now(&tx.meta().timestamp);
    let paid_inside = secs >= from && secs < to && flow.month == month_key(flow.date);
    if tx.meta().period.is_none() && tx.meta().spread.is_none() {
        return paid_inside;
    }
    paid_inside || month_overlaps(cal, &flow.month, from, to)
}

/// Classified flows of the window read by `basis`. `MoneyDate` is
/// `flows_between`; `Period` counts every operation in the month it is «for»
/// (R2): its spread by shares, a period inside one month whole there, anything
/// else whole in the month of the money date. An operation without a period
/// reads the same in both (R1, R8). The spending of shared events has no
/// period and counts by its date either way.
pub fn flows_for_basis(
    books: &Books<'_>,
    cal: &Calendar,
    currency: &str,
    from: i64,
    to: i64,
    basis: Basis,
) -> Vec<Flow> {
    if basis == Basis::MoneyDate {
        return flows_between(books, cal, currency, from, to);
    }
    let mut flows: Vec<Flow> = books
        .spending_transactions()
        .filter(|tx| may_reach_window(cal, tx, from, to))
        .flat_map(|tx| {
            period_flows_of(books, cal, currency, tx)
                .into_iter()
                .filter(|flow| in_window(cal, tx, flow, from, to))
        })
        .collect();
    flows.extend(extra_flows_from(
        books.doc(),
        books.shared_extras(),
        books.rate_book(),
        cal,
        currency,
        from,
        to,
    ));
    flows
}

#[cfg(test)]
mod split_tests {
    use super::*;

    fn shares(raw: &[(&str, Decimal)]) -> Vec<MonthShare> {
        raw.iter()
            .map(|(month, amount)| MonthShare {
                month: (*month).into(),
                amount: Amount::new(*amount),
            })
            .collect()
    }

    #[test]
    fn a_huge_value_is_split_without_panicking_and_still_sums_up() {
        let parts = split_by_shares(
            Amount::MAX,
            &shares(&[("2026-01", Decimal::from(3)), ("2026-02", Decimal::from(5))]),
        )
        .expect("split");
        let sum = parts.iter().try_fold(Decimal::ZERO, |sum, (_, part)| {
            sum.checked_add(part.into_inner())
        });
        assert_eq!(sum, Some(Decimal::MAX));
    }

    #[test]
    fn shares_that_overflow_give_no_split() {
        let huge = shares(&[("2026-01", Decimal::MAX), ("2026-02", Decimal::MAX)]);
        assert!(split_by_shares(Amount::new(Decimal::ONE), &huge).is_none());
    }
}
