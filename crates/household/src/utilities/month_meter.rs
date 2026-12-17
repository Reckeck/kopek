//! One meter in one month, as the month sheet and the operation card show it: where it stood, what
//! it used, how the reading was obtained, the formula in force, what was paid and whether the
//! formula agrees with it. Read-only; the same function serves both screens.

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_base::utilities_formula;
use kopek_model::{ReadingSource, Transaction, UtilityItem, UtilityKind};
use kopek_money::books::Books;

use super::from_sum::FromSumIssue;
use super::from_sum_readings::{DerivedMonth, derive_reading, operation_formula};
use super::items::utility_item;
use super::month::{MonthReadings, monthly_readings, readings_in, zones_of};
use super::payments::{paid_by_month, payment_month, payments_by_month};
use super::rates::item_at;

/// A paid month's sum against what the formula gives for its consumption.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FormulaMismatch {
    /// `paid − formula_amount`.
    pub amount: Amount,
    /// `amount` to the formula's amount, %, one decimal.
    pub pct: Amount,
}

/// The meter of an item in a month.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UtilityMonthMeter {
    pub item_id: String,
    /// `YYYY-MM`.
    pub period: String,
    pub unit: String,
    pub tariff: Amount,
    /// A multi-rate meter: its readings are per zone and none is derived.
    pub multi_zone: bool,
    pub previous: Option<Amount>,
    pub reading: Option<Amount>,
    pub consumption: Option<Amount>,
    /// `None` = no reading in the month.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub source: Option<ReadingSource>,
    /// The formula in force; `None` = tariff × used.
    pub formula_text: Option<String>,
    /// The operation's own formula, when one of the month's payments has it.
    pub operation_formula: Option<String>,
    /// What the month's payments of the item sum to, in the item's currency.
    pub paid: Amount,
    pub tx_ids: Vec<String>,
    /// What the formula gives for the consumption; only when it rests on typed readings.
    pub formula_amount: Option<Amount>,
    pub mismatch: Option<FormulaMismatch>,
    /// The month is paid, has no reading and none could be derived: why.
    pub from_sum_issue: Option<FromSumIssue>,
}

/// More than a kopeck apart is a mismatch.
fn tolerance() -> Amount {
    Amount::new(rust_decimal::Decimal::new(1, 2))
}

fn month_formula(item: &UtilityItem) -> Option<String> {
    match &item.kind {
        UtilityKind::Metered { formula, .. } => formula
            .as_deref()
            .map(str::trim)
            .filter(|text| !text.is_empty())
            .map(str::to_string),
        _ => None,
    }
}

/// What `text` (else the tariff) bills for `month`.
fn formula_amount(item: &UtilityItem, text: Option<&str>, month: &MonthReadings) -> Option<Amount> {
    let used = month.consumption()?;
    let UtilityKind::Metered { tariff, .. } = &item.kind else {
        return None;
    };
    match text {
        None => Some((used * *tariff).round(2)),
        Some(text) => utilities_formula::evaluate(text, &month.formula_input(*tariff)).ok(),
    }
}

