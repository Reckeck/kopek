//! The tax withheld from an income (receipt-tax-cashback M4): stored on an income in an income category, refused
//! elsewhere (V19), edited and cleared by the whole-form update, and it never changes what arrived.

use crate::service::test_support::*;
use crate::usecases::money::transactions::{add_transaction, update_transaction};
use kopek_model::{StoreKind, Transaction, TxTax, Withheld, WithheldKind};

fn withheld(raw: &str) -> Withheld {
    Withheld {
        amount: amount(raw),
        kind: WithheldKind::IncomeTax,
        rate: None,
    }
}

fn with_withheld(mut tx: Transaction, line: Option<Withheld>) -> Transaction {
    tx.meta_mut().tax = Some(TxTax {
        withheld: line,
        ..TxTax::default()
    });
    tx
}

#[test]
fn withheld_on_an_income_is_stored_and_the_balance_holds_what_arrived() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let saved = add_transaction(
        &mut vault,
        with_withheld(income(&card, "87000", "salary"), Some(withheld("13000"))),
    )
    .unwrap();
    let stored = saved.meta().tax.clone().unwrap();
    assert_eq!(stored.withheld, Some(withheld("13000")));
    assert_eq!(holding_of(&vault, &card, &usd()), amount("87000"));
}

#[test]
fn withheld_is_refused_on_a_payment_and_in_a_non_income_category() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let on_payment = with_withheld(payment(&card, "10", "lunch"), Some(withheld("1")));
    assert!(add_transaction(&mut vault, on_payment).is_err());
    let mut service = with_withheld(income(&card, "10", "fee back"), Some(withheld("1")));
    service.meta_mut().categories = vec!["taxes".into()];
    assert!(add_transaction(&mut vault, service).is_err());
}

#[test]
fn withheld_is_refused_when_negative() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let negative = with_withheld(income(&card, "10", "salary"), Some(withheld("-1")));
    assert!(add_transaction(&mut vault, negative).is_err());
}

#[test]
fn withheld_update_changes_and_clears_it() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let saved = add_transaction(
        &mut vault,
        with_withheld(income(&card, "870", "salary"), Some(withheld("130"))),
    )
    .unwrap();
    let id = saved.meta().id.clone();
    let changed = update_transaction(
        &mut vault,
        &id,
        with_withheld(saved.clone(), Some(withheld("150"))),
    )
    .unwrap();
    assert_eq!(
        changed.meta().tax.as_ref().unwrap().withheld,
        Some(withheld("150"))
    );
    let cleared = update_transaction(&mut vault, &id, with_withheld(saved, None)).unwrap();
    assert_eq!(cleared.meta().tax, None);
}
