//! What was paid for an item, by month. Which payments belong to an item is
//! decided in `household::property_links::item_payments`, the same function
//! the property's year counts its bills with.

use std::collections::BTreeMap;

use chrono::NaiveDate;

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::time::secs_or_now;
use kopek_model::{OpPeriod, PeriodKind, Transaction, TxMeta, UtilityItem};
use kopek_money::books::Books;

use crate::property_links::item_payments;

/// The period of a utility payment for `month`: its first to last day.
pub fn month_period(month: NaiveDate) -> OpPeriod {
    let first = calendar::first_of_month(month);
    let last = calendar::next_month(first) - chrono::Duration::days(1);
    OpPeriod {
        kind: PeriodKind::Month,
        start: first.format("%Y-%m-%d").to_string(),
        end: last.format("%Y-%m-%d").to_string(),
    }
}

/// The month (`YYYY-MM`) a utility payment is for: the month its period
/// starts in, else (payments from before periods) the month of its date.
pub fn payment_month(meta: &TxMeta, cal: &Calendar) -> String {
    let from_period = meta
        .period
        .as_ref()
        .and_then(|period| period.start.get(..7))
        .and_then(calendar::parse_month);
    calendar::month_key(from_period.unwrap_or_else(|| cal.date_of(secs_or_now(&meta.timestamp))))
}

/// The item's payments by period, in its currency.
pub(super) fn paid_by_month(
    books: &Books<'_>,
    item: &UtilityItem,
    cal: &Calendar,
) -> BTreeMap<String, Amount> {
    let book = books.rate_book();
    let mut out: BTreeMap<String, Amount> = BTreeMap::new();
    for payment in item_payments(books.doc(), item) {
        let secs = secs_or_now(&payment.meta.timestamp);
        let amount = if payment.asset.symbol.eq_ignore_ascii_case(&item.currency) {
            payment.amount
        } else {
            let usd = payment
                .price
                .price_usd
                .or_else(|| book.price_at(&payment.asset.key(), secs))
                .unwrap_or(Amount::ZERO);
            book.convert(payment.amount * usd, "usd", &item.currency, secs)
                .unwrap_or(Amount::ZERO)
        };
        *out.entry(payment_month(&payment.meta, cal)).or_default() += amount;
    }
    out
}

/// The item's payment transactions by period.
pub(super) fn payments_by_month(
    books: &Books<'_>,
    item: &UtilityItem,
    cal: &Calendar,
) -> BTreeMap<String, Vec<Transaction>> {
    let mut out: BTreeMap<String, Vec<Transaction>> = BTreeMap::new();
    for payment in item_payments(books.doc(), item) {
        out.entry(payment_month(&payment.meta, cal))
            .or_default()
            .push(Transaction::Payment(payment.clone()));
    }
    out
}
