//! The meter readings derived from paid sums, as scenarios: the month's meter, the live hint, the
//! formula of one month's operation, and the backfill of past months.

use crate::Amount;
use crate::error::{Error, Result};
use crate::household::utilities::{
    BackfillOutcome, BackfillPlan, BackfillStart, UtilityFromSumPreview, UtilityMonthMeter,
    month_payment_ids, plan_rederive_from, plan_utility_backfill as plan_backfill,
    preview_utility_from_sum as preview_from_sum, readings_of, utility_item, utility_month_meter,
    utility_tx_meter,
};
use crate::model::planning::{MeterReading, ReadingSource, UtilityKind};
use crate::model::vault::now_iso;
use crate::service::Session;
use crate::sync::sync_ids::reading_id;

use super::utilities::store_reading;

/// The meter of an item in a month.
pub fn month_meter(
    vault: &Session,
    item_id: &str,
    period: &str,
    zone: &str,
) -> Result<UtilityMonthMeter> {
    utility_month_meter(&vault.books(), item_id, period, zone)
}

/// The meter behind a utility payment; `None` when it is not a payment of a meter.
pub fn tx_meter(vault: &Session, tx_id: &str, zone: &str) -> Result<Option<UtilityMonthMeter>> {
    utility_tx_meter(&vault.books(), tx_id, zone)
}

/// What a paid sum would give in a month; nothing is written.
pub fn preview_from_sum_hint(
    vault: &Session,
    item_id: &str,
    period: &str,
    amount: Amount,
    formula: Option<&str>,
) -> Result<UtilityFromSumPreview> {
    preview_from_sum(&vault.books(), item_id, period, amount, formula)
}

/// Recompute `period`'s reading derived from its paid sum, and every later derived reading chained
/// on it, after the month's operation formula changed. Typed readings stay as they are.
pub fn rederive_utility_readings(
    vault: &mut Session,
    item_id: &str,
    period: &str,
    zone: &str,
) -> Result<Vec<MeterReading>> {
    let readings = plan_rederive_from(
        &vault.books(),
        item_id,
        period,
        zone,
        None,
        &reading_id,
        &now_iso(),
    )?;
    write_readings(vault, readings)
}

fn write_readings(vault: &mut Session, readings: Vec<MeterReading>) -> Result<Vec<MeterReading>> {
    vault.transact(|tx| {
        for reading in &readings {
            store_reading(tx, reading.clone())?;
        }
        Ok(readings)
    })
}

/// After a typed reading in `period`: the derived readings that follow it rest on a new base, so
/// they are counted again. Best effort: a month that cannot be derived keeps its reading.
pub fn rederive_after_reading(vault: &mut Session, item_id: &str, period: &str, zone: &str) {
    let readings = readings_of(&vault.doc.meter_readings, item_id);
    let next_typed = readings
        .iter()
        .find(|reading| reading.period.as_str() > period && reading.source == ReadingSource::Typed)
        .map(|reading| reading.period.clone());
    let first_derived = readings.iter().find(|reading| {
        reading.source == ReadingSource::FromSum
            && reading.zone.is_none()
            && reading.period.as_str() > period
            && next_typed
                .as_ref()
                .is_none_or(|stop| reading.period < *stop)
    });
    if let Some(first) = first_derived {
        let _ = rederive_utility_readings(vault, item_id, &first.period.clone(), zone);
    }
}

/// Set (or, with `None`, reset) the bill formula of the item's payments in a paid month, and count
/// that month's derived reading and the chain after it again. One commit; nothing changes when the
/// formula is wrong or the month is not paid.
pub fn set_month_formula(
    vault: &mut Session,
    item_id: &str,
    period: &str,
    formula: Option<&str>,
    zone: &str,
) -> Result<UtilityMonthMeter> {
    let formula = formula.map(str::trim).filter(|text| !text.is_empty());
    let item = utility_item(&vault.doc, item_id)?;
    if !matches!(item.kind, UtilityKind::Metered { .. }) {
        return Err(Error::InvalidInput(format!(
            "utility {item_id} is not a meter"
        )));
    }
    if let Some(text) = formula {
        kopek_base::utilities_formula::check(text, &crate::household::utilities::zones_of(item))
            .map_err(|issue| Error::InvalidInput(issue.text_en))?;
    }
    let ids = month_payment_ids(&vault.books(), item_id, period, zone)?;
    if ids.is_empty() {
        return Err(Error::InvalidInput(format!(
            "nothing is paid for {item_id} in {period}: send the formula with the payment"
        )));
    }
    let readings = plan_rederive_from(
        &vault.books(),
        item_id,
        period,
        zone,
        Some(formula),
        &reading_id,
        &now_iso(),
    )?;
    vault.transact(|tx| {
        for id in &ids {
            if let Some(payment) = tx
                .doc_mut()
                .transactions
                .iter_mut()
                .find(|payment| payment.meta().id == *id)
            {
                payment.meta_mut().utility_formula = formula.map(str::to_string);
            }
        }
        for reading in readings {
            store_reading(tx, reading)?;
        }
        tx.touch();
        Ok(())
    })?;
    month_meter(vault, item_id, period, zone)
}

/// The readings the paid months without one would get; nothing is written.
pub fn plan_utility_backfill(
    vault: &Session,
    item_id: &str,
    start: Option<&BackfillStart>,
    zone: &str,
) -> Result<BackfillPlan> {
    backfill_outcome(vault, item_id, start, zone).map(|outcome| outcome.plan)
}

/// Write the readings of [`plan_utility_backfill`] as derived ones, in one commit.
pub fn apply_utility_backfill(
    vault: &mut Session,
    item_id: &str,
    start: Option<&BackfillStart>,
    zone: &str,
) -> Result<BackfillPlan> {
    let outcome = backfill_outcome(vault, item_id, start, zone)?;
    if !outcome.readings.is_empty() {
        write_readings(vault, outcome.readings)?;
    }
    Ok(outcome.plan)
}

fn backfill_outcome(
    vault: &Session,
    item_id: &str,
    start: Option<&BackfillStart>,
    zone: &str,
) -> Result<BackfillOutcome> {
    plan_backfill(
        &vault.books(),
        item_id,
        start,
        zone,
        &reading_id,
        &now_iso(),
    )
}
