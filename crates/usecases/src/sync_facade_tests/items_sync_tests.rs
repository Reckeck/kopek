//! Two devices of one vault (purchase-items W1.1): one lists what was bought, the other edits the note of the same
//! purchase meanwhile; the merge keeps both, the lines travel as one field of the meta like the receipt.

use crate::ipc_contract::ProductDraft;
use crate::model::store::StoreKind;
use crate::service::test_support::*;
use crate::service::{PeerRef, Session};
use crate::usecases::money::products::{create_product, delete_product, merge_products};
use crate::usecases::money::store_change::undo_store_change;
use crate::usecases::money::transactions::{add_transaction, update_transaction};
use crate::usecases::sync::peer_sync;
use kopek_model::PurchaseItem;

fn peer() -> PeerRef {
    PeerRef {
        device_id: "aaaaaaaa-left".into(),
        name: "left".into(),
    }
}

#[test]
fn items_sync_merge_keeps_the_lines_and_the_other_edit() {
    let (dir, mut left) = empty_vault();
    peer_sync::set_device(&mut left, "aaaaaaaa-left");
    let card = store(&mut left, "Card", StoreKind::Bank, None);
    add_transaction(&mut left, income(&card, "100", "top up")).unwrap();
    let purchase = add_transaction(&mut left, payment(&card, "36", "market")).unwrap();
    left.persist().unwrap();
    let copy = dir.path().join("copy.wallet");
    std::fs::copy(dir.path().join("test.wallet"), &copy).unwrap();
    let mut right = Session::open(copy, "pw").unwrap();
    peer_sync::set_device(&mut right, "bbbbbbbb-right");

    let lines = vec![PurchaseItem {
        title: "Rice".into(),
        price: amount("20"),
        quantity: None,
        product_id: None,
        discount: Some(amount("2")),
    }];
    let mut listed = purchase.clone();
    listed.meta_mut().items = lines.clone();
    listed.meta_mut().items_discount = Some(amount("1"));
    update_transaction(&mut left, &purchase.meta().id, listed).unwrap();
    let mut noted = purchase.clone();
    noted.meta_mut().comment = "dinner".into();
    update_transaction(&mut right, &purchase.meta().id, noted).unwrap();

    let mine = crate::usecases::sync::read::sync_manifest(&mut left, None).unwrap();
    let theirs = crate::usecases::sync::read::sync_manifest(&mut right, None).unwrap();
    let (left_wants, _) = crate::usecases::sync::read::sync_diff(&right, &theirs, &mine);
    let (_, right_wants) = crate::usecases::sync::read::sync_diff(&left, &mine, &theirs);
    let keys = if left_wants.is_empty() {
        right_wants
    } else {
        left_wants
    };
    let incoming = crate::usecases::sync::read::sync_records(&mut left, &keys).unwrap();
    peer_sync::sync_apply(&mut right, &incoming, &peer()).unwrap();

    let kept = right
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == purchase.meta().id)
        .unwrap();
    assert_eq!(
        kept.meta().items,
        lines,
        "the lines of the other device arrive"
    );
    assert_eq!(
        kept.meta().items_discount,
        Some(amount("1")),
        "the receipt's discount travels with them"
    );
    assert_eq!(kept.meta().comment, "dinner", "this device's edit stays");
}

/// Bring what `from` has to `to`.
fn carry(from: &mut Session, to: &mut Session) {
    let mine = crate::usecases::sync::read::sync_manifest(from, None).unwrap();
    let theirs = crate::usecases::sync::read::sync_manifest(to, None).unwrap();
    let (wanted, _) = crate::usecases::sync::read::sync_diff(to, &theirs, &mine);
    let incoming = crate::usecases::sync::read::sync_records(from, &wanted).unwrap();
    peer_sync::sync_apply(to, &incoming, &peer()).unwrap();
}

/// The directory and the purchases, in an order that does not depend on the device.
fn bought_on(device: &Session) -> serde_json::Value {
    let mut products = device.doc.products.clone();
    products.sort_by(|one, other| one.id.cmp(&other.id));
    let mut lines: Vec<_> = device
        .doc
        .transactions
        .iter()
        .map(|tx| (tx.meta().id.clone(), tx.meta().items.clone()))
        .collect();
    lines.sort_by(|one, other| one.0.cmp(&other.0));
    serde_json::json!([products, lines])
}

#[test]
fn items_sync_a_product_deleted_or_merged_and_its_undo_reach_the_other_device() {
    let (dir, mut left) = empty_vault();
    peer_sync::set_device(&mut left, "aaaaaaaa-left");
    let card = store(&mut left, "Card", StoreKind::Bank, None);
    add_transaction(&mut left, income(&card, "100", "top up")).unwrap();
    let mut made = |name: &str| {
        let draft = ProductDraft {
            name: name.into(),
            ..ProductDraft::default()
        };
        create_product(&mut left, draft).unwrap().id
    };
    let (rice, basmati) = (made("Rice"), made("Basmati"));
    for (id, title) in [(&rice, "a bag"), (&basmati, "")] {
        let mut purchase = payment(&card, "20", "market");
        purchase.meta_mut().items = vec![PurchaseItem {
            title: title.into(),
            price: amount("20"),
            quantity: None,
            product_id: Some(id.clone()),
            discount: None,
        }];
        add_transaction(&mut left, purchase).unwrap();
    }
    left.persist().unwrap();
    let copy = dir.path().join("copy.wallet");
    std::fs::copy(dir.path().join("test.wallet"), &copy).unwrap();
    let mut right = Session::open(copy, "pw").unwrap();
    peer_sync::set_device(&mut right, "bbbbbbbb-right");
    let before = bought_on(&left);
    assert_eq!(bought_on(&right), before);

    let delete: fn(&mut Session, &str, &str) -> String =
        |vault, from, _into| delete_product(vault, from).unwrap();
    let merge: fn(&mut Session, &str, &str) -> String =
        |vault, from, into| merge_products(vault, from, into).unwrap().undo_token;
    for change in [delete, merge] {
        let token = change(&mut left, &basmati, &rice);
        carry(&mut left, &mut right);
        assert_ne!(bought_on(&left), before);
        assert_eq!(bought_on(&right), bought_on(&left), "the change arrives");
        undo_store_change(&mut left, &token).unwrap();
        carry(&mut left, &mut right);
        assert_eq!(bought_on(&left), before);
        assert_eq!(bought_on(&right), before, "its undo arrives");
    }
}
