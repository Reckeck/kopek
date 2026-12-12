//! Planning and agenda: envelopes, reminders and price alerts deleted by the
//! agent, with invented records.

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
