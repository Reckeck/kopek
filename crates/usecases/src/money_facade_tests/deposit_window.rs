//! Q99: a term deposit takes money in only until its top-up window closes
//! (`DepositTerms::topup_months` from `opened_at`); interest and the payout
//! stay allowed after it.

use crate::Amount;
use crate::error::Error;
use crate::model::deposit::{Capitalization, DepositTerms, RatePeriod};
use crate::model::ids::StoreId;
use crate::model::store::{AssetRef, Binding, StoreKind, SubType};
use crate::model::transaction::{AccountRef, Transaction};
use crate::service::Session;
use crate::service::StoreExtras;
use crate::service::test_support::*;
use crate::usecases::money::transactions::{add_transaction, update_transaction};

fn rub() -> AssetRef {
    AssetRef::fiat("RUB", "RUB")
}

fn window_terms(topup_months: Option<u32>) -> DepositTerms {
    DepositTerms {
        rates: vec![RatePeriod {
            from: "2026-01-10".into(),
            rate: Amount::parse("18.25").unwrap(),
        }],
        capitalization: Capitalization::Monthly,
        opened_at: Some("2026-01-10".into()),
        term_months: Some(12),
        topup_months,
        auto_accrue: false,
        interest_day: None,
        interest_check: None,
        pds: None,
        partial_withdrawal: false,
    }
}

/// A bank with a ruble card and a deposit opened on 10 Jan 2026.
fn deposit(vault: &mut Session, topup_months: Option<u32>) -> (String, String) {
    let bank = store(vault, "Bank", StoreKind::Bank, None);
    let sub = |vault: &mut Session, name: &str, sub_type: SubType| {
        crate::usecases::money::stores::create_store_with(
            vault,
            name,
            StoreKind::Bank,
            "#000",
            "",
            Some(bank.clone()),
            StoreExtras {
                sub_type: Some(sub_type),
                binding: Some(Binding::Asset(rub())),
                ..StoreExtras::default()
            },
        )
        .unwrap()
        .id
    };
    let card = sub(vault, "Card", SubType::Card);
    let saving = sub(vault, "Cushion", SubType::Deposit);
    crate::usecases::money::interest::set_deposit_terms(
        vault,
        &StoreId::from(saving.as_str()),
        Some(window_terms(topup_months)),
    )
    .unwrap();
    let mut seed = income_of(&card, rub(), "500000", "0.01", "salary");
    at(&mut seed, "2026-01-01T09:00:00Z");
    add_transaction(vault, seed).unwrap();
    (card, saving)
}

fn move_in(card: &str, saving: &str, stamp: &str) -> Transaction {
    let mut tx = transfer_between(
        AccountRef::Store(card.into()),
        AccountRef::Store(saving.into()),
        rub(),
        "1000",
    );
    at(&mut tx, stamp);
    tx
}

fn closed(result: crate::Result<Transaction>, until: &str) {
    match result {
        Err(Error::DepositTopupClosed { store, until: day }) => {
            assert_eq!(store, "Cushion");
            assert_eq!(day, until);
        }
        other => panic!("expected DEPOSIT_TOPUP_CLOSED, got {other:?}"),
    }
}

#[test]
fn money_comes_in_inside_the_window() {
    let (_dir, mut vault) = empty_vault();
    let (card, saving) = deposit(&mut vault, Some(1));
    add_transaction(&mut vault, move_in(&card, &saving, "2026-02-10T12:00:00Z")).unwrap();
}

#[test]
fn money_after_the_window_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let (card, saving) = deposit(&mut vault, Some(1));
    closed(
        add_transaction(&mut vault, move_in(&card, &saving, "2026-02-11T12:00:00Z")),
        "2026-02-10",
    );
    let mut topup = income_of(&saving, rub(), "100", "0.01", "salary");
    at(&mut topup, "2026-03-01T09:00:00Z");
    closed(add_transaction(&mut vault, topup), "2026-02-10");
}

#[test]
fn no_window_means_no_limit() {
    let (_dir, mut vault) = empty_vault();
    let (card, saving) = deposit(&mut vault, None);
    add_transaction(&mut vault, move_in(&card, &saving, "2026-06-01T12:00:00Z")).unwrap();
}

#[test]
fn interest_and_the_payout_stay_allowed() {
    let (_dir, mut vault) = empty_vault();
    let (card, saving) = deposit(&mut vault, Some(1));
    add_transaction(&mut vault, move_in(&card, &saving, "2026-01-10T12:00:00Z")).unwrap();
    let mut interest = income_of(&saving, rub(), "15", "0.01", "% 2026-04");
    interest.meta_mut().categories = vec!["deposit_interest".into()];
    at(&mut interest, "2026-05-01T09:00:00Z");
    add_transaction(&mut vault, interest).unwrap();
    let mut payout = move_in(&saving, &card, "2026-06-01T12:00:00Z");
    if let Transaction::Transfer(inner) = &mut payout {
        inner.amount = Amount::parse("500").unwrap();
    }
    add_transaction(&mut vault, payout).unwrap();
}

#[test]
fn no_top_ups_takes_money_only_on_the_opening_day() {
    let (_dir, mut vault) = empty_vault();
    let (card, saving) = deposit(&mut vault, Some(0));
    add_transaction(&mut vault, move_in(&card, &saving, "2026-01-10T12:00:00Z")).unwrap();
    closed(
        add_transaction(&mut vault, move_in(&card, &saving, "2026-01-11T12:00:00Z")),
        "2026-01-10",
    );
}

#[test]
fn moving_an_operation_past_the_window_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let (card, saving) = deposit(&mut vault, Some(1));
    let saved =
        add_transaction(&mut vault, move_in(&card, &saving, "2026-01-20T12:00:00Z")).unwrap();
    closed(
        update_transaction(
            &mut vault,
            &saved.meta().id.to_string(),
            move_in(&card, &saving, "2026-04-20T12:00:00Z"),
        ),
        "2026-02-10",
    );
}

#[test]
fn the_window_may_not_outlast_the_term() {
    let (_dir, mut vault) = empty_vault();
    let (_card, saving) = deposit(&mut vault, Some(1));
    let saving = StoreId::from(saving.as_str());
    let set = |vault: &mut Session, topup: Option<u32>, term: Option<u32>| {
        let terms = DepositTerms {
            term_months: term,
            ..window_terms(topup)
        };
        crate::usecases::money::interest::set_deposit_terms(vault, &saving, Some(terms))
    };
    match set(&mut vault, Some(13), Some(12)) {
        Err(Error::InvalidInput(message)) => {
            assert_eq!(message, "the top-up window is longer than the term");
        }
        other => panic!("expected INVALID_INPUT, got {other:?}"),
    }
    set(&mut vault, Some(12), Some(12)).unwrap();
    set(&mut vault, Some(24), None).unwrap();
}
