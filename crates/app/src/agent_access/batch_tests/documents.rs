//! Documents, attachments and property valuations removed by the agent, with
//! invented records.

use kopek_model::Valuation;
use serde_json::json;

use super::Harness;
use super::fixtures::amount;

#[test]
fn deleting_a_draft_document_removes_only_it() {
    let harness = Harness::new();
    let client = harness.owner(
        "create_contact",
        json!({ "input": { "name": "Invented Client", "kind": "company", "note": "", "accounts": [] } }),
    );
    let document = harness.owner(
        "create_document",
        json!({ "input": {
            "kind": "invoice",
            "contact_id": client["id"],
            "date": "2026-12-01",
            "currency": "usd",
            "lines": [{ "title": "Invented work", "quantity": "1", "price": "100" }],
        } }),
    );
    let (_, counts) = harness.applied("delete_document", json!({ "id": document["id"] }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 1));
}

#[test]
fn removing_an_attachment_marks_only_it() {
    let harness = Harness::new();
    let (_, payments) = harness.bank_with_payments();
    let link = harness.owner(
        "add_attachment_link",
        json!({ "input": {
            "owner": { "kind": "tx", "id": payments[0] },
            "url": "https://example.invalid/contract",
            "title": "Invented contract",
        } }),
    );
    let (_, counts) = harness.applied(
        "remove_attachment",
        json!({ "input": { "id": link["id"] } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
}

#[test]
fn deleting_a_valuation_removes_only_it() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Flat");
    harness.seed(|vault| {
        vault.transact(|tx| {
            tx.doc_mut().valuations.push(Valuation {
                id: "invented-valuation".into(),
                store_id: bank.clone(),
                asset_key: "property:invented-flat".into(),
                date: "2026-11-01".into(),
                unit_price: amount("100000"),
                currency: "USD".into(),
                note: None,
            });
            Ok(())
        })
    });
    let (_, counts) = harness.applied(
        "property_valuation_delete",
        json!({ "id": "invented-valuation" }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 1));
}
