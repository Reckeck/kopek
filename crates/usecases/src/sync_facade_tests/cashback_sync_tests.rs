//! Two devices of one vault (receipt-tax-cashback T10): one books the cashback of a purchase, the other edits the
//! purchase meanwhile; the merge keeps the link on the income and the purchase edit.

use crate::ipc_contract::CashbackBooking;
use crate::model::store::StoreKind;
use crate::service::test_support::*;
use crate::service::{PeerRef, Session};
use crate::usecases::money::cashback_booking::book_cashback;
use crate::usecases::money::transactions::add_transaction;
use crate::usecases::sync::peer_sync;

fn peer() -> PeerRef {
    PeerRef {
        device_id: "aaaaaaaa-left".into(),
        name: "left".into(),
    }
}

#[test]
fn cashback_sync_merge_keeps_the_link_and_the_purchase_edit() {
    let (dir, mut left) = empty_vault();
    peer_sync::set_device(&mut left, "aaaaaaaa-left");
    let card = store(&mut left, "Card", StoreKind::Bank, None);
    add_transaction(&mut left, income(&card, "100", "top up")).unwrap();
    let purchase = add_transaction(&mut left, payment(&card, "36", "lunch")).unwrap();
    left.persist().unwrap();
    let copy = dir.path().join("copy.wallet");
    std::fs::copy(dir.path().join("test.wallet"), &copy).unwrap();
    let mut right = Session::open(copy, "pw").unwrap();
    peer_sync::set_device(&mut right, "bbbbbbbb-right");

    let booking = CashbackBooking {
        amount: amount("1"),
        asset: usd(),
        store_id: card.clone(),
        arrived: true,
        earliest: None,
        latest: None,
    };
    let income_id = book_cashback(&mut left, &purchase.meta().id, &booking)
        .unwrap()
        .transaction
        .unwrap()
        .meta()
        .id
        .clone();
    let mut edited = purchase.clone();
    edited.meta_mut().comment = "dinner".into();
    crate::usecases::money::transactions::update_transaction(
        &mut right,
        &purchase.meta().id,
        edited,
    )
    .unwrap();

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

    let linked = right
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == income_id)
        .expect("the cashback income reached the other device");
    assert_eq!(
        linked.meta().cashback_for.as_deref(),
        Some(purchase.meta().id.as_str())
    );
    let kept = right
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == purchase.meta().id)
        .unwrap();
    assert_eq!(
        kept.meta().comment,
        "dinner",
        "the purchase edit of this device stays"
    );
    assert_eq!(
        kopek_money::cashback::cashback_of(&right.doc, &purchase.meta().id)
            .confirmed
            .len(),
        1
    );
}
