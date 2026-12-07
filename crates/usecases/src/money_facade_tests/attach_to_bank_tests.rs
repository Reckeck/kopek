//! «Перенести в банк» (owner 07.12): a top-level bank account that is a
//! deposit goes under a bank; every other top-level wallet still never moves.

use crate::error::{Error, StoreTreeViolation, WalletRule};
use crate::model::store::{AssetRef, Binding, StoreKind, SubType};
use crate::money::store_change::AttachToBankInput;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::store_change::{attach_to_bank, undo_store_change};
use crate::usecases::money::transactions::add_transaction;
use pretty_assertions::assert_eq;

use super::interest::terms;

fn rub() -> AssetRef {
    AssetRef::fiat("RUB", "RUB")
}

fn input(store: &str, bank: &str, sub_type: SubType) -> AttachToBankInput {
    AttachToBankInput {
        store_id: store.into(),
        bank_id: bank.into(),
        sub_type,
        terms: None,
    }
}

/// A bank and a top-level «вклад» holding 1000 RUB.
fn scenario() -> (tempfile::TempDir, Session, String, String) {
    let (dir, mut vault) = empty_vault();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let deposit = store(&mut vault, "Deposit", StoreKind::Bank, None);
    add_transaction(
        &mut vault,
        income_of(&deposit, rub(), "1000", "0.01", "salary"),
    )
    .unwrap();
    (dir, vault, bank, deposit)
}

fn find<'vault>(vault: &'vault Session, id: &str) -> &'vault crate::model::store::Store {
    vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == id)
        .unwrap()
}

#[test]
fn a_top_level_deposit_goes_under_a_bank_with_its_operations_and_terms() {
    let (_dir, mut vault, bank, deposit) = scenario();
    let transactions = vault.doc.transactions.clone();
    let made = attach_to_bank(
        &mut vault,
        &AttachToBankInput {
            terms: Some(terms(&[("2026-01-01", "12")])),
            ..input(&deposit, &bank, SubType::Deposit)
        },
    )
    .unwrap();
    assert_eq!(made.store.parent_id.as_deref(), Some(bank.as_str()));
    assert_eq!(made.store.sub_type, Some(SubType::Deposit));
    assert_eq!(made.store.binding, Binding::Asset(rub()));
    assert!(made.store.deposit.is_some());
    // The operations and the balance are untouched.
    assert_eq!(vault.doc.transactions, transactions);
    let held: Vec<_> = vault
        .doc
        .holdings
        .iter()
        .filter(|holding| holding.store_id == deposit)
        .map(|holding| holding.quantity)
        .collect();
    assert_eq!(held, vec![amount("1000")]);

    undo_store_change(&mut vault, &made.undo_token).unwrap();
    assert_eq!(find(&vault, &deposit).parent_id, None);
    assert_eq!(find(&vault, &deposit).sub_type, None);
}

#[test]
fn an_empty_account_takes_the_currency_it_is_kept_in() {
    let (_dir, mut vault) = empty_vault();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let empty = store(&mut vault, "Empty", StoreKind::Bank, None);
    // No money and no currency: nothing says what the deposit is in.
    let refused = attach_to_bank(&mut vault, &input(&empty, &bank, SubType::Savings));
    assert!(matches!(
        refused,
        Err(Error::WalletRule(WalletRule::BindingRequired))
    ));
    crate::usecases::money::stores::set_store_currency(&mut vault, &empty, Some("thb")).unwrap();
    let made = attach_to_bank(&mut vault, &input(&empty, &bank, SubType::Savings)).unwrap();
    assert_eq!(
        made.store.binding,
        Binding::Asset(AssetRef::fiat("THB", "THB"))
    );
}

#[test]
fn every_other_move_of_a_top_level_wallet_is_still_refused() {
    let (_dir, mut vault, bank, deposit) = scenario();
    let crypto = store(&mut vault, "Ledger", StoreKind::Crypto, None);
    let flat = store(&mut vault, "Flat", StoreKind::Property, None);
    let cash = store(&mut vault, "Cash", StoreKind::Cash, None);
    let parent = store(&mut vault, "Parent", StoreKind::Bank, None);
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let before = vault.doc.stores.clone();

    // A non-bank: crypto, property, cash.
    for other in [&crypto, &flat, &cash] {
        assert!(matches!(
            attach_to_bank(&mut vault, &input(other, &bank, SubType::Deposit)),
            Err(Error::WalletRule(WalletRule::NotApplicable))
        ));
    }
    // The target is not a bank.
    for target in [&crypto, &flat, &cash] {
        assert!(matches!(
            attach_to_bank(&mut vault, &input(&deposit, target, SubType::Deposit)),
            Err(Error::WalletRule(WalletRule::SubTypeNotAllowed))
        ));
    }
    // The same account.
    assert!(matches!(
        attach_to_bank(&mut vault, &input(&deposit, &deposit, SubType::Deposit)),
        Err(Error::StoreTree(StoreTreeViolation::Cycle))
    ));
    // Not a deposit type.
    assert!(matches!(
        attach_to_bank(&mut vault, &input(&card, &bank, SubType::Card)),
        Err(Error::WalletRule(WalletRule::SubTypeNotAllowed))
    ));
    assert_eq!(vault.doc.stores, before);

    // One with sub-accounts.
    let moved = attach_to_bank(&mut vault, &input(&deposit, &parent, SubType::Deposit)).unwrap();
    assert_eq!(moved.store.parent_id.as_deref(), Some(parent.as_str()));
    assert!(matches!(
        attach_to_bank(&mut vault, &input(&parent, &bank, SubType::Deposit)),
        Err(Error::InvalidInput(_))
    ));
    // A sub-account is not a top-level account, and not a target either.
    assert!(matches!(
        attach_to_bank(&mut vault, &input(&deposit, &bank, SubType::Deposit)),
        Err(Error::WalletRule(WalletRule::NotApplicable))
    ));
    assert!(matches!(
        attach_to_bank(&mut vault, &input(&card, &deposit, SubType::Deposit)),
        Err(Error::WalletRule(WalletRule::SubTypeNotAllowed))
    ));
    // R6 itself: the plain move still refuses a top-level wallet.
    assert!(matches!(
        crate::usecases::money::stores::move_store(&mut vault, &card, Some(&bank)),
        Err(Error::StoreTree(StoreTreeViolation::RootMove))
    ));
}
