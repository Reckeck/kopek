//! T114: the workflow nodes of planned and in-transit money run on a vault.

use crate::model::store::StoreKind;
use crate::service::Session;
use crate::service::test_support::*;
use crate::workflow::service::records::WorkflowDraft;
use kopek_base::calendar;
use kopek_model::ExpectedState;
use serde_json::json;

fn save(vault: &mut Session, graph: serde_json::Value) -> String {
    let draft = WorkflowDraft {
        name: "T114".into(),
        description: String::new(),
        active: true,
        graph: graph.to_string(),
        react_to_workflows: false,
        max_amount: None,
        max_amount_currency: None,
    };
    crate::usecases::workflow::records::save_workflow(vault, None, draft, calendar::now_secs())
        .unwrap()
        .workflow
        .id
}

fn chain(kind: &str, params: serde_json::Value, wire_amount: bool) -> serde_json::Value {
    let mut edges =
        vec![json!({ "id": "e1", "from": "t", "from_port": "out", "to": "n", "to_port": "in" })];
    if wire_amount {
        edges.push(json!({ "id": "e2", "from": "sum", "from_port": "value", "to": "n", "to_port": "amount" }));
    }
    json!({
        "version": 1,
        "nodes": [
            { "id": "t", "kind": "trigger.manual", "params": {} },
            { "id": "sum", "kind": "data.constant", "params": { "value_type": "money", "number": "5000", "currency": "usd" } },
            { "id": "n", "kind": kind, "params": params },
        ],
        "edges": edges,
    })
}

fn run(vault: &mut Session, id: &str) {
    crate::usecases::workflow::runs::run_workflow_now(vault, id, None, calendar::now_secs(), "UTC")
        .unwrap();
}

#[test]
fn expected_nodes_plan_a_transfer_and_cancel_it() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let pillow = store(&mut vault, "Pillow", StoreKind::Bank, None);
    let plan = save(
        &mut vault,
        chain(
            "action.plan_transfer",
            json!({ "from": { "store": card }, "to": { "store": pillow }, "in_days": "1" }),
            true,
        ),
    );
    run(&mut vault, &plan);
    let item = vault
        .doc
        .expected
        .last()
        .cloned()
        .expect("the transfer is planned");
    assert_eq!(item.amount, amount("5000"));
    assert!(item.reserve);
    assert_eq!(item.state, ExpectedState::Planned);

    let mut cancel = chain("action.update_expected", json!({ "mode": "cancel" }), false);
    cancel["nodes"][1] = json!({ "id": "sum", "kind": "data.constant", "params": { "value_type": "text", "text": item.id } });
    cancel["edges"].as_array_mut().unwrap().push(
        json!({ "id": "e2", "from": "sum", "from_port": "value", "to": "n", "to_port": "item" }),
    );
    let cancel = save(&mut vault, cancel);
    run(&mut vault, &cancel);
    assert_eq!(
        vault.doc.expected.last().unwrap().state,
        ExpectedState::Cancelled
    );
}

#[test]
fn expected_trigger_fires_once_per_overdue_item() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    crate::usecases::planning::expected::create_expected(
        &mut vault,
        crate::ipc_contract::ExpectedInput {
            purchase_tx_id: None,
            kind: kopek_model::ExpectedKind::Refund,
            from: None,
            to_store_id: card.clone(),
            asset: usd(),
            amount: amount("12"),
            earliest: "2026-01-01".into(),
            latest: "2026-01-05".into(),
            state: None,
            reserve: None,
            note: String::new(),
        },
    )
    .unwrap();
    let graph = json!({
        "version": 1,
        "nodes": [
            { "id": "t", "kind": "trigger.expected", "params": { "event": "overdue" } },
            { "id": "n", "kind": "action.update_expected", "params": { "mode": "extend", "days": "30" } },
        ],
        "edges": [
            { "id": "e1", "from": "t", "from_port": "out", "to": "n", "to_port": "in" },
            { "id": "e2", "from": "t", "from_port": "item", "to": "n", "to_port": "item" },
        ],
    });
    save(&mut vault, graph);
    let now = calendar::now_secs();
    crate::usecases::workflow::runs::run_due_workflows(&mut vault, now, "UTC").unwrap();
    assert_eq!(vault.doc.expected[0].latest, "2026-02-04", "extended once");
    crate::usecases::workflow::runs::run_due_workflows(&mut vault, now + 60, "UTC").unwrap();
    assert_eq!(vault.doc.expected[0].latest, "2026-02-04", "not again");
}
