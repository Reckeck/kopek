//! The product directory's scenarios (purchase-items W2): a name is never taken twice, a merge and an adopted title
//! move the lines in one step, and an operation is saved without a product that is gone.

use crate::ipc_contract::{ProductDraft, UpdateProductInput};
use crate::money::products::{product_detail, suggest_products};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::bulk::{delete_transactions, restore_transactions};
use crate::usecases::money::products::*;
use crate::usecases::money::store_change::undo_store_change;
use crate::usecases::money::transactions::{add_transaction, update_transaction};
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
        discount: None,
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
    .unwrap()
    .product;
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
    let merged = merge_products(&mut vault, &basmati.id, &rice.id).unwrap();
    assert_eq!(merged.product.id, rice.id);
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
fn products_an_operation_naming_a_missing_product_is_saved_free_and_a_title_creates_nothing() {
    let (_dir, mut vault, card) = funded();
    let free = bought(&mut vault, &card, vec![line("Rye", "5", Some("no-such"))]).unwrap();
    assert_eq!(free.meta().items, [line("Rye", "5", None)]);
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

/// Rice and Basmati, bought in two operations: a named line, one with an empty title and a free one beside them.
fn two_products_bought() -> (tempfile::TempDir, Session, String, String) {
    let (dir, mut vault, card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap().id;
    let basmati = create_product(&mut vault, draft("Basmati")).unwrap().id;
    let weighed = PurchaseItem {
        quantity: Some(amount("0.9")),
        ..line("", "5", Some(&basmati))
    };
    bought(
        &mut vault,
        &card,
        vec![
            line("basmati, 1 kg", "6", Some(&basmati)),
            weighed,
            line("Tea", "4", None),
        ],
    )
    .unwrap();
    bought(&mut vault, &card, vec![line("Rice", "7", Some(&rice))]).unwrap();
    (dir, vault, rice, basmati)
}

#[test]
fn products_a_deleted_product_leaves_its_lines_with_a_title_and_undo_restores_them_exactly() {
    let (_dir, mut vault, rice, basmati) = two_products_bought();
    let before = (vault.doc.products.clone(), vault.doc.transactions.clone());
    let token = delete_product(&mut vault, &basmati).unwrap();
    assert_eq!(vault.doc.products.len(), 1);
    assert_eq!(
        lines_of(&vault),
        [
            ("basmati, 1 kg".to_owned(), None),
            ("Basmati".to_owned(), None),
            ("Tea".to_owned(), None),
            ("Rice".to_owned(), Some(rice)),
        ]
    );
    let prices = |transactions: &[Transaction]| {
        transactions
            .iter()
            .flat_map(|tx| tx.meta().items.clone())
            .map(|line| (line.price, line.quantity))
            .collect::<Vec<_>>()
    };
    assert_eq!(prices(&vault.doc.transactions), prices(&before.1));
    undo_store_change(&mut vault, &token).unwrap();
    assert_eq!(
        (vault.doc.products.clone(), vault.doc.transactions.clone()),
        before
    );
    assert!(undo_store_change(&mut vault, &token).is_err(), "once");
    assert!(delete_product(&mut vault, "gone").is_err());
}

#[test]
fn products_undoing_a_merge_gives_each_line_its_own_product_back() {
    let (_dir, mut vault, rice, basmati) = two_products_bought();
    let before = (vault.doc.products.clone(), vault.doc.transactions.clone());
    let merged = merge_products(&mut vault, &basmati, &rice).unwrap();
    assert_ne!(vault.doc.transactions, before.1);
    undo_store_change(&mut vault, &merged.undo_token).unwrap();
    assert_eq!(
        (vault.doc.products.clone(), vault.doc.transactions.clone()),
        before
    );
}

#[test]
fn products_a_delete_is_not_undone_once_the_data_changed() {
    let (_dir, mut vault, _rice, basmati) = two_products_bought();
    let token = delete_product(&mut vault, &basmati).unwrap();
    create_product(&mut vault, draft("Milk")).unwrap();
    assert!(undo_store_change(&mut vault, &token).is_err());
    assert_eq!(vault.doc.products.len(), 2, "the newer product stays");
}

/// The first operation that has lines.
fn first_bought(vault: &Session) -> Transaction {
    let has_lines = |tx: &&Transaction| !tx.meta().items.is_empty();
    let found = vault.doc.transactions.iter().find(has_lines);
    found.cloned().unwrap()
}

#[test]
fn products_a_typed_name_is_linked_on_create_and_on_edit_only() {
    let (_dir, mut vault, card) = funded();
    bought(&mut vault, &card, vec![line("Tea", "4", None)]).unwrap();
    let rice = create_product(&mut vault, draft("Brown rice")).unwrap().id;
    let saved = bought(
        &mut vault,
        &card,
        vec![line("brown  RICE", "5", None), line("Bread", "2", None)],
    )
    .unwrap();
    assert_eq!(saved.meta().items[0].title, "brown  RICE");
    assert_eq!(
        saved.meta().items[0].product_id.as_deref(),
        Some(rice.as_str())
    );
    assert_eq!(saved.meta().items[1].product_id, None);

    // A line stranded before the rule: another save leaves it, its own save links it.
    let old = first_bought(&vault).meta().id.clone();
    let index = vault
        .doc
        .transactions
        .iter()
        .position(|tx| tx.meta().id == old);
    vault.doc.transactions[index.unwrap()].meta_mut().items[0].title = "Brown rice".into();
    bought(&mut vault, &card, vec![line("Brown rice", "5", None)]).unwrap();
    let stranded = first_bought(&vault);
    assert_eq!(stranded.meta().items[0].product_id, None);
    let edited = update_transaction(&mut vault, &old, stranded).unwrap();
    assert_eq!(edited.meta().items[0].product_id, Some(rice));
}

#[test]
fn products_a_new_product_takes_the_free_lines_titled_so() {
    let (_dir, mut vault, card) = funded();
    bought(
        &mut vault,
        &card,
        vec![line("brown  rice", "5", None), line("Rice", "5", None)],
    )
    .unwrap();
    let rice = create_product(&mut vault, draft("Brown rice")).unwrap().id;
    assert_eq!(
        lines_of(&vault),
        [
            ("brown  rice".to_owned(), Some(rice.clone())),
            ("Rice".to_owned(), None)
        ]
    );
    delete_product(&mut vault, &rice).unwrap();
    assert!(
        lines_of(&vault)
            .iter()
            .all(|(_, product)| product.is_none())
    );
}

#[test]
fn products_a_renamed_product_takes_the_free_lines_and_undo_frees_them() {
    let (_dir, mut vault, card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap().id;
    bought(
        &mut vault,
        &card,
        vec![line("Rice", "5", None), line("Bread", "2", None)],
    )
    .unwrap();
    let before = (vault.doc.products.clone(), vault.doc.transactions.clone());
    let change = |name: Option<&str>, archived: Option<bool>| UpdateProductInput {
        id: rice.clone(),
        name: name.map(Into::into),
        archived,
        ..UpdateProductInput::default()
    };
    let renamed = update_product(&mut vault, change(Some("bread"), None)).unwrap();
    assert_eq!(lines_of(&vault)[1].1, Some(rice.clone()));
    undo_store_change(&mut vault, &renamed.undo_token.unwrap()).unwrap();
    assert_eq!(
        (vault.doc.products.clone(), vault.doc.transactions.clone()),
        before
    );

    update_product(&mut vault, change(None, Some(true))).unwrap();
    bought(&mut vault, &card, vec![line("rice", "5", None)]).unwrap();
    assert_eq!(
        lines_of(&vault)[2].1,
        None,
        "an archived product is not typed"
    );
    update_product(&mut vault, change(None, Some(false))).unwrap();
    let detail = product_detail(&vault.doc, &rice).unwrap();
    assert_eq!(detail.purchase_count, 2, "back, it is read by its name");
}

#[test]
fn products_an_operation_restored_after_its_product_was_deleted_can_be_edited() {
    let (_dir, mut vault, _rice, basmati) = two_products_bought();
    let id = first_bought(&vault).meta().id.clone();
    let removed = delete_transactions(&mut vault, std::slice::from_ref(&id)).unwrap();
    delete_product(&mut vault, &basmati).unwrap();
    restore_transactions(&mut vault, removed).unwrap();
    let restored = stored(&vault, &id);
    assert_eq!(
        restored.meta().items[0].product_id.as_deref(),
        Some(basmati.as_str())
    );

    let edited = update_transaction(&mut vault, &id, restored.clone()).unwrap();
    let free = |line: &PurchaseItem| PurchaseItem {
        product_id: None,
        ..line.clone()
    };
    let expected: Vec<_> = restored.meta().items.iter().map(free).collect();
    assert_eq!(edited.meta().items, expected);

    // A product made of that title takes a line whose product is gone, as any free line.
    let kilo = create_product(&mut vault, draft("Basmati, 1 kg"))
        .unwrap()
        .id;
    let relinked = stored(&vault, &id);
    assert_eq!(relinked.meta().items[0].product_id, Some(kilo));
}

fn stored(vault: &Session, id: &str) -> Transaction {
    let mut all = vault.doc.transactions.iter();
    all.find(|tx| tx.meta().id == id).cloned().unwrap()
}

#[test]
fn products_a_form_opened_before_a_merge_is_still_saved() {
    let (_dir, mut vault, rice, basmati) = two_products_bought();
    let mut opened = first_bought(&vault);
    opened.meta_mut().items[2] = line("rice", "4", Some(&basmati));
    let id = opened.meta().id.clone();
    merge_products(&mut vault, &basmati, &rice).unwrap();
    let merged = first_bought(&vault);
    assert_eq!(merged.meta().items[0].product_id, Some(rice.clone()));
    let saved = update_transaction(&mut vault, &id, merged).unwrap();
    assert_eq!(saved.meta().items[0].product_id, Some(rice.clone()));
    // The form still names the merged product: its lines are free, or on the product their title names.
    let saved = update_transaction(&mut vault, &id, opened).unwrap();
    let links: Vec<_> = saved
        .meta()
        .items
        .iter()
        .map(|line| line.product_id.clone())
        .collect();
    assert_eq!(links, [None, None, Some(rice)]);
}

/// Free lines titled `names` in one operation: as an old vault, sync or a restore brings them, past the save's link.
fn stranded(vault: &mut Session, card: &str, names: &[&str]) {
    let items: Vec<_> = names.iter().map(|name| line(name, "5", None)).collect();
    let saved = bought(vault, card, items.clone()).unwrap();
    let mut all = vault.doc.transactions.iter_mut();
    let kept = all.find(|tx| tx.meta().id == saved.meta().id).unwrap();
    kept.meta_mut().items = items;
}

#[test]
fn products_a_name_already_taken_counts_the_lines_titled_so_at_once() {
    let (_dir, mut vault, card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap().id;
    stranded(&mut vault, &card, &["rice"]);
    assert_eq!(create_product(&mut vault, draft(" RICE")).unwrap().id, rice);
    let rows = suggest_products(&vault.doc, "rice", "usd", None, 8);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].product_id, Some(rice));
    assert_eq!(rows[0].purchase_count, 1);
    assert_eq!(rows[0].last_price, Some(amount("5")));
}

#[test]
fn products_an_edit_that_takes_no_lines_gives_no_token_and_two_are_undone_by_the_reverse() {
    let (_dir, mut vault, card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap().id;
    let milk = create_product(&mut vault, draft("Milk")).unwrap().id;
    bought(&mut vault, &card, vec![line("Rice", "5", None)]).unwrap();
    let before = vault.doc.products.clone();
    let token = delete_product(&mut vault, &milk).unwrap();
    undo_store_change(&mut vault, &token).unwrap();
    let mut archive = |id: &str, archived: bool| {
        let input = UpdateProductInput {
            id: id.into(),
            archived: Some(archived),
            ..UpdateProductInput::default()
        };
        assert_eq!(update_product(&mut vault, input).unwrap().undo_token, None);
    };
    archive(&rice, true);
    archive(&milk, true);
    archive(&rice, false);
    archive(&milk, false);
    assert_eq!(vault.doc.products, before);
    let renamed = UpdateProductInput {
        id: rice,
        name: Some("Basmati".into()),
        unit: Some("kg".into()),
        ..UpdateProductInput::default()
    };
    assert_eq!(
        update_product(&mut vault, renamed).unwrap().undo_token,
        None
    );
}

#[test]
fn products_a_rename_and_a_merge_keep_the_lines_read_by_the_old_name() {
    let (_dir, mut vault, card) = funded();
    let rice = create_product(&mut vault, draft("Rice")).unwrap().id;
    let milk = create_product(&mut vault, draft("Milk")).unwrap().id;
    stranded(&mut vault, &card, &["Rice", "Milk"]);
    let renamed = UpdateProductInput {
        id: rice.clone(),
        name: Some("Basmati".into()),
        ..UpdateProductInput::default()
    };
    let token = update_product(&mut vault, renamed).unwrap().undo_token;
    assert!(token.is_some(), "the line of the old name was taken");
    merge_products(&mut vault, &milk, &rice).unwrap();
    let detail = product_detail(&vault.doc, &rice).unwrap();
    assert_eq!(detail.purchase_count, 2);
}

#[test]
fn products_a_failed_save_leaves_the_document_and_the_earlier_undo_as_they_were() {
    let (dir, mut vault, rice, basmati) = two_products_bought();
    let token = delete_product(&mut vault, &basmati).unwrap();
    let before = serde_json::to_value(&vault.doc).unwrap();
    // A folder in the place of the file: the new file cannot be moved there.
    let file = dir.path().join("test.wallet");
    let parked = dir.path().join("parked.wallet");
    std::fs::rename(&file, &parked).unwrap();
    std::fs::create_dir(&file).unwrap();
    assert!(delete_product(&mut vault, &rice).is_err());
    std::fs::remove_dir(&file).unwrap();
    std::fs::rename(&parked, &file).unwrap();
    assert_eq!(serde_json::to_value(&vault.doc).unwrap(), before);
    undo_store_change(&mut vault, &token).unwrap();
    assert_eq!(vault.doc.products.len(), 2);
}
