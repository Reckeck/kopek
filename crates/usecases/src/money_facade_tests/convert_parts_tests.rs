//! Q125: an exchange whose received sum is split across several wallets in one operation (RUB card → 20 000 ฿ on a
//! bank account + 6 000 ฿ in cash). The total carries the rate; each wallet gets its own part.

use crate::model::store::{AssetRef, StoreKind, StoreScope};
use crate::model::transaction::{AccountRef, ConvertSide, ConvertTx, PriceStamp, Transaction};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::transactions::{add_transaction, transactions, update_transaction};
use kopek_model::ReceivedPart;

fn rub() -> AssetRef {
    AssetRef::fiat("RUB", "RUB")
}

fn thb() -> AssetRef {
    AssetRef::fiat("THB", "THB")
}

fn part(store_id: &str, raw: &str) -> ReceivedPart {
    ReceivedPart {
        store_id: store_id.into(),
        amount: amount(raw),
        timestamp: None,
    }
}

fn exchange(from: &str, to: &str, got: &str, parts: Vec<ReceivedPart>) -> Transaction {
    let side = |store: &str, asset: AssetRef, raw: &str| ConvertSide {
        account: AccountRef::Store(store.into()),
        asset,
        amount: amount(raw),
        price: PriceStamp::default(),
    };
    Transaction::Convert(ConvertTx {
        meta: meta("baht", &[]),
        from: side(from, rub(), "78000"),
        to: side(to, thb(), got),
        fee: None,
        rate_override: None,
        to_parts: parts,
    })
}

/// A ruble card with 100 000 ₽, a baht bank account and the cash wallet.
fn wallets() -> (tempfile::TempDir, Session, [String; 3]) {
    let (dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card RUB", StoreKind::Bank, None);
    let krugthai = store(&mut vault, "Krugthai", StoreKind::Bank, None);
    let cash = store(&mut vault, "Cash", StoreKind::Cash, None);
    let mut salary = income_of(&card, rub(), "100000", "1", "salary");
    at(&mut salary, "2026-11-01T09:00:00Z");
    add_transaction(&mut vault, salary).unwrap();
    (dir, vault, [card, krugthai, cash])
}

fn as_convert(tx: &Transaction) -> &ConvertTx {
    match tx {
        Transaction::Convert(inner) => inner,
        _ => panic!("an exchange"),
    }
}

#[test]
fn each_wallet_gets_its_part_and_the_rate_reads_the_total() {
    let (_dir, mut vault, [card, krugthai, cash]) = wallets();
    let tx = exchange(
        &card,
        &krugthai,
        "26000",
        vec![part(&krugthai, "20000"), part(&cash, "6000")],
    );
    let saved = add_transaction(&mut vault, tx).unwrap();

    assert_eq!(holding_of(&vault, &card, &rub()), amount("22000"));
    assert_eq!(holding_of(&vault, &krugthai, &thb()), amount("20000"));
    assert_eq!(holding_of(&vault, &cash, &thb()), amount("6000"));
    // The rate is the total's: 78 000 ₽ for 26 000 ฿, 3 ₽ per baht.
    let stored = as_convert(&saved);
    assert_eq!(stored.to.amount, amount("26000"));
    assert_eq!(stored.from.amount / stored.to.amount, amount("3"));
    // One operation, in each wallet's own history.
    for id in [&card, &krugthai, &cash] {
        let scope = StoreScope {
            store_ids: vec![id.clone()],
            include_children: false,
        };
        let history = transactions(&vault, &scope);
        assert!(
            history.iter().any(|row| row.meta().id == saved.meta().id),
            "{id} lists the exchange"
        );
    }
}

#[test]
fn an_edit_keeps_and_rebooks_the_parts() {
    let (_dir, mut vault, [card, krugthai, cash]) = wallets();
    let tx = exchange(
        &card,
        &krugthai,
        "26000",
        vec![part(&krugthai, "20000"), part(&cash, "6000")],
    );
    let saved = add_transaction(&mut vault, tx).unwrap();
    let mut edited = exchange(
        &card,
        &krugthai,
        "26000",
        vec![part(&krugthai, "16000"), part(&cash, "10000")],
    );
    *edited.meta_mut() = saved.meta().clone();
    let updated = update_transaction(&mut vault, &saved.meta().id.clone(), edited).unwrap();

    assert_eq!(as_convert(&updated).to_parts.len(), 2);
    assert_eq!(holding_of(&vault, &krugthai, &thb()), amount("16000"));
    assert_eq!(holding_of(&vault, &cash, &thb()), amount("10000"));
}

#[test]
fn the_receiving_side_follows_the_first_part() {
    let (_dir, mut vault, [card, krugthai, cash]) = wallets();
    let tx = exchange(
        &card,
        &cash,
        "26000",
        vec![part(&krugthai, "20000"), part(&cash, "6000")],
    );
    let saved = add_transaction(&mut vault, tx).unwrap();
    assert_eq!(
        as_convert(&saved).to.account,
        AccountRef::Store(krugthai.clone())
    );
}

#[test]
fn parts_that_do_not_add_up_are_refused() {
    let (_dir, mut vault, [card, krugthai, cash]) = wallets();
    let short = exchange(
        &card,
        &krugthai,
        "26000",
        vec![part(&krugthai, "20000"), part(&cash, "5000")],
    );
    assert!(add_transaction(&mut vault, short).is_err());
    let single = exchange(&card, &krugthai, "26000", vec![part(&krugthai, "26000")]);
    assert!(add_transaction(&mut vault, single).is_err());
    let back = exchange(
        &card,
        &krugthai,
        "26000",
        vec![part(&krugthai, "20000"), part(&card, "6000")],
    );
    assert!(add_transaction(&mut vault, back).is_err());
    let twice = exchange(
        &card,
        &krugthai,
        "26000",
        vec![part(&krugthai, "20000"), part(&krugthai, "6000")],
    );
    assert!(add_transaction(&mut vault, twice).is_err());
    assert_eq!(holding_of(&vault, &card, &rub()), amount("100000"));
}

#[test]
fn a_plain_exchange_books_as_before() {
    let (_dir, mut vault, [card, krugthai, _cash]) = wallets();
    add_transaction(&mut vault, exchange(&card, &krugthai, "26000", Vec::new())).unwrap();
    assert_eq!(holding_of(&vault, &krugthai, &thb()), amount("26000"));
}
