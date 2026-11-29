use super::*;
use crate::model::store::{PropertyCategory, PropertyInfo};
use crate::service::StoreExtras;
use crate::service::test_support::*;

fn flat(vault: &mut Session) -> String {
    vault.set_base_currency("usd");
    crate::usecases::money::stores::create_store_with(
        vault,
        "Rent 502",
        StoreKind::Property,
        "#555",
        "",
        None,
        StoreExtras {
            property: Some(PropertyInfo {
                category: PropertyCategory::Flat,
                currency: "thb".into(),
                ..PropertyInfo::default()
            }),
            ..StoreExtras::default()
        },
    )
    .unwrap()
    .id
}

fn form(price: &str, from: Option<&str>) -> PurchaseForm {
    PurchaseForm {
        price: amount(price),
        currency: "thb".into(),
        date: "2024-03-12".into(),
        from_store_id: from.map(str::to_string),
    }
}

fn linked(vault: &Session, flat: &str) -> Vec<String> {
    vault
        .doc
        .tx_properties
        .iter()
        .filter(|link| link.property_id == flat)
        .map(|link| link.tx_id.clone())
        .collect()
}

fn paid(vault: &Session, flat: &str) -> crate::money::valuation::PropertyPurchase {
    let store = crate::money::tree::find_store(&vault.doc, flat)
        .unwrap()
        .clone();
    let key = vault
        .doc
        .holdings
        .iter()
        .find(|row| row.store_id == flat)
        .unwrap()
        .asset
        .key();
    crate::money::valuation::purchase_of(&vault.books(), &store, &key).unwrap()
}

#[test]
fn a_purchase_without_a_wallet_is_one_linked_operation() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    let id = record_property_purchase(&mut vault, &flat, form("3500000", None)).unwrap();
    assert_eq!(linked(&vault, &flat), vec![id.clone()]);
    assert_eq!(purchase_tx_id(&vault.doc, &flat), Some(id));
    let purchase = paid(&vault, &flat);
    assert_eq!(purchase.unit_price, amount("3500000"));
    assert_eq!(purchase.currency, "thb");
    assert_eq!(purchase.date, "2024-03-12");
    assert!(purchase.from_operation);
    let info = crate::money::tree::find_store(&vault.doc, &flat)
        .unwrap()
        .property
        .clone()
        .unwrap();
    assert_eq!(info.purchase_price, Some(amount("3500000")));
    assert_eq!(info.purchased_at.as_deref(), Some("2024-03-12"));
}

#[test]
fn editing_the_price_edits_the_same_operation_without_a_duplicate() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    let first = record_property_purchase(&mut vault, &flat, form("3500000", None)).unwrap();
    let count = vault.doc.transactions.len();
    let mut edited = form("3200000", None);
    edited.date = "2024-04-01".into();
    let second = record_property_purchase(&mut vault, &flat, edited).unwrap();
    assert_eq!(first, second);
    assert_eq!(vault.doc.transactions.len(), count);
    assert_eq!(linked(&vault, &flat), vec![first]);
    let purchase = paid(&vault, &flat);
    assert_eq!(purchase.unit_price, amount("3200000"));
    assert_eq!(purchase.date, "2024-04-01");
}

#[test]
fn a_purchase_from_a_wallet_takes_the_money_from_it() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    let bank = crate::usecases::money::stores::create_store_with(
        &mut vault,
        "Bank",
        StoreKind::Bank,
        "#111",
        "",
        None,
        StoreExtras::default(),
    )
    .unwrap()
    .id;
    let id = record_property_purchase(&mut vault, &flat, form("1000", Some(&bank))).unwrap();
    let tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id)
        .unwrap();
    assert!(matches!(tx, Transaction::Convert(_)));
    assert_eq!(linked(&vault, &flat), vec![id]);
    assert_eq!(paid(&vault, &flat).unit_price, amount("1000"));
}

#[test]
fn only_a_property_records_a_purchase_and_the_price_is_above_zero() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    assert!(record_property_purchase(&mut vault, &flat, form("0", None)).is_err());
    let cash = vault
        .doc
        .stores
        .iter()
        .find(|row| row.kind == StoreKind::Cash)
        .map(|row| row.id.clone());
    if let Some(cash) = cash {
        assert!(record_property_purchase(&mut vault, &cash, form("10", None)).is_err());
    }
    assert!(vault.doc.transactions.is_empty());
}

#[test]
fn creating_a_property_with_a_price_records_one_linked_purchase() {
    let (_dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    let extras = StoreExtras {
        property: Some(PropertyInfo {
            category: PropertyCategory::Flat,
            currency: "thb".into(),
            purchase_price: Some(amount("3500000")),
            purchased_at: Some("2024-03-12".into()),
            ..PropertyInfo::default()
        }),
        ..StoreExtras::default()
    };
    let store =
        create_property_with_purchase(&mut vault, ("Rent 502", "#555", ""), extras, None).unwrap();
    let id = purchase_tx_id(&vault.doc, &store.id).unwrap();
    assert_eq!(linked(&vault, &store.id), vec![id]);
    assert_eq!(vault.doc.transactions.len(), 1);
    assert_eq!(paid(&vault, &store.id).unit_price, amount("3500000"));
    let again = record_property_purchase(&mut vault, &store.id, form("3500000", None)).unwrap();
    assert_eq!(vault.doc.transactions.len(), 1);
    assert_eq!(linked(&vault, &store.id), vec![again]);
}

#[test]
fn creating_a_property_without_a_price_records_nothing() {
    let (_dir, mut vault) = empty_vault();
    let store = create_property_with_purchase(
        &mut vault,
        ("Plot", "#555", ""),
        StoreExtras {
            property: Some(PropertyInfo::default()),
            ..StoreExtras::default()
        },
        None,
    )
    .unwrap();
    assert_eq!(purchase_tx_id(&vault.doc, &store.id), None);
    assert!(vault.doc.transactions.is_empty());
}

#[test]
fn editing_the_purchase_in_its_operation_card_moves_the_value_basis() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    let id = record_property_purchase(&mut vault, &flat, form("3500000", None)).unwrap();
    let mut tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id)
        .unwrap()
        .clone();
    if let Transaction::Topup(inner) = &mut tx {
        inner.details.unit_price = Some(amount("3000000"));
        inner.meta.timestamp = "2024-05-01T12:00:00Z".into();
    }
    crate::usecases::money::transactions::update_transaction(&mut vault, &id, tx).unwrap();
    let purchase = paid(&vault, &flat);
    assert_eq!(purchase.unit_price, amount("3000000"));
    assert_eq!(purchase.date, "2024-05-01");
    assert_eq!(purchase.tx_id, Some(id.clone()));
    assert_eq!(linked(&vault, &flat), vec![id]);
}

#[test]
fn editing_a_wallet_purchase_moves_the_value_basis() {
    let (_dir, mut vault) = empty_vault();
    let flat = flat(&mut vault);
    let bank = crate::usecases::money::stores::create_store_with(
        &mut vault,
        "Bank",
        StoreKind::Bank,
        "#111",
        "",
        None,
        StoreExtras::default(),
    )
    .unwrap()
    .id;
    let id = record_property_purchase(&mut vault, &flat, form("1000", Some(&bank))).unwrap();
    let mut tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id)
        .unwrap()
        .clone();
    if let Transaction::Convert(inner) = &mut tx {
        inner.from.amount = amount("1200");
    }
    crate::usecases::money::transactions::update_transaction(&mut vault, &id, tx).unwrap();
    assert_eq!(paid(&vault, &flat).unit_price, amount("1200"));
    assert_eq!(paid(&vault, &flat).currency, "thb");
}
