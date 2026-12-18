//! The capital over any period: its value at the end of the day before the period and at its end (or today), and
//! the change between. A past date is valued from that date's balances and rates, as the dashboard's net-worth
//! trend does (`history_series`). Both ends come from that one series, so the change never mixes two valuations
//! (today's capital of `net_worth_now` also counts receivables, payables and crypto snapshots the series has not).

use chrono::{Duration, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_money::books::Books;
use kopek_money::portfolio::history_series;

use crate::overview::pct;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CapitalChange {
    pub currency: String,
    /// The capital at the end of the day before the period.
    pub at_start: Amount,
    /// The capital at the end of the period's last day, or of today when the period runs on.
    pub at_end: Amount,
    pub change: Amount,
    /// The change as a share of `at_start`; `None` when the capital started at zero.
    pub change_pct: Option<Amount>,
}

/// The capital over the days `from..=to` of the user's `zone`, in the base currency.
pub fn capital_change(
    books: &Books<'_>,
    from: NaiveDate,
    to: NaiveDate,
    now: i64,
    zone: &str,
) -> CapitalChange {
    let calendar = Calendar::new(zone);
    let to = to.min(calendar.date_of(now));
    let currency = books.base_and_fx().0.to_owned();
    let history = history_series(books, &currency);
    let value_at_end_of = |date: NaiveDate| -> Amount {
        history
            .iter()
            .rev()
            .find(|point| calendar.date_of(point.ts_ms.div_euclid(1000)) <= date)
            .map_or(Amount::ZERO, |point| point.value_base.round(2))
    };
    let at_start = value_at_end_of(from - Duration::days(1));
    let at_end = value_at_end_of(to);
    let change = at_end - at_start;
    CapitalChange {
        currency,
        at_start,
        at_end,
        change,
        change_pct: (!at_start.is_zero()).then(|| pct(change, at_start)),
    }
}
