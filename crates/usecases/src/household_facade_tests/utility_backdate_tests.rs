//! Q93b: utilities entered for past months («За прошлые месяцы…»). Each month
//! gets its readings and one payment dated in it; months already paid are
//! skipped, so a second run writes nothing; the undo takes back exactly what
//! the run wrote.

use crate::household::utilities::*;
use crate::model::planning::{UtilityItem, UtilityKind};
use crate::model::store::StoreKind;
use crate::model::transaction::Transaction;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::household::utilities as scenarios;
use pretty_assertions::assert_eq;

fn draft(property_id: &str, kind: UtilityKind, store_id: Option<String>) -> UtilityDraft {
    UtilityDraft {
        name: "Electricity".into(),
        active: true,
        kind,
        currency: "rub".into(),
        property_id: property_id.into(),
        store_id,
        category: "utilities".into(),
    }
}

/// A meter at tariff 6, paid from a bank, read 1000 in January.
fn meter(vault: &mut Session) -> UtilityItem {
    let flat = store(vault, "Flat", StoreKind::Property, None);
    let bank = store(vault, "Bank", StoreKind::Bank, None);
    let kind = UtilityKind::Metered {
        unit: "kWh".into(),
        tariff: amount("6"),
        formula: None,
        zones: Vec::new(),
    };
    let item = scenarios::create_utility_item(vault, draft(&flat, kind, Some(bank))).unwrap();
    scenarios::add_meter_reading(vault, &item.id, amount("1000"), "2026-01", None, None).unwrap();
    item
}

fn row(period: &str, reading: &str) -> BackdateUtilityRow {
    BackdateUtilityRow {
        period: period.into(),
        reading: Some(amount(reading)),
        zone_readings: Vec::new(),
        amount: None,
    }
}

fn input(item_id: &str, readings_only: bool) -> BackdateUtilityInput {
    BackdateUtilityInput {
        item_id: item_id.into(),
        rows: vec![
            row("2026-02", "1100"),
            row("2026-03", "1250"),
            row("2026-04", "1300"),
        ],
        readings_only,
        store_id: None,
    }
}

fn paid(payments: &[Transaction]) -> Vec<(String, String)> {
    payments
        .iter()
        .map(|tx| match tx {
            Transaction::Payment(payment) => (
                payment.meta.timestamp[..7].to_string(),
                payment.amount.to_string(),
            ),
            other => panic!("not a payment: {other:?}"),
        })
        .collect()
}

#[test]
fn past_months_get_a_reading_and_a_payment_each_dated_in_them() {
    let (_dir, mut vault) = empty_vault();
    let item = meter(&mut vault);
    let done = scenarios::backdate_utility(&mut vault, input(&item.id, false), "UTC").unwrap();
    assert_eq!(done.readings.len(), 3);
    assert_eq!(
        paid(&done.payments),
        vec![
            ("2026-02".to_string(), "600".to_string()),
            ("2026-03".to_string(), "900".to_string()),
            ("2026-04".to_string(), "300".to_string()),
        ]
    );
    assert_eq!(vault.doc.transactions.len(), 3);
}

#[test]
fn a_second_run_writes_nothing() {
    let (_dir, mut vault) = empty_vault();
    let item = meter(&mut vault);
    scenarios::backdate_utility(&mut vault, input(&item.id, false), "UTC").unwrap();
    let again = scenarios::backdate_utility(&mut vault, input(&item.id, false), "UTC").unwrap();
    assert_eq!((again.readings.len(), again.payments.len()), (0, 0));
    assert_eq!(vault.doc.transactions.len(), 3);
}

#[test]
fn the_undo_removes_exactly_what_the_run_wrote() {
    let (_dir, mut vault) = empty_vault();
    let item = meter(&mut vault);
    let before = vault.doc.meter_readings.clone();
    let done = scenarios::backdate_utility(&mut vault, input(&item.id, false), "UTC").unwrap();
    let mut ids: Vec<String> = done
        .readings
        .iter()
        .map(|reading| reading.id.clone())
        .collect();
    ids.extend(done.payments.iter().map(|tx| tx.meta().id.clone()));
    scenarios::undo_utility_backdate(&mut vault, &ids).unwrap();
    assert!(vault.doc.transactions.is_empty());
    assert_eq!(vault.doc.meter_readings, before);
}

#[test]
fn readings_only_books_no_operation() {
    let (_dir, mut vault) = empty_vault();
    let item = meter(&mut vault);
    let done = scenarios::backdate_utility(&mut vault, input(&item.id, true), "UTC").unwrap();
    assert_eq!((done.readings.len(), done.payments.len()), (3, 0));
    assert!(vault.doc.transactions.is_empty());
    let again = scenarios::backdate_utility(&mut vault, input(&item.id, true), "UTC").unwrap();
    assert_eq!(again.readings.len(), 0);
}

#[test]
fn a_fixed_bill_takes_the_price_in_force_in_each_month() {
    let (_dir, mut vault) = empty_vault();
    let flat = store(&mut vault, "Flat", StoreKind::Property, None);
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let fixed = |value: &str| UtilityKind::Static {
        amount: amount(value),
    };
    let item =
        scenarios::create_utility_item(&mut vault, draft(&flat, fixed("500"), Some(bank.clone())))
            .unwrap();
    scenarios::update_utility_item_from(
        &mut vault,
        &item.id,
        draft(&flat, fixed("700"), Some(bank)),
        Some("2026-03"),
    )
    .unwrap();
    let blank = |period: &str| BackdateUtilityRow {
        period: period.into(),
        reading: None,
        zone_readings: Vec::new(),
        amount: None,
    };
    let done = scenarios::backdate_utility(
        &mut vault,
        BackdateUtilityInput {
            item_id: item.id.clone(),
            rows: vec![blank("2026-02"), blank("2026-03")],
            readings_only: false,
            store_id: None,
        },
        "UTC",
    )
    .unwrap();
    assert_eq!(
        paid(&done.payments),
        vec![
            ("2026-02".to_string(), "500".to_string()),
            ("2026-03".to_string(), "700".to_string()),
        ]
    );
}

#[test]
fn a_reading_below_the_previous_one_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let item = meter(&mut vault);
    let mut wrong = input(&item.id, false);
    wrong.rows = vec![row("2026-02", "900")];
    assert!(scenarios::backdate_utility(&mut vault, wrong, "UTC").is_err());
    assert!(vault.doc.transactions.is_empty());
}
