//! A rented home (owner Q100): not an asset — no purchase operation, no value.

use super::*;
use crate::model::store::{PropertyCategory, PropertyInfo};
use crate::service::StoreExtras;
use crate::service::test_support::*;

fn rented(category: PropertyCategory) -> PropertyInfo {
    PropertyInfo {
        category,
        address: "Sukhumvit 11".into(),
        currency: "thb".into(),
        purchase_price: Some(amount("3500000")),
        purchased_at: Some("2024-03-12".into()),
        rented: true,
        ..PropertyInfo::default()
    }
}

fn create(vault: &mut Session, info: PropertyInfo) -> crate::model::store::Store {
    vault.set_base_currency("usd");
    create_property_with_purchase(
        vault,
        ("Flat", "#555", ""),
        StoreExtras {
            property: Some(info),
            ..StoreExtras::default()
        },
        None,
    )
    .unwrap()
}

#[test]
fn a_rented_home_gets_no_purchase_operation_and_no_price() {
    let (_dir, mut vault) = empty_vault();
    let store = create(&mut vault, rented(PropertyCategory::Flat));
    assert!(vault.doc.transactions.is_empty());
    assert_eq!(purchase_tx_id(&vault.doc, &store.id), None);
    let info = store.property.unwrap();
    assert!(info.rented);
    assert_eq!(info.purchase_price, None);
    assert_eq!(info.purchased_at, None);
    assert_eq!(info.revalue, None);
    assert_eq!(info.address, "Sukhumvit 11");
}

#[test]
fn a_rented_home_counts_zero_in_capital() {
    let (_dir, mut vault) = empty_vault();
    let store = create(&mut vault, rented(PropertyCategory::Flat));
    let tree = crate::money::portfolio::store_tree(&vault.books());
    let node = tree.iter().find(|node| node.store.id == store.id).unwrap();
    assert!(node.subtree_usd.is_zero());
    assert!(
        vault
            .doc
            .holdings
            .iter()
            .all(|row| row.store_id != store.id)
    );
}

#[test]
fn a_purchase_is_refused_on_a_rented_home() {
    let (_dir, mut vault) = empty_vault();
    let store = create(&mut vault, rented(PropertyCategory::Flat));
    let form = PurchaseForm {
        price: amount("1000"),
        currency: "thb".into(),
        date: "2024-03-12".into(),
        from_store_id: None,
    };
    assert!(record_property_purchase(&mut vault, &store.id, form).is_err());
    assert!(vault.doc.transactions.is_empty());
}

#[test]
fn only_a_home_can_be_rented() {
    let (_dir, mut vault) = empty_vault();
    let store = create(&mut vault, rented(PropertyCategory::Car));
    let info = store.property.unwrap();
    assert!(!info.rented);
    assert!(purchase_tx_id(&vault.doc, &store.id).is_some());
}

#[test]
fn renting_out_an_owned_home_with_its_purchase_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let owned = PropertyInfo {
        rented: false,
        ..rented(PropertyCategory::Flat)
    };
    let store = create(&mut vault, owned);
    let edit = StoreExtras {
        property: Some(rented(PropertyCategory::Flat)),
        ..StoreExtras::default()
    };
    let result = crate::usecases::money::stores::update_store(
        &mut vault, &store.id, "Flat", "#555", "", edit,
    );
    assert!(result.is_err());
}

#[test]
fn old_records_load_as_owned_and_owned_ones_save_without_the_flag() {
    let old = r#"{"category":"flat","address":"","area":null,"purchased_at":null,"purchase_price":null,"currency":"thb"}"#;
    let info: PropertyInfo = serde_json::from_str(old).unwrap();
    assert!(!info.rented);
    let saved = serde_json::to_string(&info).unwrap();
    assert!(!saved.contains("rented"));
    let rented_json = serde_json::to_string(&rented(PropertyCategory::Flat)).unwrap();
    assert!(rented_json.contains("\"rented\":true"));
}
