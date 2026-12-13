//! Two devices of one vault (purchase-items W1.1): one lists what was bought, the other edits the note of the same
//! purchase meanwhile; the merge keeps both, the lines travel as one field of the meta like the receipt.

use crate::model::store::StoreKind;
use crate::service::test_support::*;
use crate::service::{PeerRef, Session};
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
    }];
    let mut listed = purchase.clone();
    listed.meta_mut().items = lines.clone();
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
    assert_eq!(kept.meta().comment, "dinner", "this device's edit stays");
}
