//! Deleting an archived home: what still holds it is listed, and what belongs to it alone goes with it.

use super::property_purchase::create_property_with_purchase;
use super::stores::{delete_store, store_links};
use crate::error::Error;
use crate::model::store::{PropertyCategory, PropertyInfo, Store, StoreKind};
use crate::model::vault::{TxProperty, Valuation};
use crate::service::test_support::*;
use crate::service::{Session, StoreExtras};
use kopek_money::store_links::LinkKind;

fn home(vault: &mut Session) -> Store {
    vault.set_base_currency("usd");
    let info = PropertyInfo {
        category: PropertyCategory::Flat,
        currency: "thb".into(),
        rented: true,
        ..PropertyInfo::default()
    };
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

fn mortgage(vault: &mut Session, home_id: &str) -> String {
    let mut loan = Store::new("Mortgage", StoreKind::Liability, "#111");
    loan.secured_by = Some(home_id.into());
    let id = loan.id.clone();
    vault.doc.stores.push(loan);
    id
}

#[test]
fn what_holds_a_home_is_listed_and_goes_away_one_by_one() {
    let (_dir, mut vault) = empty_vault();
    let flat = home(&mut vault);
    let loan = mortgage(&mut vault, &flat.id);
    vault.doc.tx_properties = ["t1", "t2"]
        .map(|tx_id| TxProperty {
            tx_id: tx_id.into(),
            property_id: flat.id.clone(),
        })
        .to_vec();
    vault.doc.valuations.push(Valuation {
        id: "val".into(),
        store_id: flat.id.clone(),
        asset_key: "asset".into(),
        date: "2026-01-01".into(),
        unit_price: amount("1"),
        currency: "thb".into(),
        note: None,
    });
    let links = store_links(&vault, &flat.id).unwrap();
    let kinds: Vec<_> = links.iter().map(|link| link.kind).collect();
    assert_eq!(
        kinds,
        [LinkKind::Account, LinkKind::Operation, LinkKind::Operation]
    );
    assert!(matches!(
        delete_store(&mut vault, &flat.id),
        Err(Error::StoreInUse)
    ));
    assert_eq!(
        vault.doc.valuations.len(),
        1,
        "a refused delete removes nothing"
    );

    vault.doc.tx_properties.clear();
    vault.doc.stores.retain(|store| store.id != loan);
    assert!(store_links(&vault, &flat.id).unwrap().is_empty());
    delete_store(&mut vault, &flat.id).unwrap();
    assert!(vault.doc.stores.iter().all(|store| store.id != flat.id));
    assert!(
        vault.doc.valuations.is_empty(),
        "its own valuations go with it"
    );
}

#[test]
fn an_unknown_wallet_has_no_list_to_show() {
    let (_dir, vault) = empty_vault();
    assert!(matches!(
        store_links(&vault, "nope"),
        Err(Error::Missing(_))
    ));
}
