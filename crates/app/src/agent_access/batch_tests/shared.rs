//! Shared events: their participants, items, purchases and settlements taken
//! back or deleted by the agent, with an invented barbecue.

use serde_json::{Value, json};

use super::Harness;
use super::fixtures::income;

/// An invented barbecue: a bank with 1000 USD, a friend (a contact), a guest,
/// two items, my purchase of the first one from the bank.
struct Barbecue {
    bank: String,
    event: String,
    meat: String,
    bread: String,
}

fn barbecue(harness: &Harness) -> Barbecue {
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "1000"));
    let friend = harness.owner(
        "create_contact",
        json!({ "input": { "name": "Invented Friend", "kind": "person", "note": "", "accounts": [] } }),
    );
    let view = harness.owner(
        "create_shared_event",
        json!({ "input": {
            "title": "Invented barbecue",
            "currency": "usd",
            "i_participate": true,
            "participants": [
                { "id": "friend", "contact_id": friend["id"] },
                { "id": "guest", "name": "Invented Guest" },
            ],
        } }),
    );
    let event = view["event"]["id"].as_str().expect("event").to_string();
    let meat = item(harness, &event, "Invented meat");
    let bread = item(harness, &event, "Invented bread");
    harness.owner(
        "add_shared_purchase",
        json!({ "input": { "event_id": event, "purchase": {
            "item_id": meat,
            "buyer": "me",
            "qty": "1",
            "amount": "100",
            "currency": "usd",
            "price_mode": "total",
            "store_id": bank,
        } } }),
    );
    Barbecue {
        bank,
        event,
        meat,
        bread,
    }
}

fn item(harness: &Harness, event: &str, title: &str) -> String {
    let view = harness.owner(
        "add_shared_item",
        json!({ "input": { "event_id": event, "item": { "title": title } } }),
    );
    last_id(&view["event"]["items"])
}

fn last_id(list: &Value) -> String {
    list.as_array()
        .and_then(|items| items.last())
        .and_then(|item| item["id"].as_str())
        .expect("an id")
        .to_string()
}

#[test]
fn deleting_a_purchase_takes_its_payment() {
    let harness = Harness::new();
    let party = barbecue(&harness);
    let purchase = harness.doc().shared_events[0]
        .items
        .iter()
        .find(|item| item.id == party.meat)
        .expect("meat")
        .purchases[0]
        .id
        .clone();
    let (_, counts) = harness.applied(
        "delete_shared_purchase",
        json!({ "input": { "event_id": party.event, "purchase_id": purchase } }),
    );
    assert_eq!(counts.removed, 1, "the payment: {counts:?}");
    assert_eq!(counts.changed, 1, "the event: {counts:?}");
}

#[test]
fn taking_a_settlement_back_takes_its_operation() {
    let harness = Harness::new();
    let party = barbecue(&harness);
    let view = harness.owner(
        "settle_shared",
        json!({ "input": {
            "event_id": party.event,
            "participant_id": "friend",
            "direction": "to_organizer",
            "amount": "10",
            "store_id": party.bank,
        } }),
    );
    let settlement = last_id(&view["event"]["settlements"]);
    let (_, counts) = harness.applied(
        "delete_shared_settlement",
        json!({ "input": { "event_id": party.event, "settlement_id": settlement } }),
    );
    assert_eq!(counts.removed, 1, "the operation: {counts:?}");
    assert_eq!(counts.changed, 1, "the event: {counts:?}");
}

#[test]
fn removing_a_guest_and_an_item_and_deleting_the_event_change_only_the_event() {
    let harness = Harness::new();
    let party = barbecue(&harness);
    let (_, counts) = harness.applied(
        "remove_shared_participant",
        json!({ "input": { "event_id": party.event, "participant_id": "guest" } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
    let (_, counts) = harness.applied(
        "delete_shared_item",
        json!({ "input": { "event_id": party.event, "item_id": party.bread } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
    let (_, counts) = harness.applied("delete_shared_event", json!({ "id": party.event }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 1));
}
