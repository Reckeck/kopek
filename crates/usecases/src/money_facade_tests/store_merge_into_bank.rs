//! Q102: a card merged into its bank's own balance («Основной») carries every
//! kind of operation with it. Q104: transfers between the two go, and the
//! change can be undone.

use crate::model::store::{AssetRef, Binding, StoreKind, SubType};
use crate::model::transaction::{
    AccountRef, ConvertSide, ConvertTx, Fee, KindDetails, PaymentTx, PriceStamp, Transaction,
};
use crate::money::store_change::{StoreChange, StoreChangeInput};
use crate::service::Session;
use crate::service::StoreExtras;
use crate::service::test_support::*;
use crate::usecases::money::store_change::{
    apply_store_change, plan_store_change, undo_store_change,
};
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
        to_parts: Vec::new(),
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

fn card_to_bank(vault: &mut Session, source: &str, bank: &str) -> Transaction {
    let transfer = transfer_between(
        AccountRef::Store(source.into()),
        AccountRef::Store(bank.into()),
        rub(),
        "50",
    );
    add_transaction(vault, transfer.clone()).unwrap();
    transfer
}

/// Q104: a transfer between the card and the bank itself would become one
/// from the bank to the bank: the merge deletes it and counts it.
#[test]
fn a_transfer_between_the_card_and_its_bank_is_deleted_by_the_merge() {
    let (_dir, mut vault, bank, source, _cash, _dollars) = scenario();
    card_to_bank(&mut vault, &source, &bank);
    let count = vault.doc.transactions.len();

    let plan = plan_store_change(&vault, &merge(&source, &bank));
    assert!(plan.conflicts.is_empty(), "{plan:?}");
    assert_eq!(plan.deleted_transfers, 1);
    assert_eq!(plan.moved_transactions, 4);

    apply_store_change(&mut vault, &merge(&source, &bank)).unwrap();
    assert_eq!(vault.doc.transactions.len(), count - 1);
    assert!(crate::money::tree::find_store(&vault.doc, &source).is_none());
    assert_eq!(holding_of(&vault, &bank, &rub()), amount("900"));
}

/// An exchange between them (two assets) stays: a convert within the bank.
#[test]
fn an_exchange_between_the_card_and_its_bank_stays_a_convert_within_the_bank() {
    let (_dir, mut vault, bank, source, _cash, _dollars) = scenario();
    add_transaction(&mut vault, rub_to_usd(&source, &bank)).unwrap();

    let plan = apply_store_change(&mut vault, &merge(&source, &bank)).unwrap();

    assert_eq!(plan.deleted_transfers, 0);
    let within = vault.doc.transactions.iter().any(|tx| match tx {
        Transaction::Convert(inner) => {
            inner.from.account.store_id() == Some(bank.as_str())
                && inner.to.account.store_id() == Some(bank.as_str())
        }
        _ => false,
    });
    assert!(within);
    assert_eq!(holding_of(&vault, &bank, &usd()), amount("1"));
}

/// Deleting a transfer with a fee would give the fee back: the merge refuses
/// with a message that says so.
#[test]
fn a_transfer_with_a_fee_between_them_blocks_the_merge() {
    let (_dir, mut vault, bank, source, _cash, _dollars) = scenario();
    let mut transfer = transfer_between(
        AccountRef::Store(source.clone()),
        AccountRef::Store(bank.clone()),
        rub(),
        "50",
    );
    if let Transaction::Transfer(inner) = &mut transfer {
        inner.fee = Some(Fee {
            asset: rub(),
            amount: amount("2"),
            price: PriceStamp::default(),
        });
    }
    add_transaction(&mut vault, transfer).unwrap();

    let plan = plan_store_change(&vault, &merge(&source, &bank));

    assert_eq!(plan.conflicts.len(), 1, "{plan:?}");
    assert!(plan.conflicts[0].message.contains("fee"), "{plan:?}");
    assert!(apply_store_change(&mut vault, &merge(&source, &bank)).is_err());
}

/// Each field of `left` equals the one of `right`.
fn same(left: &serde_json::Value, right: &serde_json::Value) {
    for (key, value) in left.as_object().unwrap() {
        assert_eq!(Some(value), right.get(key), "field {key} differs");
    }
}

/// The document without its sync bookkeeping, holdings without their ids
/// (worked out again on every change), to compare before and after.
fn content(vault: &Session) -> serde_json::Value {
    let mut value = serde_json::to_value(&vault.doc).unwrap();
    let map = value.as_object_mut().unwrap();
    map.remove("sync");
    let mut held: Vec<String> = vault
        .doc
        .holdings
        .iter()
        .map(|holding| {
            format!(
                "{} {} {}",
                holding.store_id,
                holding.asset.key(),
                holding.quantity
            )
        })
        .collect();
    held.sort();
    map.insert("holdings".into(), serde_json::json!(held));
    value
}

#[test]
fn undo_after_a_merge_gives_back_the_document_as_it_was() {
    let (_dir, mut vault, bank, source, _cash, _dollars) = scenario();
    card_to_bank(&mut vault, &source, &bank);
    let before = content(&vault);

    let plan = apply_store_change(&mut vault, &merge(&source, &bank)).unwrap();
    let token = plan.undo_token.expect("an applied change can be undone");
    assert_ne!(content(&vault), before);

    undo_store_change(&mut vault, &token).unwrap();
    same(&content(&vault), &before);
    assert!(crate::money::tree::find_store(&vault.doc, &source).is_some());
    assert!(
        vault
            .doc
            .sync
            .tombstones
            .keys()
            .all(|key| !key.contains(&source))
    );
    // Once only.
    assert!(undo_store_change(&mut vault, &token).is_err());
}

#[test]
fn undo_is_refused_once_the_vault_changed_after_the_change() {
    let (_dir, mut vault, bank, source, cash, _dollars) = scenario();
    let plan = apply_store_change(&mut vault, &merge(&source, &bank)).unwrap();
    add_transaction(&mut vault, income_of(&cash, rub(), "10", "0.01", "gift")).unwrap();

    let token = plan.undo_token.unwrap();
    assert!(undo_store_change(&mut vault, &token).is_err());
    assert!(crate::money::tree::find_store(&vault.doc, &source).is_none());
}

#[test]
fn undo_after_detach_puts_the_card_back_under_its_bank() {
    let (_dir, mut vault, bank, source, _cash, _dollars) = scenario();
    let before = content(&vault);
    let detach = StoreChangeInput {
        store_id: source.clone(),
        change: StoreChange::Detach,
    };
    let plan = apply_store_change(&mut vault, &detach).unwrap();
    undo_store_change(&mut vault, &plan.undo_token.unwrap()).unwrap();

    same(&content(&vault), &before);
    let card = crate::money::tree::find_store(&vault.doc, &source).unwrap();
    assert_eq!(card.parent_id.as_deref(), Some(bank.as_str()));
}

#[test]
fn an_unknown_token_is_refused() {
    let (_dir, mut vault, ..) = scenario();
    assert!(undo_store_change(&mut vault, "nope").is_err());
}
