//! Q102: a card merged into its bank's own balance («Основной») carries every
//! kind of operation with it.

use crate::model::store::{AssetRef, Binding, StoreKind, SubType};
use crate::model::transaction::{
    AccountRef, ConvertSide, ConvertTx, KindDetails, PaymentTx, PriceStamp, Transaction,
};
use crate::money::store_change::{StoreChange, StoreChangeInput};
use crate::service::Session;
use crate::service::StoreExtras;
use crate::service::test_support::*;
use crate::usecases::money::store_change::{apply_store_change, plan_store_change};
use crate::usecases::money::transactions::add_transaction;

fn rub() -> AssetRef {
    AssetRef::fiat("RUB", "RUB")
}

fn card(vault: &mut Session, bank: &str) -> String {
    crate::usecases::money::stores::create_store_with(
        vault,
        "Card RUB",
        StoreKind::Bank,
        "#000",
        "",
        Some(bank.into()),
        StoreExtras {
            sub_type: Some(SubType::Card),
            binding: Some(Binding::Asset(rub())),
            ..StoreExtras::default()
        },
    )
    .unwrap()
    .id
}

fn rub_payment(store: &str, raw: &str) -> Transaction {
    Transaction::Payment(PaymentTx {
        meta: meta("shop", &["groceries"]),
        store_id: store.into(),
        asset: rub(),
        amount: amount(raw),
        fee: None,
        to: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
    })
}

fn rub_to_usd(from: &str, to: &str) -> Transaction {
    let side = |store: &str, asset: AssetRef, raw: &str| ConvertSide {
        account: AccountRef::Store(store.into()),
        asset,
        amount: amount(raw),
        price: PriceStamp::default(),
    };
    Transaction::Convert(ConvertTx {
        meta: meta("fx", &[]),
        from: side(from, rub(), "100"),
        to: side(to, usd(), "1"),
        fee: None,
        rate_override: None,
    })
}

fn merge(source: &str, target: &str) -> StoreChangeInput {
    StoreChangeInput {
        store_id: source.into(),
        change: StoreChange::MergeInto {
            target_id: target.into(),
        },
    }
}

/// Bank (own balance 500 RUB), its card (1000 RUB in, then a payment, a
/// transfer and an exchange out), a cash wallet and a dollar account.
fn scenario() -> (tempfile::TempDir, Session, String, String, String, String) {
    let (dir, mut vault) = empty_vault();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let source = card(&mut vault, &bank);
    let cash = store(&mut vault, "Cash", StoreKind::Cash, None);
    let dollars = store(&mut vault, "Dollars", StoreKind::Bank, None);
    add_transaction(&mut vault, income_of(&bank, rub(), "500", "0.01", "salary")).unwrap();
    add_transaction(
        &mut vault,
        income_of(&source, rub(), "1000", "0.01", "salary"),
    )
    .unwrap();
    add_transaction(&mut vault, rub_payment(&source, "200")).unwrap();
    add_transaction(
        &mut vault,
        transfer_between(
            AccountRef::Store(source.clone()),
            AccountRef::Store(cash.clone()),
            rub(),
            "300",
        ),
    )
    .unwrap();
    add_transaction(&mut vault, rub_to_usd(&source, &dollars)).unwrap();
    (dir, vault, bank, source, cash, dollars)
}

#[test]
fn a_card_merged_into_its_banks_own_balance_takes_every_operation() {
    let (_dir, mut vault, bank, source, cash, dollars) = scenario();
    assert_eq!(holding_of(&vault, &source, &rub()), amount("400"));

    let plan = apply_store_change(&mut vault, &merge(&source, &bank)).unwrap();

    assert_eq!(plan.moved_transactions, 4);
    assert!(crate::money::tree::find_store(&vault.doc, &source).is_none());
    assert!(vault.doc.transactions.iter().all(|tx| !tx.touches(&source)));
    let on_bank = |pick: fn(&Transaction) -> bool| {
        vault
            .doc
            .transactions
            .iter()
            .filter(|tx| pick(tx))
            .all(|tx| tx.touches(&bank))
    };
    assert!(on_bank(|tx| matches!(tx, Transaction::Payment(_))));
    assert!(on_bank(|tx| matches!(tx, Transaction::Transfer(_))));
    assert!(on_bank(|tx| matches!(tx, Transaction::Convert(_))));
    assert_eq!(holding_of(&vault, &bank, &rub()), amount("900"));
    assert_eq!(holding_of(&vault, &cash, &rub()), amount("300"));
    assert_eq!(holding_of(&vault, &dollars, &usd()), amount("1"));
}

/// A transfer between the card and the bank itself would become one from the
/// bank to the bank: the plan lists it as a conflict and apply refuses.
#[test]
fn a_transfer_between_the_card_and_its_bank_blocks_the_merge() {
    let (_dir, mut vault, bank, source, _cash, _dollars) = scenario();
    add_transaction(
        &mut vault,
        transfer_between(
            AccountRef::Store(source.clone()),
            AccountRef::Store(bank.clone()),
            rub(),
            "50",
        ),
    )
    .unwrap();

    let plan = plan_store_change(&vault, &merge(&source, &bank));

    assert_eq!(plan.conflicts.len(), 1, "{plan:?}");
    assert!(apply_store_change(&mut vault, &merge(&source, &bank)).is_err());
    assert!(crate::money::tree::find_store(&vault.doc, &source).is_some());
}
