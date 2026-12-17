//! Readings derived from paid sums: written by paying, beaten by typed ones, chained when a month's
//! formula changes, and left out of the formula fit.

use crate::household::utilities::*;
use crate::model::planning::{MeterReading, ReadingSource, UtilityItem, UtilityKind};
use crate::model::store::StoreKind;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::household::utilities as scenario;
use crate::usecases::household::utility_meter;
use pretty_assertions::assert_eq;

struct Flat {
    id: String,
    card: String,
    meter: UtilityItem,
}

fn flat(vault: &mut Session) -> Flat {
    let id = store(vault, "Flat", StoreKind::Property, None);
    let card = store(vault, "Card", StoreKind::Bank, None);
    let meter = scenario::create_utility_item(
        vault,
        UtilityDraft {
            name: "Water".into(),
            active: true,
            kind: UtilityKind::Metered {
                unit: "m3".into(),
                tariff: amount("15"),
                formula: None,
                zones: Vec::new(),
            },
            currency: "rub".into(),
            property_id: id.clone(),
            store_id: None,
            category: "utilities".into(),
        },
    )
    .unwrap();
    Flat { id, card, meter }
}

fn read(vault: &mut Session, flat: &Flat, value: &str, period: &str) {
    scenario::add_meter_reading(vault, &flat.meter.id, amount(value), period, Some(1), None)
        .unwrap();
}

fn pay_with(
    vault: &mut Session,
    flat: &Flat,
    period: &str,
    paid: &str,
    reading: Option<&str>,
    formula: Option<&str>,
) {
    scenario::pay_utility_bill(
        vault,
        PayUtilityBillInput {
            property_id: flat.id.clone(),
            period: period.into(),
            store_id: flat.card.clone(),
            timestamp: Some(format!("{period}-28T12:00:00Z")),
            lines: vec![PayUtilityLine {
                item_id: flat.meter.id.clone(),
                amount: amount(paid),
                reading: reading.map(amount),
                reading_day: None,
                zone_readings: Vec::new(),
                move_split: None,
                formula: formula.map(str::to_string),
            }],
        },
        "UTC",
    )
    .unwrap();
}

fn pay(vault: &mut Session, flat: &Flat, period: &str, paid: &str) {
    pay_with(vault, flat, period, paid, None, None);
}

fn reading_of<'vault>(
    vault: &'vault Session,
    flat: &Flat,
    period: &str,
) -> Option<&'vault MeterReading> {
    vault
        .doc
        .meter_readings
        .iter()
        .find(|reading| reading.item_id == flat.meter.id && reading.period == period)
}

#[test]
fn paying_a_sum_writes_a_derived_reading() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-09");
    pay(&mut vault, &flat, "2026-10", "200");
    let derived = reading_of(&vault, &flat, "2026-10").unwrap();
    assert_eq!(derived.value, amount("1113.33"));
    assert_eq!(derived.source, ReadingSource::FromSum);
}

#[test]
fn the_operations_own_formula_is_used_and_kept() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-09");
    pay_with(
        &mut vault,
        &flat,
        "2026-10",
        "250",
        None,
        Some("used * tariff + 50"),
    );
    assert_eq!(
        reading_of(&vault, &flat, "2026-10").unwrap().value,
        amount("1113.33")
    );
    let kept = vault
        .doc
        .transactions
        .iter()
        .filter_map(|tx| tx.meta().utility_formula.clone())
        .collect::<Vec<_>>();
    assert_eq!(kept, vec!["used * tariff + 50".to_string()]);
}

#[test]
fn a_wrong_operation_formula_refuses_the_payment() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-09");
    let result = scenario::pay_utility_bill(
        &mut vault,
        PayUtilityBillInput {
            property_id: flat.id.clone(),
            period: "2026-10".into(),
            store_id: flat.card.clone(),
            timestamp: None,
            lines: vec![PayUtilityLine {
                item_id: flat.meter.id.clone(),
                amount: amount("250"),
                reading: None,
                reading_day: None,
                zone_readings: Vec::new(),
                move_split: None,
                formula: Some("used * nothing".into()),
            }],
        },
        "UTC",
    );
    assert!(result.is_err());
    assert!(vault.doc.transactions.is_empty());
}

