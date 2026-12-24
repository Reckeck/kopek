//! The product directory: products made, renamed, merged and adopted from an
//! old title by the agent, over invented purchases with lines.

use kopek_model::PurchaseItem;
use kopek_usecases::ipc_contract::TransactionInput;
use serde_json::json;

use super::Harness;
use super::fixtures::{amount, income, payment};

/// A payment of 10 USD whose one line is `title`, pointing at `product`.
fn purchase(bank: &str, title: &str, product: Option<&str>) -> TransactionInput {
    let mut input = payment(bank, "10", &["groceries"]);
    if let TransactionInput::Payment { common, .. } = &mut input {
        common.items = vec![PurchaseItem {
            title: title.into(),
            price: amount("10"),
            quantity: None,
            product_id: product.map(str::to_owned),
            discount: None,
        }];
    }
    input
}

fn product_id(value: &serde_json::Value) -> String {
    value["id"].as_str().expect("id").to_string()
}

#[test]
fn creating_and_editing_a_product_change_only_the_directory() {
    let harness = Harness::new();
    let (created, counts) = harness.applied(
        "create_product",
        json!({ "input": { "name": "Invented Rice" } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (1, 0, 0));
    let (_, counts) = harness.applied(
        "update_product",
        json!({ "input": { "id": product_id(&created), "name": "Invented Long Rice", "unit": "kg" } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
}

#[test]
fn a_products_name_takes_the_operations_with_free_lines_titled_so() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "1000"));
    harness.booked(&purchase(&bank, "Invented Rice", None));
    harness.booked(&purchase(&bank, "invented  rice", None));
    harness.booked(&purchase(&bank, "Invented Bread", None));
    let (rice, counts) = harness.applied(
        "create_product",
        json!({ "input": { "name": "Invented Rice" } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (1, 2, 0));
    let (renamed, counts) = harness.applied(
        "update_product",
        json!({ "input": { "id": product_id(&rice), "name": "Invented Bread" } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 2, 0));
    assert_eq!(renamed["name"], "Invented Bread");
}

#[test]
fn merging_products_repoints_their_lines_and_removes_one() {
    let harness = Harness::new();
    let rice = product_id(&harness.owner(
        "create_product",
        json!({ "input": { "name": "Invented Rice" } }),
    ));
    let grain = product_id(&harness.owner(
        "create_product",
        json!({ "input": { "name": "Invented Grain" } }),
    ));
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "1000"));
    harness.booked(&purchase(&bank, "Invented Grain", Some(&grain)));
    let (_, counts) = harness.applied(
        "merge_products",
        json!({ "input": { "from": grain, "into": rice } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 1));
}

#[test]
fn deleting_a_product_changes_it_and_only_the_operations_with_its_lines() {
    let harness = Harness::new();
    let rice = product_id(&harness.owner(
        "create_product",
        json!({ "input": { "name": "Invented Rice" } }),
    ));
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "1000"));
    harness.booked(&purchase(&bank, "", Some(&rice)));
    harness.booked(&purchase(&bank, "Invented Rice, 1 kg", Some(&rice)));
    harness.booked(&purchase(&bank, "Invented Bread", None));
    let (_, counts) = harness.applied("delete_product", json!({ "id": rice }));
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 2, 1));
}

#[test]
fn adopting_a_title_makes_a_product_and_points_its_lines_at_it() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "1000"));
    harness.booked(&purchase(&bank, "Invented Bread", None));
    harness.booked(&purchase(&bank, "invented bread", None));
    let (_, counts) = harness.applied(
        "adopt_product_title",
        json!({ "input": { "name": "Invented Bread" } }),
    );
    assert_eq!((counts.added, counts.changed, counts.removed), (1, 2, 0));
}
