//! Property: meters and their readings deleted by the agent, with an invented
//! flat.

use serde_json::json;

use super::Harness;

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
