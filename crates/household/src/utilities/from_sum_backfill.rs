//! Readings for the past paid months that have none: chained forward from the nearest earlier
//! reading, and backward from the earliest one for the months before it. A meter with no reading
//! at all needs one starting reading. Planning only; the scenario writes the result.

use std::collections::BTreeSet;

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_model::{MeterReading, ReadingSource, UtilityItem, UtilityKind};
use kopek_money::books::Books;

use super::from_sum::{FromSumIssue, consumption_for_sum};
use super::from_sum_readings::{DerivedMonth, derive_reading, operation_formula};
use super::items::utility_item;
use super::month::{readings_in, zones_of};
use super::payments::{paid_by_month, payments_by_month};
use super::rates::item_at;
use super::readings::{ReadingInput, ReadingNamer, plan_reading};

/// The one reading a meter with none starts from.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BackfillStart {
    /// `YYYY-MM`.
    pub period: String,
    pub value: Amount,
}

/// One past month: what was paid and the reading that would be derived, or why not.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BackfillRow {
    pub period: String,
    pub paid: Amount,
    pub consumption: Option<Amount>,
    pub reading: Option<Amount>,
    pub issue: Option<FromSumIssue>,
}

#[derive(Debug, Clone, PartialEq, Default, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BackfillPlan {
    pub rows: Vec<BackfillRow>,
    /// The meter has no reading and none was given: ask for one starting reading.
    pub needs_start: bool,
}

/// The plan and the readings that carry it out (the starting reading first, when it is used).
#[derive(Debug, Clone, PartialEq)]
pub struct BackfillOutcome {
    pub plan: BackfillPlan,
    pub readings: Vec<MeterReading>,
}

struct Month<'month> {
    paid: Amount,
    formula: Option<String>,
    item: &'month UtilityItem,
    period: String,
}

impl Month<'_> {
    fn used(&self, previous: Amount) -> std::result::Result<Amount, FromSumIssue> {
        let first = calendar::parse_month(&self.period).ok_or(FromSumIssue::NoPrevious)?;
        consumption_for_sum(
            &item_at(self.item, &self.period),
            previous,
            self.paid,
            Amount::from(calendar::days_in_month(first)),
            self.formula.as_deref(),
        )
    }

    /// The month's consumption when only the reading at its end is known.
    fn used_before(&self, end: Amount) -> std::result::Result<Amount, FromSumIssue> {
        let rough = self.used(end)?;
        self.used(end - rough)
    }
}

fn previous_month(period: &str) -> Option<String> {
    let month = calendar::parse_month(period)?;
    Some(calendar::month_key(
        calendar::first_of_month(month) - chrono::Duration::days(1),
    ))
}