#[test]
fn no_earlier_reading_or_a_formula_that_does_not_grow_still_pays_without_a_reading() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    pay(&mut vault, &flat, "2026-09", "200");
    assert!(vault.doc.meter_readings.is_empty());
    read(&mut vault, &flat, "1100", "2026-09");
    pay_with(&mut vault, &flat, "2026-10", "250", None, Some("100"));
    assert!(reading_of(&vault, &flat, "2026-10").is_none());
    assert_eq!(vault.doc.transactions.len(), 2);
}

#[test]
fn a_typed_reading_beats_the_derived_one() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-09");
    pay(&mut vault, &flat, "2026-10", "200");
    scenario::add_meter_reading(
        &mut vault,
        &flat.meter.id,
        amount("1120"),
        "2026-10",
        Some(10),
        None,
    )
    .unwrap();
    let october: Vec<_> = vault
        .doc
        .meter_readings
        .iter()
        .filter(|reading| reading.period == "2026-10")
        .collect();
    assert_eq!(october.len(), 1);
    assert_eq!(october[0].source, ReadingSource::Typed);
    pay(&mut vault, &flat, "2026-10", "300");
    assert_eq!(
        reading_of(&vault, &flat, "2026-10").unwrap().value,
        amount("1120")
    );
}

#[test]
fn a_derived_reading_is_hidden_by_a_typed_one_of_its_month() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-09");
    pay(&mut vault, &flat, "2026-10", "200");
    let mut typed = reading_of(&vault, &flat, "2026-10").unwrap().clone();
    typed.id = "typed".into();
    typed.day = Some(3);
    typed.value = amount("1105");
    typed.source = ReadingSource::Typed;
    vault.doc.meter_readings.push(typed);
    let shown = readings_of(&vault.doc.meter_readings, &flat.meter.id);
    let months = monthly_readings(&vault.doc, &flat.meter.id);
    assert_eq!(shown.len(), 3);
    assert_eq!(months["2026-10"].end, amount("1105"));
    assert!(!months["2026-10"].from_sum);
}

#[test]
fn a_new_formula_for_a_month_moves_the_chain_after_it() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-09");
    pay(&mut vault, &flat, "2026-10", "200");
    pay(&mut vault, &flat, "2026-11", "300");
    assert_eq!(
        reading_of(&vault, &flat, "2026-11").unwrap().value,
        amount("1133.33")
    );
    for tx in &mut vault.doc.transactions {
        if tx
            .meta()
            .period
            .as_ref()
            .is_some_and(|period| period.start == "2026-10-01")
        {
            tx.meta_mut().utility_formula = Some("used * tariff + 50".into());
        }
    }
    let moved =
        utility_meter::rederive_utility_readings(&mut vault, &flat.meter.id, "2026-10", "UTC")
            .unwrap();
    assert_eq!(moved.len(), 2);
    assert_eq!(
        reading_of(&vault, &flat, "2026-10").unwrap().value,
        amount("1110")
    );
    assert_eq!(
        reading_of(&vault, &flat, "2026-11").unwrap().value,
        amount("1130")
    );
    assert_eq!(vault.doc.meter_readings.len(), 3);
}

#[test]
fn the_chain_stops_at_a_typed_reading_and_leaves_it_alone() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-06");
    pay(&mut vault, &flat, "2026-07", "200");
    read(&mut vault, &flat, "1150", "2026-08");
    pay(&mut vault, &flat, "2026-09", "150");
    for tx in &mut vault.doc.transactions {
        if tx
            .meta()
            .period
            .as_ref()
            .is_some_and(|period| period.start == "2026-07-01")
        {
            tx.meta_mut().utility_formula = Some("used * tariff + 50".into());
        }
    }
    let moved =
        utility_meter::rederive_utility_readings(&mut vault, &flat.meter.id, "2026-07", "UTC")
            .unwrap();
    assert_eq!(moved.len(), 1);
    assert_eq!(
        reading_of(&vault, &flat, "2026-08").unwrap().value,
        amount("1150")
    );
    assert_eq!(
        reading_of(&vault, &flat, "2026-09").unwrap().value,
        amount("1160")
    );
}

#[test]
fn the_fit_ignores_months_resting_on_derived_readings() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    read(&mut vault, &flat, "1100", "2026-08");
    pay(&mut vault, &flat, "2026-06", "200");
    pay(&mut vault, &flat, "2026-07", "300");
    let audit = scenario::utility_formula_audit(&vault, &flat.meter.id, "UTC").unwrap();
    assert!(audit.months.is_empty());
    assert!(audit.fits.is_empty());
}
