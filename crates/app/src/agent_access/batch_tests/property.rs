//! Property: meters and their readings deleted, past months entered and
//! taken back, the rent moved and its payments relinked by the agent, with an
//! invented flat.

use kopek_household::utilities::{
    BackdateUtilityInput, BackdateUtilityRow, PayUtilityBillInput, PayUtilityLine, RentMoveInput,
    UtilityDraft,
};
use kopek_model::UtilityKind;
use kopek_usecases::usecases::household::{rent_move, utilities};
use serde_json::json;

use super::Harness;
use super::fixtures::amount;

/// An invented flat with an electricity meter and one reading; the meter and
/// the reading ids.
fn flat_with_meter(harness: &Harness) -> (String, String) {
    let flat = harness.owner(
        "create_store",
        json!({ "input": { "name": "Invented Flat", "kind": "property", "color": "#123456", "note": "" } }),
    );
    let meter = harness.owner(
        "create_utility_item",
        json!({ "input": {
            "name": "Invented electricity",
            "active": true,
            "kind": { "metered": { "unit": "kWh", "tariff": "5" } },
            "currency": "usd",
            "property_id": flat["id"],
            "store_id": null,
            "category": "groceries",
        } }),
    );
    let reading = harness.owner(
        "add_meter_reading",
        json!({ "input": { "item_id": meter["id"], "value": "100", "period": "2026-11" } }),
    );
    let id = |value: &serde_json::Value| value["id"].as_str().expect("id").to_string();
    (id(&meter), id(&reading))
}

#[test]
fn deleting_a_reading_removes_only_it() {
    let harness = Harness::new();
    let (_, reading) = flat_with_meter(&harness);
    let (_, counts) = harness.applied("delete_meter_reading", json!({ "id": reading }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 1));
}

#[test]
fn deleting_a_meter_takes_its_readings() {
    let harness = Harness::new();
    let (meter, _) = flat_with_meter(&harness);
    let (_, counts) = harness.applied("delete_utility_item", json!({ "id": meter }));
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 0, 2),
        "the meter and its reading"
    );
}

fn property(harness: &Harness, name: &str) -> String {
    let flat = harness.owner(
        "create_store",
        json!({ "input": { "name": name, "kind": "property", "color": "#123456", "note": "" } }),
    );
    flat["id"].as_str().expect("id").to_string()
}

fn draft(flat: &str, kind: UtilityKind, store_id: Option<String>) -> UtilityDraft {
    UtilityDraft {
        name: "Invented room".into(),
        active: true,
        kind,
        currency: "usd".into(),
        property_id: flat.into(),
        store_id,
        category: "groceries".into(),
    }
}

fn rent(automation_id: Option<String>, contact_id: Option<String>) -> UtilityKind {
    UtilityKind::Housing {
        amount: amount("800"),
        deposit: None,
        due_day: 1,
        automation_id,
        contract_from: Some("2026-01-01".into()),
        contract_to: None,
        remind_days: 30,
        contact_id,
        deposit_settled: true,
    }
}

fn row(period: &str, reading: &str) -> BackdateUtilityRow {
    BackdateUtilityRow {
        period: period.into(),
        reading: Some(amount(reading)),
        zone_readings: Vec::new(),
        amount: None,
    }
}

#[test]
fn back_dating_a_meter_books_its_months_and_the_undo_takes_them_back() {
    let harness = Harness::new();
    let flat = property(&harness, "Invented Flat");
    let bank = harness.bank("Invented Bank");
    let kind = UtilityKind::Metered {
        unit: "kWh".into(),
        tariff: amount("6"),
        formula: None,
        zones: Vec::new(),
    };
    let item =
        harness.seed(|vault| utilities::create_utility_item(vault, draft(&flat, kind, Some(bank))));
    harness.seed(|vault| {
        utilities::add_meter_reading(vault, &item.id, amount("1000"), "2026-01", None, None)
    });
    let input = BackdateUtilityInput {
        item_id: item.id.clone(),
        rows: vec![row("2026-02", "1100"), row("2026-03", "1250")],
        readings_only: false,
        store_id: None,
    };
    let (ids, counts) = harness.applied_body("backdate_utility", |vault| {
        utilities::backdate_utility(vault, input, "UTC").map(|done| {
            let mut ids: Vec<String> = done
                .readings
                .iter()
                .map(|reading| reading.id.clone())
                .collect();
            ids.extend(
                done.payments
                    .iter()
                    .map(|payment| payment.meta().id.clone()),
            );
            json!(ids)
        })
    });
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (4, 0, 0),
        "two readings and two payments"
    );
    let (_, counts) = harness.applied("undo_utility_backdate", json!({ "ids": ids }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 4));
}

#[test]
fn moving_the_rent_ends_the_room_starts_the_next_and_carries_the_automation() {
    let harness = Harness::new();
    let flat = property(&harness, "Invented Flat");
    let bank = harness.bank("Invented Bank");
    let automation = harness.automation(&bank, "800", "2026-01-01T00:00:00Z");
    let room = harness.seed(|vault| {
        utilities::create_utility_item(
            vault,
            draft(&flat, rent(Some(automation), None), Some(bank)),
        )
    });
    let input = RentMoveInput {
        item_id: room.id.clone(),
        move_date: "2026-12-11".into(),
        new_name: "Invented room 2".into(),
        amount: amount("900"),
        due_day: 5,
        deposit: None,
        contract_to: None,
        credit: None,
        credit_formula: None,
    };
    let (_, counts) = harness.applied_body("move_rent", |vault| {
        rent_move::move_rent(vault, &input, "UTC").map(|moved| json!(moved.new.id))
    });
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (1, 2, 0),
        "the new room; the old room ends and the automation follows"
    );
}

#[test]
fn relinking_points_the_rent_payments_at_the_company() {
    let harness = Harness::new();
    let flat = property(&harness, "Invented Flat");
    let bank = harness.bank("Invented Bank");
    let room = harness.seed(|vault| {
        utilities::create_utility_item(vault, draft(&flat, rent(None, None), Some(bank.clone())))
    });
    harness.seed(|vault| {
        utilities::pay_utility_bill(
            vault,
            PayUtilityBillInput {
                property_id: flat.clone(),
                period: "2026-11".into(),
                store_id: bank.clone(),
                timestamp: Some("2026-11-01T12:00:00Z".into()),
                lines: vec![PayUtilityLine {
                    item_id: room.id.clone(),
                    amount: amount("800"),
                    reading: None,
                    reading_day: None,
                    zone_readings: Vec::new(),
                    move_split: None,
                    formula: None,
                }],
            },
            "UTC",
        )
    });
    let company = harness.owner(
        "create_contact",
        json!({ "input": { "name": "Invented Landlord", "kind": "company", "note": "", "accounts": [] } }),
    );
    let company = company["id"].as_str().expect("id").to_string();
    harness.seed(|vault| {
        utilities::update_utility_item(
            vault,
            &room.id,
            draft(&flat, rent(None, Some(company)), Some(bank.clone())),
        )
    });
    let (linked, counts) = harness.applied("relink_rent_payments", json!({ "id": room.id }));
    assert_eq!(linked, json!(1));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
}
