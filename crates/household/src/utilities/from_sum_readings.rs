//! Meter readings derived from paid sums: one month's reading, and the chain of later ones that
//! rests on it when its formula changes. A typed reading always wins and is never touched.

use std::collections::BTreeSet;

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_model::{MeterReading, ReadingSource, UtilityItem};
use kopek_money::books::Books;

use super::from_sum::{FromSumIssue, consumption_for_sum};
use super::items::utility_item;
use super::month::readings_in;
use super::payments::{paid_by_month, payments_by_month};
use super::rates::item_at;
use super::readings::{ReadingInput, ReadingNamer, plan_reading};

/// The month a derived reading is for and what was paid in it.
#[derive(Debug, Clone, Copy)]
pub(super) struct DerivedMonth<'month> {
    pub period: &'month str,
    pub amount: Amount,
    /// The operation's own formula, when it has one.
    pub formula: Option<&'month str>,
    /// The day the reading stands on; `None` = the month's end.
    pub day: Option<u8>,
}

/// A derived reading with what it rests on.
#[derive(Debug, Clone, PartialEq)]
pub(super) struct Derived {
    pub reading: MeterReading,
    pub previous: Amount,
    pub used: Amount,
}

/// The reading of `month` for a one-zone meter, counted from the last reading before the month in
/// `stored`. Writes nothing.
pub(super) fn derive_reading(
    items: &[UtilityItem],
    stored: &[MeterReading],
    item: &UtilityItem,
    month: DerivedMonth<'_>,
    name: ReadingNamer<'_>,
    now: &str,
) -> std::result::Result<Derived, FromSumIssue> {
    let first = calendar::parse_month(month.period).ok_or_else(|| {
        FromSumIssue::Reading(format!("month {}: expected YYYY-MM", month.period))
    })?;
    let previous = readings_in(stored, &item.id, None)
        .into_iter()
        .rfind(|reading| reading.period.as_str() < month.period)
        .ok_or(FromSumIssue::NoPrevious)?;
    let days = Amount::from(calendar::days_in_month(first));
    let used = consumption_for_sum(
        &item_at(item, month.period),
        previous.value,
        month.amount,
        days,
        month.formula,
    )?;
    let mut reading = plan_reading(
        items,
        stored,
        ReadingInput {
            item_id: &item.id,
            value: previous.value + used,
            period: month.period,
            day: month.day,
            zone: None,
            restart: false,
        },
        name,
        now,
    )
    .map_err(|error| FromSumIssue::Reading(error.to_string()))?;
    reading.source = ReadingSource::FromSum;
    Ok(Derived {
        reading,
        previous: previous.value,
        used,
    })
}

/// Whether `stored` holds a typed reading of the one-zone meter in `period`.
pub(super) fn has_typed_in(stored: &[MeterReading], item_id: &str, period: &str) -> bool {
    readings_in(stored, item_id, None)
        .iter()
        .any(|reading| reading.period == period && reading.source == ReadingSource::Typed)
}

/// The derived readings of one-zone meter `item_id` that follow from `period`'s paid sum: that
/// month's and each later derived one chained on it, up to the next typed reading. Each month uses
/// what was paid in it and its operation's `utility_formula`, else the item's formula. `formula_now`
/// stands in for `period`'s operation formula (`Some(None)` = none) before it is stored. The result
/// replaces the stored ones (same ids); nothing is written.
pub fn plan_rederive_from(
    books: &Books<'_>,
    item_id: &str,
    period: &str,
    zone: &str,
    formula_now: Option<Option<&str>>,
    name: ReadingNamer<'_>,
    now: &str,
) -> Result<Vec<MeterReading>> {
    let doc = books.doc();
    let item = utility_item(doc, item_id)?;
    let calendar = Calendar::new(zone);
    let paid = paid_by_month(books, item, &calendar);
    let payments = payments_by_month(books, item, &calendar);
    let readings = readings_in(&doc.meter_readings, item_id, None);
    if has_typed_in(&doc.meter_readings, item_id, period) {
        return Ok(Vec::new());
    }
    let stop = readings
        .iter()
        .find(|reading| reading.period.as_str() > period && reading.source == ReadingSource::Typed)
        .map(|reading| reading.period.clone());
    let chain: BTreeSet<String> = readings
        .iter()
        .filter(|reading| {
            reading.source == ReadingSource::FromSum
                && reading.period.as_str() > period
                && stop.as_ref().is_none_or(|stop| reading.period < *stop)
        })
        .map(|reading| reading.period.clone())
        .chain([period.to_string()])
        .collect();
    let mut working: Vec<MeterReading> = doc
        .meter_readings
        .iter()
        .filter(|reading| {
            !(reading.item_id == item_id
                && reading.zone.is_none()
                && reading.source == ReadingSource::FromSum
                && chain.contains(&reading.period))
        })
        .cloned()
        .collect();
    let mut out = Vec::new();
    for month in &chain {
        let Some(amount) = paid.get(month).copied().filter(|sum| sum.is_positive()) else {
            if month == period {
                return Err(Error::InvalidInput(format!("nothing paid in {month}")));
            }
            break;
        };
        let formula = match formula_now {
            Some(set) if month == period => set.map(str::to_string),
            _ => operation_formula(payments.get(month)),
        };
        let day = readings
            .iter()
            .find(|reading| reading.period == *month && reading.source == ReadingSource::FromSum)
            .and_then(|reading| reading.day);
        let reading = derive_reading(
            &doc.utility_items,
            &working,
            item,
            DerivedMonth {
                period: month,
                amount,
                formula: formula.as_deref(),
                day,
            },
            name,
            now,
        )
        .map_err(|issue| Error::InvalidInput(format!("{month}: {}", issue.text())))?
        .reading;
        working.push(reading.clone());
        out.push(reading);
    }
    Ok(out)
}

/// The formula of the month's payments: the first one that carries its own.
pub(super) fn operation_formula(
    payments: Option<&Vec<kopek_model::Transaction>>,
) -> Option<String> {
    payments?
        .iter()
        .filter_map(|payment| payment.meta().utility_formula.as_deref())
        .map(str::trim)
        .find(|text| !text.is_empty())
        .map(str::to_string)
}