/// The readings the paid months without one would get. `start` is used only when the meter has
/// no reading.
pub fn plan_utility_backfill(
    books: &Books<'_>,
    item_id: &str,
    start: Option<&BackfillStart>,
    zone: &str,
    name: ReadingNamer<'_>,
    now: &str,
) -> Result<BackfillOutcome> {
    let doc = books.doc();
    let item = utility_item(doc, item_id)?;
    if !matches!(item.kind, UtilityKind::Metered { .. }) || !zones_of(item).is_empty() {
        return Err(Error::InvalidInput(
            "only a one-rate meter can be derived from sums".into(),
        ));
    }
    let cal = Calendar::new(zone);
    let paid = paid_by_month(books, item, &cal);
    let payments = payments_by_month(books, item, &cal);
    let month_of = |period: &str| Month {
        paid: paid.get(period).copied().unwrap_or(Amount::ZERO),
        formula: operation_formula(payments.get(period)),
        item,
        period: period.to_string(),
    };
    let mut working = readings_in(&doc.meter_readings, item_id, None);
    let candidates: BTreeSet<String> = paid
        .iter()
        .filter(|(period, sum)| {
            sum.is_positive() && !working.iter().any(|reading| &reading.period == *period)
        })
        .map(|(period, _)| period.clone())
        .collect();
    let mut outcome = BackfillOutcome {
        plan: BackfillPlan::default(),
        readings: Vec::new(),
    };
    if candidates.is_empty() {
        return Ok(outcome);
    }
    if working.is_empty() {
        let Some(start) = start else {
            outcome.plan.needs_start = true;
            return Ok(outcome);
        };
        let reading = plan_reading(
            &doc.utility_items,
            &working,
            ReadingInput {
                item_id,
                value: start.value,
                period: &start.period,
                day: None,
                zone: None,
                restart: false,
            },
            name,
            now,
        )?;
        working.push(reading.clone());
        outcome.readings.push(reading);
    }
    let first = working
        .iter()
        .min_by_key(|reading| reading.sort_key())
        .cloned();
    let mut rows = Vec::new();
    let mut remaining: BTreeSet<String> = candidates.clone();
    for period in &candidates {
        if first.as_ref().is_some_and(|first| *period <= first.period) {
            continue;
        }
        let month = month_of(period);
        let row = match derive_reading(
            &doc.utility_items,
            &working,
            item,
            DerivedMonth {
                period,
                amount: month.paid,
                formula: month.formula.as_deref(),
                day: None,
            },
            name,
            now,
        ) {
            Ok(derived) => {
                working.push(derived.reading.clone());
                outcome.readings.push(derived.reading.clone());
                row(
                    &month,
                    Some(derived.used),
                    Some(derived.reading.value),
                    None,
                )
            }
            Err(issue) => row(&month, None, None, Some(issue)),
        };
        remaining.remove(period);
        rows.push(row);
    }
    if let Some(first) = first {
        backward(
            &first,
            &remaining,
            &month_of,
            &mut working,
            &mut outcome,
            &mut rows,
            (name, now, &doc.utility_items),
        )?;
    }
    rows.sort_by(|left, right| left.period.cmp(&right.period));
    outcome.plan.rows = rows;
    Ok(outcome)
}

fn row(
    month: &Month<'_>,
    consumption: Option<Amount>,
    reading: Option<Amount>,
    issue: Option<FromSumIssue>,
) -> BackfillRow {
    BackfillRow {
        period: month.period.clone(),
        paid: month.paid,
        consumption,
        reading,
        issue,
    }
}

/// The months before the earliest reading: each one's reading is the next month's minus the
/// consumption the next month's payment buys. A month that was not paid breaks the chain.
fn backward<'month>(
    first: &MeterReading,
    remaining: &BTreeSet<String>,
    month_of: &dyn Fn(&str) -> Month<'month>,
    working: &mut Vec<MeterReading>,
    outcome: &mut BackfillOutcome,
    rows: &mut Vec<BackfillRow>,
    (name, now, items): (ReadingNamer<'_>, &str, &[UtilityItem]),
) -> Result<()> {
    let Some(lowest) = remaining.first() else {
        return Ok(());
    };
    let mut next = first.period.clone();
    let mut next_reading = first.value;
    let mut broken = false;
    while let Some(period) = previous_month(&next) {
        if period.as_str() < lowest.as_str() {
            break;
        }
        let candidate = remaining.contains(&period);
        let following = month_of(&next);
        let known = if broken || !following.paid.is_positive() {
            Err(FromSumIssue::NoPrevious)
        } else {
            following.used_before(next_reading).and_then(|used| {
                let value = next_reading - used;
                if value.is_negative() {
                    Err(FromSumIssue::Reading(
                        "the reading would go below zero".into(),
                    ))
                } else {
                    Ok(value)
                }
            })
        };
        let month = month_of(&period);
        match known {
            Ok(value) => {
                if candidate {
                    let mut reading = plan_reading(
                        items,
                        working,
                        ReadingInput {
                            item_id: &month.item.id,
                            value,
                            period: &period,
                            day: None,
                            zone: None,
                            restart: false,
                        },
                        name,
                        now,
                    )?;
                    reading.source = ReadingSource::FromSum;
                    working.push(reading.clone());
                    outcome.readings.push(reading);
                    rows.push(row(
                        &month,
                        month.used_before(value).ok(),
                        Some(value),
                        None,
                    ));
                }
                next_reading = value;
            }
            Err(issue) => {
                broken = true;
                if candidate {
                    rows.push(row(&month, None, None, Some(issue)));
                }
            }
        }
        next = period;
    }
    Ok(())
}
