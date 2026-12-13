//! The product directory's scenarios (purchase-items W2): a name is never taken twice, a merge and an adopted title
//! move the lines in one step, and an operation can only name a product that exists.

use crate::ipc_contract::{ProductDraft, UpdateProductInput};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::products::*;
use crate::usecases::money::transactions::add_transaction;
use kopek_model::{PurchaseItem, StoreKind, Transaction};

fn draft(name: &str) -> ProductDraft {
    ProductDraft {
        name: name.into(),
        ..ProductDraft::default()
    }
}

fn line(title: &str, price: &str, product_id: Option<&str>) -> PurchaseItem {
    PurchaseItem {
        title: title.into(),
        price: amount(price),
        quantity: None,
        product_id: product_id.map(Into::into),
    }
}

fn bought(vault: &mut Session, card: &str, items: Vec<PurchaseItem>) -> crate::Result<Transaction> {
    let mut tx = payment(card, "20", "market");
    tx.meta_mut().items = items;
    add_transaction(vault, tx)
}

fn funded() -> (tempfile::TempDir, Session, String) {
    let (dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "500", "top up")).unwrap();
    (dir, vault, card)
}

fn lines_of(vault: &Session) -> Vec<(String, Option<String>)> {
    vault
        .doc
        .transactions
        .iter()
        .flat_map(|tx| tx.meta().items.iter())
        .map(|line| (line.title.clone(), line.product_id.clone()))
        .collect()
}

#[test]
fn products_a_duplicate_name_returns_the_existing_product() {
    let (_dir, mut vault, _card) = funded();
    let rice = create_product(&mut vault, draft("  Brown   rice ")).unwrap();
    assert_eq!(rice.name, "Brown rice");
    let again = create_product(&mut vault, draft("brown RICE")).unwrap();
    assert_eq!(again.id, rice.id);
    assert_eq!(vault.doc.products.len(), 1);
    assert!(create_product(&mut vault, draft("   ")).is_err());
}

#[test]
fn products_a_rename_onto_another_name_is_refused() {
    let (_dir, mut vault, _card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap();
    create_product(&mut vault, draft("Milk")).unwrap();
    let clash = UpdateProductInput {
        id: rice.id.clone(),
        name: Some(" milk".into()),
        ..UpdateProductInput::default()
    };
    assert!(update_product(&mut vault, clash).is_err());
    let renamed = update_product(
        &mut vault,
        UpdateProductInput {
            id: rice.id.clone(),
            name: Some("RICE".into()),
            unit: Some(" kg ".into()),
            archived: Some(true),
            ..UpdateProductInput::default()
        },
    )
    .unwrap();
    assert_eq!(renamed.name, "RICE");
    assert_eq!(renamed.unit.as_deref(), Some("kg"));
    assert!(renamed.archived);
    let bad_category = UpdateProductInput {
        id: rice.id,
        category_id: Some("no-such".into()),
        ..UpdateProductInput::default()
    };
    assert!(update_product(&mut vault, bad_category).is_err());
}

#[test]
fn products_a_merge_moves_every_line_and_removes_the_source() {
    let (_dir, mut vault, card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap();
    let basmati = create_product(&mut vault, draft("Basmati")).unwrap();
    bought(
        &mut vault,
        &card,
        vec![
            line("Basmati", "5", Some(&basmati.id)),
            line("Rice", "5", Some(&rice.id)),
        ],
    )
    .unwrap();
    bought(
        &mut vault,
        &card,
        vec![line("Basmati", "6", Some(&basmati.id))],
    )
    .unwrap();
    let into = merge_products(&mut vault, &basmati.id, &rice.id).unwrap();
    assert_eq!(into.id, rice.id);
    assert_eq!(vault.doc.products.len(), 1);
    assert!(
        lines_of(&vault)
            .iter()
            .all(|(_, product)| product.as_deref() == Some(rice.id.as_str()))
    );
    assert_eq!(lines_of(&vault)[0].0, "Basmati", "titles are kept");
    assert!(merge_products(&mut vault, &rice.id, &rice.id).is_err());
    assert!(merge_products(&mut vault, "gone", &rice.id).is_err());
}

#[test]
fn products_adopting_a_title_links_only_that_exact_title() {
    let (_dir, mut vault, card) = funded();
    bought(
        &mut vault,
        &card,
        vec![line("Bread", "2", None), line("Bread rolls", "3", None)],
    )
    .unwrap();
    bought(&mut vault, &card, vec![line("bread", "2", None)]).unwrap();
    let bread = adopt_title(&mut vault, draft(" BREAD ")).unwrap();
    assert_eq!(bread.name, "BREAD");
    let lines = lines_of(&vault);
    assert_eq!(lines[0].1.as_deref(), Some(bread.id.as_str()));
    assert_eq!(lines[1].1, None, "another title stays free");
    assert_eq!(lines[2].1.as_deref(), Some(bread.id.as_str()));
    // Adopting again joins the existing product and adds nothing.
    let again = adopt_title(&mut vault, draft("bread")).unwrap();
    assert_eq!(again.id, bread.id);
    assert_eq!(vault.doc.products.len(), 1);
}

#[test]
fn products_an_operation_naming_a_missing_product_is_refused_and_a_title_creates_nothing() {
    let (_dir, mut vault, card) = funded();
    let before = vault.doc.transactions.len();
    assert!(bought(&mut vault, &card, vec![line("Rice", "5", Some("no-such"))]).is_err());
    assert_eq!(vault.doc.transactions.len(), before);
    let rice = create_product(&mut vault, draft("Rice")).unwrap();
    let saved = bought(
        &mut vault,
        &card,
        vec![line("Rice", "5", Some(&rice.id)), line("Tea", "4", None)],
    )
    .unwrap();
    assert_eq!(
        saved.meta().items[0].product_id.as_deref(),
        Some(rice.id.as_str())
    );
    assert_eq!(saved.meta().items[1].title, "Tea");
    assert_eq!(
        vault.doc.products.len(),
        1,
        "a typed title makes no product"
    );
}

#[test]
fn products_the_directory_survives_reopening_the_vault() {
    let (dir, mut vault, _card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap();
    let path = dir.path().join("test.wallet");
    drop(vault);
    let reopened = Session::open(path, "pw").unwrap();
    assert_eq!(reopened.doc.products, vec![rice]);
}
