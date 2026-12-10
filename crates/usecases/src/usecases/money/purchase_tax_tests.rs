//! The taxes of a purchase receipt (receipt-tax-cashback M3): stored on a payment, refused where the rule says
//! (V18), edited and cleared by the whole-form update, and they never move money.

use crate::service::test_support::*;
use crate::usecases::money::transactions::{add_transaction, update_transaction};
use kopek_model::{
    PurchaseTax, PurchaseTaxKind, ReceiptAmount, StoreKind, TaxBasis, Transaction, TxTax,
};

fn vat(raw: &str) -> PurchaseTax {
    PurchaseTax {
        kind: PurchaseTaxKind::Vat,
        label: "VAT".into(),
        percent: None,
        amount: amount(raw),
        basis: TaxBasis::Included,
    }
}

fn with_taxes(mut tx: Transaction, lines: Vec<PurchaseTax>) -> Transaction {
    tx.meta_mut().tax = Some(TxTax {
        purchase: lines,
        ..TxTax::default()
    });
    tx
}

#[test]
fn purchase_tax_on_a_payment_is_stored_and_the_balance_still_loses_the_paid_amount() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let saved = add_transaction(
        &mut vault,
        with_taxes(payment(&card, "36", "lunch"), vec![vat("2.36")]),
    )
    .unwrap();
    let stored = saved.meta().tax.clone().unwrap();
    assert_eq!(stored.purchase, vec![vat("2.36")]);
    assert_eq!(holding_of(&vault, &card, &usd()), amount("64"));
}

#[test]
fn purchase_tax_measures_against_the_receipt_amount_when_there_is_one() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let mut tx = with_taxes(payment(&card, "36", "lunch"), vec![vat("84")]);
    assert!(add_transaction(&mut vault, tx.clone()).is_err());
    tx.meta_mut().receipt = Some(ReceiptAmount {
        amount: amount("1200"),
        currency: "thb".into(),
        estimated: false,
    });
    assert!(add_transaction(&mut vault, tx).is_ok());
}

#[test]
fn purchase_tax_is_refused_over_the_total_and_off_a_payment() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let over = with_taxes(payment(&card, "36", "lunch"), vec![vat("20"), vat("17")]);
    assert!(add_transaction(&mut vault, over).is_err());
    let on_income = with_taxes(income(&card, "10", "salary"), vec![vat("1")]);
    assert!(add_transaction(&mut vault, on_income).is_err());
}

#[test]
fn purchase_tax_update_changes_and_clears_it() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let saved = add_transaction(
        &mut vault,
        with_taxes(payment(&card, "36", "lunch"), vec![vat("2")]),
    )
    .unwrap();
    let id = saved.meta().id.clone();
    let changed = update_transaction(
        &mut vault,
        &id,
        with_taxes(saved.clone(), vec![vat("3"), vat("1")]),
    )
    .unwrap();
    assert_eq!(changed.meta().tax.as_ref().unwrap().purchase.len(), 2);
    let cleared = update_transaction(&mut vault, &id, with_taxes(saved, vec![])).unwrap();
    assert_eq!(cleared.meta().tax, None);
}
