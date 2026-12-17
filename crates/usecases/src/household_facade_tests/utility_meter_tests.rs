//! The month's meter, the formula of one month's payments, typing over a derived reading and the
//! backfill of past months.

use crate::household::utilities::*;
use crate::model::planning::{ReadingSource, UtilityKind};
use crate::model::store::StoreKind;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::household::utilities as scenario;
use crate::usecases::household::utility_meter as meter_scenario;
use pretty_assertions::assert_eq;

struct Flat {
    id: String,
    card: String,
    item: String,
}

fn flat(vault: &mut Session, tariff: &str) -> Flat {
    let id = store(vault, "Flat", StoreKind::Property, None);
    let card = store(vault, "Card", StoreKind::Bank, None);
    let item = scenario::create_utility_item(
        vault,
        UtilityDraft {
            name: "Water".into(),
            active: true,
            kind: UtilityKind::Metered {
                unit: "m3".into(),
                tariff: amount(tariff),
                formula: None,
                zones: Vec::new(),
            },
            currency: "rub".into(),
            property_id: id.clone(),
            store_id: None,
            category: "utilities".into(),
        },
    )
    .unwrap()
    .id;
    Flat { id, card, item }
}

fn read(vault: &mut Session, flat: &Flat, value: &str, period: &str) {
    scenario::add_meter_reading(vault, &flat.item, amount(value), period, Some(1), None).unwrap();
}

fn pay(vault: &mut Session, flat: &Flat, period: &str, paid: &str, reading: Option<&str>) {
    scenario::pay_utility_bill(
        vault,
        PayUtilityBillInput {
            property_id: flat.id.clone(),
            period: period.into(),
            store_id: flat.card.clone(),
            timestamp: Some(format!("{period}-28T12:00:00Z")),
            lines: vec![PayUtilityLine {
                item_id: flat.item.clone(),
                amount: amount(paid),
                reading: reading.map(amount),
                reading_day: None,
                zone_readings: Vec::new(),
                move_split: None,
                formula: None,
            }],
        },
        "UTC",
    )
    .unwrap();
}

fn month(vault: &Session, flat: &Flat, period: &str) -> UtilityMonthMeter {
    meter_scenario::month_meter(vault, &flat.item, period, "UTC").unwrap()
}

fn reading_value(vault: &Session, flat: &Flat, period: &str) -> String {
    vault
        .doc
        .meter_readings
        .iter()
        .find(|reading| reading.item_id == flat.item && reading.period == period)
        .map(|reading| reading.value.to_string())
        .unwrap_or_default()
}

#[test]
fn a_typed_month_paid_above_its_formula_shows_the_mismatch() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "6");
    read(&mut vault, &flat, "1100", "2026-06");
    pay(&mut vault, &flat, "2026-07", "650", Some("1200"));
    let july = month(&vault, &flat, "2026-07");
    assert_eq!(july.previous, Some(amount("1100")));
    assert_eq!(july.reading, Some(amount("1200")));
    assert_eq!(july.consumption, Some(amount("100")));
    assert_eq!(july.source, Some(ReadingSource::Typed));
    assert_eq!(july.paid, amount("650"));
    assert_eq!(july.formula_amount, Some(amount("600")));
    let mismatch = july.mismatch.unwrap();
    assert_eq!(mismatch.amount, amount("50"));
    assert_eq!(mismatch.pct, amount("8.3"));
    assert_eq!(july.formula_text, None);
    assert_eq!(july.tx_ids.len(), 1);
}

#[test]
fn a_derived_month_has_no_mismatch() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    read(&mut vault, &flat, "1100", "2026-06");
    pay(&mut vault, &flat, "2026-07", "200", None);
    let july = month(&vault, &flat, "2026-07");
    assert_eq!(july.source, Some(ReadingSource::FromSum));
    assert_eq!(july.reading, Some(amount("1113.33")));
    assert_eq!(july.formula_amount, None);
    assert_eq!(july.mismatch, None);
}

#[test]
fn a_paid_month_without_a_reading_says_why() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    pay(&mut vault, &flat, "2026-07", "200", None);
    let july = month(&vault, &flat, "2026-07");
    assert_eq!(july.source, None);
    assert_eq!(july.from_sum_issue, Some(FromSumIssue::NoPrevious));
    let preview =
        meter_scenario::preview_from_sum_hint(&vault, &flat.item, "2026-07", amount("200"), None)
            .unwrap();
    assert_eq!(preview.issue, Some(FromSumIssue::NoPrevious));
    read(&mut vault, &flat, "1100", "2026-06");
    let preview =
        meter_scenario::preview_from_sum_hint(&vault, &flat.item, "2026-07", amount("200"), None)
            .unwrap();
    assert_eq!(preview.reading, Some(amount("1113.33")));
    assert_eq!(preview.consumption, Some(amount("13.33")));
    assert!(
        vault
            .doc
            .meter_readings
            .iter()
            .all(|reading| reading.period != "2026-07")
    );
}

#[test]
fn the_operation_card_reads_the_same_meter() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    read(&mut vault, &flat, "1100", "2026-06");
    pay(&mut vault, &flat, "2026-07", "200", None);
    let july = month(&vault, &flat, "2026-07");
    let from_tx = meter_scenario::tx_meter(&vault, &july.tx_ids[0], "UTC").unwrap();
    assert_eq!(from_tx, Some(july));
    assert_eq!(
        meter_scenario::tx_meter(&vault, "nope", "UTC").unwrap(),
        None
    );
}