/// The meter of `item_id` in `period` (`YYYY-MM`).
pub fn utility_month_meter(
    books: &Books<'_>,
    item_id: &str,
    period: &str,
    zone: &str,
) -> Result<UtilityMonthMeter> {
    let doc = books.doc();
    let item = utility_item(doc, item_id)?;
    let month = calendar::parse_month(period)
        .ok_or_else(|| Error::InvalidInput(format!("month {period}")))?;
    let period = calendar::month_key(month);
    let priced = item_at(item, &period);
    let UtilityKind::Metered { unit, tariff, .. } = &priced.kind else {
        return Err(Error::InvalidInput(format!(
            "utility {item_id} is not a meter"
        )));
    };
    let multi_zone = !zones_of(item).is_empty();
    let cal = Calendar::new(zone);
    let paid = paid_by_month(books, item, &cal)
        .get(&period)
        .copied()
        .unwrap_or(Amount::ZERO);
    let payments = payments_by_month(books, item, &cal);
    let in_month = payments.get(&period);
    let tx_ids = in_month
        .into_iter()
        .flatten()
        .map(|tx| tx.meta().id.clone())
        .collect();
    let operation = operation_formula(in_month);
    let text = operation.clone().or_else(|| month_formula(&priced));
    let readings = monthly_readings(doc, item_id).remove(&period);
    let source = readings_in(&doc.meter_readings, item_id, None)
        .iter()
        .rfind(|reading| reading.period == period)
        .map(|reading| reading.source)
        .or_else(|| readings.as_ref().map(|_| ReadingSource::Typed));
    let from_sum = readings.as_ref().is_some_and(|month| month.from_sum);
    let formula_amount = readings
        .as_ref()
        .filter(|_| !from_sum)
        .and_then(|month| formula_amount(&priced, text.as_deref(), month));
    let mismatch = formula_amount
        .filter(|billed| paid.is_positive() && billed.is_positive())
        .and_then(|billed| {
            let diff = paid - billed;
            (diff.abs() > tolerance()).then(|| FormulaMismatch {
                amount: diff,
                pct: (diff / billed * Amount::from(100)).round(1),
            })
        });
    let from_sum_issue = (paid.is_positive() && readings.is_none() && !multi_zone)
        .then(|| {
            derive_reading(
                &doc.utility_items,
                &doc.meter_readings,
                item,
                DerivedMonth {
                    period: &period,
                    amount: paid,
                    formula: operation.as_deref(),
                    day: None,
                },
                &|_, _, _| String::new(),
                "",
            )
            .err()
        })
        .flatten();
    Ok(UtilityMonthMeter {
        item_id: item_id.to_string(),
        period,
        unit: unit.clone(),
        tariff: *tariff,
        multi_zone,
        previous: readings.as_ref().and_then(|month| month.start),
        reading: readings.as_ref().map(|month| month.end),
        consumption: readings.as_ref().and_then(MonthReadings::consumption),
        source,
        formula_text: text,
        operation_formula: operation,
        paid,
        tx_ids,
        formula_amount,
        mismatch,
        from_sum_issue,
    })
}

/// The meter behind a utility payment: its item and month. `None` when the operation is not a
/// payment of a meter.
pub fn utility_tx_meter(
    books: &Books<'_>,
    tx_id: &str,
    zone: &str,
) -> Result<Option<UtilityMonthMeter>> {
    let doc = books.doc();
    let Some(Transaction::Payment(payment)) =
        doc.transactions.iter().find(|tx| tx.meta().id == tx_id)
    else {
        return Ok(None);
    };
    let Some(item_id) = payment.meta.utility_item_id.as_deref() else {
        return Ok(None);
    };
    let Some(item) = doc.utility_items.iter().find(|item| item.id == item_id) else {
        return Ok(None);
    };
    if !matches!(item.kind, UtilityKind::Metered { .. }) {
        return Ok(None);
    }
    let period = payment_month(&payment.meta, &Calendar::new(zone));
    utility_month_meter(books, item_id, &period, zone).map(Some)
}

/// Ids of the item's payments of `period`.
pub fn month_payment_ids(
    books: &Books<'_>,
    item_id: &str,
    period: &str,
    zone: &str,
) -> Result<Vec<String>> {
    let item = utility_item(books.doc(), item_id)?;
    Ok(payments_by_month(books, item, &Calendar::new(zone))
        .remove(period)
        .into_iter()
        .flatten()
        .map(|tx| tx.meta().id.clone())
        .collect())
}

/// What a typed reading would give for `amount` in `period`, for the live hint.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UtilityFromSumPreview {
    pub previous: Option<Amount>,
    pub consumption: Option<Amount>,
    pub reading: Option<Amount>,
    pub issue: Option<FromSumIssue>,
}

/// The consumption and reading a paid `amount` would give in `period`; writes nothing.
pub fn preview_utility_from_sum(
    books: &Books<'_>,
    item_id: &str,
    period: &str,
    amount: Amount,
    formula: Option<&str>,
) -> Result<UtilityFromSumPreview> {
    let doc = books.doc();
    let item = utility_item(doc, item_id)?;
    let day = None;
    let derived = derive_reading(
        &doc.utility_items,
        &doc.meter_readings,
        item,
        DerivedMonth {
            period,
            amount,
            formula,
            day,
        },
        &|_, _, _| String::new(),
        "",
    );
    Ok(match derived {
        Ok(derived) => UtilityFromSumPreview {
            previous: Some(derived.previous),
            consumption: Some(derived.used),
            reading: Some(derived.reading.value),
            issue: None,
        },
        Err(issue) => UtilityFromSumPreview {
            previous: None,
            consumption: None,
            reading: None,
            issue: Some(issue),
        },
    })
}
