//! Planning and agenda: envelopes, goals, calculator scenarios, reminders and
//! price alerts deleted by the agent, with invented records.

use kopek_model::AssetRef;
use serde_json::json;

use super::Harness;

#[test]
fn deleting_an_envelope_removes_only_it() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    let envelope = harness.owner(
        "create_envelope",
        json!({ "input": {
            "store_id": bank,
            "name": "Invented trip",
            "asset": AssetRef::fiat("USD", "US Dollar"),
            "target": null,
            "goal_id": null,
        } }),
    );
    let (_, counts) = harness.applied("delete_envelope", json!({ "id": envelope["id"] }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 1));
}

#[test]
fn deleting_a_reminder_and_a_price_alert_removes_one_record_each() {
    let harness = Harness::new();
    let reminder = harness.owner(
        "create_reminder",
        json!({ "input": { "text": "Invented call", "due_at": "2027-01-15T10:00:00Z" } }),
    );
    let (_, counts) = harness.applied("delete_reminder", json!({ "id": reminder["id"] }));
    assert_eq!(counts.removed, 1);
    let alert = harness.owner(
        "create_price_alert",
        json!({ "input": {
            "asset": { "symbol": "BTC", "name": "Bitcoin", "coingecko_id": "bitcoin", "chain": null, "contract": null },
            "condition": "above",
            "price": "100000",
            "currency": "usd",
            "active": true,
            "repeats": false,
        } }),
    );
    let (_, counts) = harness.applied("delete_price_alert", json!({ "id": alert["id"] }));
    assert_eq!(counts.removed, 1);
}

/// An invented goal on `bank`, maybe built from calculator scenario `scenario`.
fn goal(harness: &Harness, bank: &str, scenario: Option<&str>) -> String {
    let goal = harness.owner(
        "create_goal",
        json!({ "input": {
            "name": "Invented trip",
            "active": true,
            "target_amount": "500",
            "currency": "usd",
            "starts_at": "2026-01-01T00:00:00Z",
            "deadline": "2027-12-31T00:00:00Z",
            "priority": 1,
            "monthly_commitment": null,
            "scope": { "store_ids": [bank], "include_children": true },
            "scenario_id": scenario,
        } }),
    );
    goal["id"].as_str().expect("id").to_string()
}

#[test]
fn deleting_a_goal_takes_its_envelope() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    let goal = goal(&harness, &bank, None);
    harness.owner(
        "create_envelope",
        json!({ "input": {
            "store_id": bank,
            "name": "Invented trip",
            "asset": AssetRef::fiat("USD", "US Dollar"),
            "target": null,
            "goal_id": goal,
        } }),
    );
    let (_, counts) = harness.applied("delete_goal", json!({ "id": goal }));
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 0, 2),
        "the goal and its envelope"
    );
}

#[test]
fn deleting_a_calculator_scenario_unlinks_its_goal() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    let scenario = harness.owner(
        "calc_scenario_save",
        json!({ "draft": {
            "id": null,
            "name": "Invented deposit",
            "input": { "currency": "usd", "start": "2026-12", "initial": "1000", "rate_pct": "10", "term_months": 12 },
            "source": null,
            "prefilled_at": null,
        } }),
    );
    let scenario = scenario["id"].as_str().expect("id").to_string();
    goal(&harness, &bank, Some(&scenario));
    let (_, counts) = harness.applied("calc_scenario_delete", json!({ "id": scenario }));
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 1, 1),
        "the scenario goes, the goal forgets it"
    );
}
