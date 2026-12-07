//! A loan or a mortgage created with what is owed today (accounts rework,
//! wave 6): the opening balance of a liability is a debt, signed as a debt
//! booked by an operation is.

use crate::Amount;
use crate::error::Error;
use crate::model::store::{AssetRef, LiabilityKind, LiabilityTerms, Store, StoreKind};
use crate::model::transaction::{AccountRef, Transaction};
use crate::money::stores::OpeningBalance;
use crate::money::worth::{FlowClass, LiabilityShare, classify_flow};
use crate::service::test_support::*;
use crate::service::{Session, StoreExtras};
use crate::usecases::money::capital::net_worth;
use crate::usecases::money::stores::create_store_with;
use crate::usecases::money::transactions::add_transaction;

fn priced_vault() -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    quote_usd(&mut vault);
    (dir, vault)
}

fn opening(raw: &str, asset: AssetRef) -> Option<OpeningBalance> {
    Some(OpeningBalance {
        asset,
        amount: amount(raw),
        at: None,
    })
}

fn mortgage(
    vault: &mut Session,
    name: &str,
    opening: Option<OpeningBalance>,
) -> crate::error::Result<Store> {
    let extras = StoreExtras {
        liability: Some(LiabilityTerms {
            kind: LiabilityKind::Mortgage,
            rate: None,
            limit: None,
            due_day: None,
            monthly_payment: None,
        }),
        opening,
        ..StoreExtras::default()
    };
    create_store_with(vault, name, StoreKind::Liability, "", "", None, extras)
}

#[test]
fn a_loan_opens_with_its_debt() {
    let (_dir, mut vault) = priced_vault();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&bank, "300", "salary")).unwrap();
    let before = net_worth(&vault.books());

    let loan = mortgage(&mut vault, "Flat loan", opening("1000000", usd())).unwrap();

    assert_eq!(holding_of(&vault, &loan.id, &usd()), amount("-1000000"));
    let after = net_worth(&vault.books());
    assert_eq!(after.net, before.net - amount("1000000"));
    assert_eq!(after.financial, before.financial);
    assert_eq!(after.liabilities, amount("1000000"));
    assert_eq!(
        after.liabilities_by_kind,
        vec![LiabilityShare {
            kind: LiabilityKind::Mortgage,
            amount: amount("1000000"),
        }]
    );
}

#[test]
fn an_opening_debt_is_one_service_payment_outside_the_budget() {
    let (_dir, mut vault) = priced_vault();
    let extras_at = Some(OpeningBalance {
        asset: usd(),
        amount: amount("500"),
        at: Some("2026-10-01T00:00:00Z".to_string()),
    });
    let count = vault.doc.transactions.len();

    let loan = mortgage(&mut vault, "Loan", extras_at).unwrap();

    assert_eq!(vault.doc.transactions.len(), count + 1);
    let booked = vault.doc.transactions.last().unwrap();
    let Transaction::Payment(payment) = booked else {
        panic!("an opening debt is a payment, got {:?}", booked.kind());
    };
    assert_eq!(payment.store_id, loan.id);
    assert_eq!(payment.amount, amount("500"));
    assert_eq!(payment.meta.categories, vec!["opening_balance"]);
    assert_eq!(payment.meta.timestamp, "2026-10-01T00:00:00Z");
    assert_eq!(classify_flow(&vault.doc, booked), FlowClass::Ignored);
}

#[test]
fn an_opening_debt_is_signed_as_a_debt_booked_by_an_operation() {
    let (_dir, mut vault) = priced_vault();
    let opened = mortgage(&mut vault, "Opened", opening("1000000", usd())).unwrap();
    let drawn = mortgage(&mut vault, "Drawn", None).unwrap();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let draw = transfer_between(
        AccountRef::Store(drawn.id.clone()),
        AccountRef::Store(bank),
        usd(),
        "1000000",
    );
    add_transaction(&mut vault, draw).unwrap();

    assert_eq!(
        holding_of(&vault, &opened.id, &usd()),
        holding_of(&vault, &drawn.id, &usd())
    );
    assert_eq!(net_worth(&vault.books()).liabilities, amount("2000000"));
}

#[test]
fn a_loan_without_an_opening_debt_books_nothing() {
    let (_dir, mut vault) = priced_vault();
    let count = vault.doc.transactions.len();

    let none = mortgage(&mut vault, "None", None).unwrap();
    let zero = mortgage(&mut vault, "Zero", opening("0", usd())).unwrap();

    assert_eq!(vault.doc.transactions.len(), count);
    assert_eq!(holding_of(&vault, &none.id, &usd()), Amount::ZERO);
    assert_eq!(holding_of(&vault, &zero.id, &usd()), Amount::ZERO);
    assert_eq!(net_worth(&vault.books()).liabilities, Amount::ZERO);
}

#[test]
fn a_negative_opening_is_refused_and_leaves_no_wallet() {
    let (_dir, mut vault) = priced_vault();
    let stores = vault.doc.stores.len();

    let loan = mortgage(&mut vault, "Loan", opening("-5", usd()));
    let bank = create_store_with(
        &mut vault,
        "Bank",
        StoreKind::Bank,
        "",
        "",
        None,
        StoreExtras {
            opening: opening("-5", usd()),
            ..StoreExtras::default()
        },
    );

    assert!(matches!(loan, Err(Error::InvalidInput(_))), "{loan:?}");
    assert!(matches!(bank, Err(Error::InvalidInput(_))), "{bank:?}");
    assert_eq!(vault.doc.stores.len(), stores);
}