#[test]
fn a_formula_for_one_month_moves_its_reading_and_resets() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    read(&mut vault, &flat, "1100", "2026-06");
    pay(&mut vault, &flat, "2026-07", "200", None);
    pay(&mut vault, &flat, "2026-08", "300", None);
    assert!(
        meter_scenario::set_month_formula(&mut vault, &flat.item, "2026-09", Some("used"), "UTC")
            .is_err()
    );
    assert!(
        meter_scenario::set_month_formula(&mut vault, &flat.item, "2026-07", Some("used *"), "UTC")
            .is_err()
    );
    assert_eq!(reading_value(&vault, &flat, "2026-07"), "1113.33");
    let set = meter_scenario::set_month_formula(
        &mut vault,
        &flat.item,
        "2026-07",
        Some("used * tariff + 50"),
        "UTC",
    )
    .unwrap();
    assert_eq!(set.operation_formula.as_deref(), Some("used * tariff + 50"));
    assert_eq!(set.reading, Some(amount("1110")));
    assert_eq!(reading_value(&vault, &flat, "2026-08"), "1130");
    let reset =
        meter_scenario::set_month_formula(&mut vault, &flat.item, "2026-07", None, "UTC").unwrap();
    assert_eq!(reset.operation_formula, None);
    assert_eq!(reading_value(&vault, &flat, "2026-07"), "1113.33");
    assert_eq!(reading_value(&vault, &flat, "2026-08"), "1133.33");
}

#[test]
fn typing_a_reading_counts_the_later_derived_ones_again() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    read(&mut vault, &flat, "1100", "2026-06");
    pay(&mut vault, &flat, "2026-07", "200", None);
    pay(&mut vault, &flat, "2026-08", "300", None);
    scenario::add_meter_reading(
        &mut vault,
        &flat.item,
        amount("1120"),
        "2026-07",
        Some(10),
        None,
    )
    .unwrap();
    meter_scenario::rederive_after_reading(&mut vault, &flat.item, "2026-07", "UTC");
    assert_eq!(reading_value(&vault, &flat, "2026-07"), "1120");
    assert_eq!(reading_value(&vault, &flat, "2026-08"), "1140");
}

#[test]
fn the_backfill_needs_a_start_then_chains_forward() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    pay(&mut vault, &flat, "2026-06", "150", None);
    pay(&mut vault, &flat, "2026-07", "300", None);
    pay(&mut vault, &flat, "2026-08", "450", None);
    let asked = meter_scenario::plan_utility_backfill(&vault, &flat.item, None, "UTC").unwrap();
    assert!(asked.needs_start);
    assert!(asked.rows.is_empty());
    let start = BackfillStart {
        period: "2026-05".into(),
        value: amount("1000"),
    };
    let plan =
        meter_scenario::plan_utility_backfill(&vault, &flat.item, Some(&start), "UTC").unwrap();
    let readings: Vec<_> = plan
        .rows
        .iter()
        .map(|row| row.reading.unwrap().to_string())
        .collect();
    assert_eq!(readings, ["1010", "1030", "1060"]);
    assert!(vault.doc.meter_readings.is_empty());
    meter_scenario::apply_utility_backfill(&mut vault, &flat.item, Some(&start), "UTC").unwrap();
    assert_eq!(vault.doc.meter_readings.len(), 4);
    assert_eq!(
        month(&vault, &flat, "2026-07").source,
        Some(ReadingSource::FromSum)
    );
    assert_eq!(
        month(&vault, &flat, "2026-05").source,
        Some(ReadingSource::Typed)
    );
    let again = meter_scenario::plan_utility_backfill(&vault, &flat.item, None, "UTC").unwrap();
    assert!(again.rows.is_empty());
    assert!(!again.needs_start);
}

#[test]
fn the_backfill_counts_back_from_the_earliest_reading() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    pay(&mut vault, &flat, "2026-06", "150", None);
    pay(&mut vault, &flat, "2026-07", "300", None);
    pay(&mut vault, &flat, "2026-08", "450", None);
    read(&mut vault, &flat, "1060", "2026-08");
    let plan = meter_scenario::plan_utility_backfill(&vault, &flat.item, None, "UTC").unwrap();
    let rows: Vec<_> = plan
        .rows
        .iter()
        .map(|row| {
            (
                row.period.as_str(),
                row.reading.unwrap().to_string(),
                row.consumption.unwrap().to_string(),
            )
        })
        .collect();
    assert_eq!(
        rows,
        [
            ("2026-06", "1010".into(), "10".into()),
            ("2026-07", "1030".into(), "20".into())
        ]
    );
    meter_scenario::apply_utility_backfill(&mut vault, &flat.item, None, "UTC").unwrap();
    assert_eq!(reading_value(&vault, &flat, "2026-06"), "1010");
    assert_eq!(reading_value(&vault, &flat, "2026-07"), "1030");
}

#[test]
fn a_gap_in_the_payments_stops_the_backward_chain() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault, "15");
    pay(&mut vault, &flat, "2026-05", "150", None);
    pay(&mut vault, &flat, "2026-08", "450", None);
    read(&mut vault, &flat, "1060", "2026-08");
    let plan = meter_scenario::plan_utility_backfill(&vault, &flat.item, None, "UTC").unwrap();
    assert_eq!(plan.rows.len(), 1);
    assert_eq!(plan.rows[0].issue, Some(FromSumIssue::NoPrevious));
}
