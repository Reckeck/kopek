//! A linked cashback is not income twice (D10): it reduces its purchase, so `classify_flow` ignores it.

use kopek_model::{Category, CategoryGroup, Store, StoreKind, Transaction, VaultDoc};

use super::link::tests::{cashback_income, purchase};
use crate::worth::{FlowClass, classify_flow};

fn doc() -> VaultDoc {
    let mut doc = VaultDoc::default();
    let mut card = Store::new("Card", StoreKind::Bank, "#000");
    card.id = "card".into();
    doc.stores.push(card);
    doc.categories = vec![
        Category::builtin("cashback", CategoryGroup::Income),
        Category::builtin("food", CategoryGroup::Daily),
    ];
    doc
}

fn cashback(id: &str, purchase_id: Option<&str>) -> Transaction {
    let mut tx = cashback_income(id, purchase_id.unwrap_or("none"));
    tx.meta_mut().categories = vec!["cashback".into()];
    tx.meta_mut().cashback_for = purchase_id.map(str::to_string);
    tx
}

#[test]
fn classify_a_linked_cashback_is_ignored_as_income() {
    let mut doc = doc();
    let mut food = purchase("p1");
    food.meta_mut().categories = vec!["food".into()];
    let linked = cashback("c1", Some("p1"));
    doc.transactions = vec![food, linked.clone()];
    assert_eq!(classify_flow(&doc, &linked), FlowClass::Ignored);
}

#[test]
fn classify_an_unlinked_cashback_stays_income() {
    let mut doc = doc();
    let plain = cashback("c1", None);
    doc.transactions = vec![plain.clone()];
    assert_eq!(classify_flow(&doc, &plain), FlowClass::Income);
}

#[test]
fn classify_a_dangling_cashback_stays_income() {
    let mut doc = doc();
    let dangling = cashback("c1", Some("deleted"));
    doc.transactions = vec![dangling.clone()];
    assert_eq!(classify_flow(&doc, &dangling), FlowClass::Income);
}

#[test]
fn classify_a_cashback_of_a_purchase_outside_the_budget_stays_income() {
    let mut doc = doc();
    let mut elsewhere = Store::new("Trading", StoreKind::Crypto, "#000");
    elsewhere.id = "trading".into();
    doc.stores.push(elsewhere);
    let mut food = purchase("p1");
    food.meta_mut().categories = vec!["food".into()];
    if let Transaction::Payment(payment) = &mut food {
        payment.store_id = "trading".into();
    }
    let linked = cashback("c1", Some("p1"));
    doc.transactions = vec![food, linked.clone()];
    assert_eq!(classify_flow(&doc, &linked), FlowClass::Income);
}
