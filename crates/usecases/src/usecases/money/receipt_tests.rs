//! The receipt amount (receipt-tax-cashback M1): it is stored on a payment, refused where the rule says, edited
//! and cleared by the whole-form update, and it never moves money.

use crate::service::test_support::*;
use crate::usecases::money::transactions::{add_transaction, update_transaction};
use kopek_model::{ReceiptAmount, StoreKind, Transaction};

fn thb(raw: &str) -> Option<ReceiptAmount> {
    Some(ReceiptAmount {
        amount: amount(raw),
        currency: "thb".into(),
        estimated: false,
    })
}

fn with_receipt(mut tx: Transaction, receipt: Option<ReceiptAmount>) -> Transaction {
    tx.meta_mut().receipt = receipt;
    tx
}

#[test]
fn receipt_on_a_payment_is_stored_and_the_balance_still_loses_the_paid_amount() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let saved = add_transaction(
        &mut vault,
        with_receipt(payment(&card, "36", "lunch"), thb("1200")),
    )
    .unwrap();
    assert_eq!(saved.meta().receipt, thb("1200"));
    assert_eq!(holding_of(&vault, &card, &usd()), amount("64"));
}

#[test]
fn receipt_works_on_a_crypto_account_too() {
    let (_dir, mut vault) = empty_vault();
    let wallet = store(&mut vault, "Wallet", StoreKind::Crypto, None);
    add_transaction(
        &mut vault,
        income_of(&wallet, btc(), "1", "60000", "top up"),
    )
    .unwrap();
    let mut spend = payment(&wallet, "0.001", "coffee");
    if let Transaction::Payment(inner) = &mut spend {
        inner.asset = btc();
    }
    let saved = add_transaction(&mut vault, with_receipt(spend, thb("150"))).unwrap();
    assert_eq!(saved.meta().receipt, thb("150"));
}

#[test]
fn receipt_is_refused_off_a_payment_in_the_paid_currency_and_when_not_positive() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let on_income = with_receipt(income(&card, "10", "salary"), thb("100"));
    assert!(add_transaction(&mut vault, on_income).is_err());
    let same = ReceiptAmount {
        amount: amount("30"),
        currency: "USD".into(),
        estimated: false,
    };
    let in_paid = with_receipt(payment(&card, "36", "lunch"), Some(same));
    assert!(add_transaction(&mut vault, in_paid).is_err());
    let zero = with_receipt(payment(&card, "36", "lunch"), thb("0"));
    assert!(add_transaction(&mut vault, zero).is_err());
    assert_eq!(vault.doc.transactions.len(), 1);
}

#[test]
fn receipt_update_changes_and_clears_it() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let saved = add_transaction(
        &mut vault,
        with_receipt(payment(&card, "36", "lunch"), thb("1200")),
    )
    .unwrap();
    let id = saved.meta().id.clone();
    let changed =
        update_transaction(&mut vault, &id, with_receipt(saved.clone(), thb("1300"))).unwrap();
    assert_eq!(changed.meta().receipt, thb("1300"));
    let cleared = update_transaction(&mut vault, &id, with_receipt(saved, None)).unwrap();
    assert_eq!(cleared.meta().receipt, None);
}
