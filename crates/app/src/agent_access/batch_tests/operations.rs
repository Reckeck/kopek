//! Operations: booking, editing, deleting and the bulk changes, categories,
//! rules and templates, each run as the agent with invented records.

use serde_json::json;

use super::Harness;
use super::fixtures::{add, income, payment, update};

#[test]
fn adding_an_operation_changes_only_operations() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "500"));
    let (_, counts) = harness.applied_body("add_transaction", |vault| {
        add(vault, payment(&bank, "12", &["groceries"])).map(|saved| json!(saved.meta().id))
    });
    assert_eq!((counts.added, counts.changed, counts.removed), (1, 0, 0));
}

#[test]
fn editing_an_operation_changes_that_operation() {
    let harness = Harness::new();
    let (bank, ids) = harness.bank_with_payments();
    let (_, counts) = harness.applied_body("update_transaction", |vault| {
        update(vault, &ids[0], payment(&bank, "15", &["groceries"]))
            .map(|saved| json!(saved.meta().id))
    });
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
}

#[test]
fn deleting_one_operation_removes_it() {
    let harness = Harness::new();
    let (_, ids) = harness.bank_with_payments();
    let (_, counts) = harness.applied("delete_transaction", json!({ "id": ids[0] }));
    assert_eq!(counts.removed, 1);
}

#[test]
fn deleting_operations_in_bulk_removes_them() {
    let harness = Harness::new();
    let (_, ids) = harness.bank_with_payments();
    let (_, counts) = harness.applied("delete_transactions", json!({ "ids": ids }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 2));
}

#[test]
fn recategorizing_dating_and_moving_operations_change_only_them() {
    let harness = Harness::new();
    let (_, ids) = harness.bank_with_payments();
    let other = harness.bank("Invented Second Bank");
    let (_, counts) = harness.applied(
        "set_transaction_categories",
        json!({ "changes": [
            { "id": ids[0], "categories": ["transport"] },
            { "id": ids[1], "categories": ["transport"] },
        ] }),
    );
    assert_eq!(counts.changed, 2);
    let (_, counts) = harness.applied(
        "set_transaction_dates",
        json!({ "changes": [{ "id": ids[0], "timestamp": "2026-11-02T10:00:00Z" }] }),
    );
    assert_eq!(counts.changed, 1);
    let (_, counts) = harness.applied(
        "move_transactions",
        json!({ "changes": [{ "id": ids[1], "store_id": other }] }),
    );
    assert_eq!(counts.changed, 1);
}

#[test]
fn deleting_a_category_reassigns_its_operations_rules_and_limits() {
    let harness = Harness::new();
    harness.owner(
        "create_category",
        json!({ "input": { "key": "invented", "name": "Invented", "group": "daily" } }),
    );
    let (bank, _) = harness.bank_with_payments();
    harness.booked(&payment(&bank, "5", &["invented"]));
    harness.owner(
        "create_categorization_rule",
        json!({ "input": { "pattern": "invented shop", "category": "invented" } }),
    );
    harness.owner(
        "create_budget",
        json!({ "input": { "active": true, "target": { "category": "invented" }, "period": "month", "limit": "100", "currency": "USD" } }),
    );
    let (_, counts) = harness.applied(
        "delete_category",
        json!({ "key": "invented", "reassignTo": "groceries" }),
    );
    assert_eq!(counts.removed, 1, "the category");
    assert!(
        counts.changed >= 3,
        "the operation, the rule, the limit: {counts:?}"
    );
}

#[test]
fn deleting_a_rule_and_a_budget_removes_one_record_each() {
    let harness = Harness::new();
    let rule = harness.owner(
        "create_categorization_rule",
        json!({ "input": { "pattern": "invented", "category": "groceries" } }),
    );
    let (_, counts) = harness.applied("delete_categorization_rule", json!({ "id": rule["id"] }));
    assert_eq!(counts.removed, 1);
    let budget = harness.owner(
        "create_budget",
        json!({ "input": { "active": true, "target": "total", "period": "month", "limit": "100", "currency": "USD" } }),
    );
    let (_, counts) = harness.applied("delete_budget", json!({ "id": budget["id"] }));
    assert_eq!(counts.removed, 1);
}

#[test]
fn deleting_an_operation_template_removes_it() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    let template = harness.owner(
        "create_operation_template",
        json!({ "input": { "name": "Invented coffee", "kind": "expense", "store_id": bank, "amount": "3", "categories": ["groceries"], "comment": "" } }),
    );
    let (_, counts) = harness.applied("delete_operation_template", json!({ "id": template["id"] }));
    assert_eq!(counts.removed, 1);
}

/// A salary of 1000 USD on a card with 200 sent to a deposit and the rest
/// left on the card; the salary's id.
fn distributed_salary(harness: &Harness) -> String {
    use kopek_model::{DistKind, DistTarget, DistributionRow};
    let card = harness.bank("Invented Card");
    let deposit = harness.bank("Invented Deposit");
    let salary = harness.booked(&income(&card, "1000"));
    let rows = [
        DistributionRow {
            kind: DistKind::Sum {
                amount: super::fixtures::amount("200"),
            },
            target: DistTarget::Store { id: deposit },
        },
        DistributionRow {
            kind: DistKind::Remainder,
            target: DistTarget::None,
        },
    ];
    harness.seed(|vault| {
        kopek_usecases::usecases::planning::distribution::apply_distribution(vault, &salary, &rows)
    });
    salary
}

#[test]
fn undoing_a_distribution_takes_its_transfer_back() {
    let harness = Harness::new();
    let salary = distributed_salary(&harness);
    let (_, counts) = harness.applied_body("undo_distribution", |vault| {
        kopek_usecases::usecases::planning::distribution::remove_distribution(vault, &salary)
            .map(|()| json!(null))
    });
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 1, 1),
        "the transfer goes, the salary forgets its distribution"
    );
}

#[test]
fn dropping_a_planned_part_cancels_it_and_keeps_the_money_on_the_card() {
    let harness = Harness::new();
    let salary = distributed_salary(&harness);
    let planned = harness.seed(|vault| {
        kopek_usecases::usecases::planning::distribution_plan::plan_distribution_part(
            vault,
            kopek_usecases::ipc_contract::PlanDistributionPartInput {
                income_id: salary.clone(),
                part: 0,
                date: "2026-12-20".into(),
            },
        )
    });
    let (_, counts) = harness.applied("drop_distribution_part", json!({ "id": planned.id }));
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 2, 0),
        "the salary's parts and the planned item"
    );
}
