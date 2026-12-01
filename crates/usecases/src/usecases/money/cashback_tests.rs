//! Cashback (receipt-tax-cashback M2): the card rule, the booking of an accrual against its purchase, «Пришло» of an
//! expected accrual, and what deleting either side does.

use crate::ipc_contract::{
    CashbackBooking, ProposeCashbackInput, SetCashbackRuleInput, SettleExpectedInput,
};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::cashback_booking::{
    add_purchase_with_cashback, book_cashback, undo_cashback_booking, unlink_cashback,
};
use crate::usecases::money::cashback_rule::{propose, purchase_cashback, set_cashback_rule};
use crate::usecases::money::transactions::{CreationRules, add_transaction, delete_transaction};
use crate::usecases::planning::expected::{settle_expected, unsettle_expected};
use kopek_model::{CashbackRule, ExpectedState, StoreKind, Transaction};

fn thb() -> kopek_model::AssetRef {
    kopek_model::AssetRef::fiat("THB", "Thai Baht")
}

fn rule(percent: &str) -> CashbackRule {
    CashbackRule {
        percent: amount(percent),
        per_operation_cap: None,
        per_month_cap: None,
        min_purchase: None,
        excluded_categories: Vec::new(),
        pay_asset: None,
        pay_store_id: None,
        delay_days: 30,
    }
}

fn card_with_money() -> (tempfile::TempDir, Session, String) {
    let (dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    (dir, vault, card)
}

fn buy(vault: &mut Session, card: &str, raw: &str) -> Transaction {
    add_transaction(vault, payment(card, raw, "lunch")).unwrap()
}

fn line(card: &str, raw: &str, arrived: bool) -> CashbackBooking {
    CashbackBooking {
        amount: amount(raw),
        asset: usd(),
        store_id: card.to_string(),
        arrived,
        earliest: None,
        latest: None,
    }
}

#[test]
fn cashback_rule_is_set_proposed_and_cleared() {
    let (_dir, mut vault, card) = card_with_money();
    let saved = set_cashback_rule(
        &mut vault,
        SetCashbackRuleInput {
            store_id: card.clone(),
            rule: Some(rule("3")),
        },
    )
    .unwrap();
    assert_eq!(saved.cashback, Some(rule("3")));
    let proposal = propose(
        &vault,
        &ProposeCashbackInput {
            store_id: card.clone(),
            asset: usd(),
            amount: amount("100"),
            categories: vec!["groceries".into()],
            timestamp: None,
            editing_tx_id: None,
        },
    )
    .unwrap();
    assert_eq!(proposal.amount, amount("3"));
    assert!(proposal.expected_window.is_some(), "delay 30 days");
    set_cashback_rule(
        &mut vault,
        SetCashbackRuleInput {
            store_id: card,
            rule: None,
        },
    )
    .unwrap();
    assert!(
        vault
            .doc
            .stores
            .iter()
            .all(|store| store.cashback.is_none())
    );
}

#[test]
fn cashback_rule_is_refused_when_invalid_and_leaves_the_store_alone() {
    let (_dir, mut vault, card) = card_with_money();
    let bad = set_cashback_rule(
        &mut vault,
        SetCashbackRuleInput {
            store_id: card.clone(),
            rule: Some(rule("150")),
        },
    );
    assert!(bad.is_err());
    let unknown = set_cashback_rule(
        &mut vault,
        SetCashbackRuleInput {
            store_id: "nobody".into(),
            rule: Some(rule("3")),
        },
    );
    assert!(unknown.is_err());
    assert!(
        vault
            .doc
            .stores
            .iter()
            .all(|store| store.cashback.is_none())
    );
}

#[test]
fn cashback_booking_arrived_is_an_income_in_cashback_linked_to_the_purchase() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let booked = book_cashback(&mut vault, &purchase.meta().id, &line(&card, "1", true)).unwrap();
    let income = booked.transaction.unwrap();
    assert_eq!(
        income.meta().cashback_for.as_deref(),
        Some(purchase.meta().id.as_str())
    );
    assert_eq!(income.meta().categories, vec!["cashback".to_string()]);
    assert_eq!(
        holding_of(&vault, &card, &usd()),
        amount("65"),
        "100 − 36 + 1"
    );
    let views = purchase_cashback(&vault, &[purchase.meta().id.clone()]);
    assert_eq!(views[0].spent, amount("36"));
    assert_eq!(views[0].back, amount("1"));
    assert_eq!(views[0].net, amount("35"));
    assert_eq!(views[0].confirmed.len(), 1);
}

#[test]
fn cashback_booking_awaited_is_an_expected_item_with_the_purchase_link() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let booked = book_cashback(&mut vault, &purchase.meta().id, &line(&card, "1", false)).unwrap();
    let item = booked.expected.unwrap();
    assert_eq!(
        item.purchase_tx_id.as_deref(),
        Some(purchase.meta().id.as_str())
    );
    assert!(!item.reserve);
    assert_eq!(item.state, ExpectedState::Planned);
    assert_eq!(
        holding_of(&vault, &card, &usd()),
        amount("64"),
        "nothing arrived yet"
    );
    let view = &purchase_cashback(&vault, &[purchase.meta().id.clone()])[0];
    assert_eq!(
        view.net,
        amount("36"),
        "Q1: an expected cashback does not reduce the expense"
    );
    assert_eq!(view.expected.len(), 1);
}

#[test]
fn cashback_booking_refuses_a_zero_sum_and_an_unknown_account() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let id = purchase.meta().id.clone();
    assert!(book_cashback(&mut vault, &id, &line(&card, "0", true)).is_err());
    assert!(book_cashback(&mut vault, &id, &line("nobody", "1", true)).is_err());
    assert!(book_cashback(&mut vault, "no-purchase", &line(&card, "1", true)).is_err());
}

#[test]
fn cashback_booking_with_a_purchase_is_all_or_nothing_and_undoable() {
    let (_dir, mut vault, card) = card_with_money();
    let before = vault.doc.transactions.len();
    let refused = add_purchase_with_cashback(
        &mut vault,
        payment(&card, "36", "lunch"),
        None,
        &CreationRules::default(),
        Some(&line("nobody", "1", true)),
    );
    assert!(refused.is_err());
    assert_eq!(
        vault.doc.transactions.len(),
        before,
        "no purchase without its line"
    );
    let saved = add_purchase_with_cashback(
        &mut vault,
        payment(&card, "36", "lunch"),
        None,
        &CreationRules::default(),
        Some(&line(&card, "1", true)),
    )
    .unwrap();
    assert_eq!(vault.doc.transactions.len(), before + 2);
    undo_cashback_booking(&mut vault, saved.booked.as_ref().unwrap()).unwrap();
    assert_eq!(
        vault.doc.transactions.len(),
        before,
        "one undo removes both"
    );
    assert_eq!(holding_of(&vault, &card, &usd()), amount("100"));
}

#[test]
fn expected_settle_of_a_cashback_books_category_cashback_with_the_link_and_undo_reopens() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let item = book_cashback(&mut vault, &purchase.meta().id, &line(&card, "1", false))
        .unwrap()
        .expected
        .unwrap();
    let settled = settle_expected(
        &mut vault,
        SettleExpectedInput {
            id: item.id.clone(),
            amount: Some(amount("1.2")),
            ..Default::default()
        },
    )
    .unwrap();
    let income = &settled.transaction;
    assert_eq!(
        income.meta().cashback_for.as_deref(),
        Some(purchase.meta().id.as_str())
    );
    assert_eq!(income.meta().categories, vec!["cashback".to_string()]);
    let view = &purchase_cashback(&vault, &[purchase.meta().id.clone()])[0];
    assert_eq!(view.net, amount("34.8"));
    assert!(view.expected.is_empty(), "the item has arrived");
    let reopened = unsettle_expected(&mut vault, &settled).unwrap();
    assert_eq!(reopened.state, ExpectedState::Planned);
    assert_eq!(
        purchase_cashback(&vault, &[purchase.meta().id.clone()])[0].net,
        amount("36")
    );
}

#[test]
fn expected_settle_in_another_asset_books_that_asset() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let item = book_cashback(&mut vault, &purchase.meta().id, &line(&card, "1", false))
        .unwrap()
        .expected
        .unwrap();
    let settled = settle_expected(
        &mut vault,
        SettleExpectedInput {
            id: item.id,
            amount: Some(amount("34")),
            asset: Some(thb()),
            ..Default::default()
        },
    )
    .unwrap();
    match &settled.transaction {
        Transaction::Topup(topup) => assert_eq!(topup.asset.symbol, "THB"),
        other => panic!("not an income: {other:?}"),
    }
}

#[test]
fn expected_settle_linking_a_stored_income_links_it_within_two_percent_and_undo_unlinks() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let item = book_cashback(&mut vault, &purchase.meta().id, &line(&card, "1", false))
        .unwrap()
        .expected
        .unwrap();
    let mut stored = income(&card, "1.01", "bank cashback");
    stored.meta_mut().categories = vec!["cashback".into()];
    let stored = add_transaction(&mut vault, stored).unwrap();
    let settled = settle_expected(
        &mut vault,
        SettleExpectedInput {
            id: item.id,
            tx_id: Some(stored.meta().id.clone()),
            ..Default::default()
        },
    )
    .unwrap();
    assert!(!settled.booked);
    assert_eq!(
        settled.transaction.meta().cashback_for.as_deref(),
        Some(purchase.meta().id.as_str())
    );
    unsettle_expected(&mut vault, &settled).unwrap();
    let again = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == stored.meta().id)
        .unwrap();
    assert_eq!(
        again.meta().cashback_for,
        None,
        "the stored income stays, unlinked"
    );
}

#[test]
fn delete_purchase_keeps_the_arrived_cashback_unlinked_and_cancels_the_awaited_one() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let id = purchase.meta().id.clone();
    let arrived = book_cashback(&mut vault, &id, &line(&card, "1", true)).unwrap();
    let awaited = book_cashback(&mut vault, &id, &line(&card, "2", false)).unwrap();
    delete_transaction(&mut vault, &id).unwrap();
    let income_id = arrived.transaction.unwrap().meta().id.clone();
    assert!(
        vault
            .doc
            .transactions
            .iter()
            .any(|tx| tx.meta().id == income_id),
        "the arrived cashback stays"
    );
    let item = vault
        .doc
        .expected
        .iter()
        .find(|item| item.id == awaited.expected.as_ref().unwrap().id)
        .unwrap();
    assert_eq!(item.state, ExpectedState::Cancelled);
    assert!(
        kopek_money::cashback::cashback_of(&vault.doc, &id).is_empty(),
        "a dangling link is unlinked"
    );
}

#[test]
fn delete_cashback_income_leaves_the_purchase_without_cashback() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let id = purchase.meta().id.clone();
    let booked = book_cashback(&mut vault, &id, &line(&card, "1", true)).unwrap();
    delete_transaction(&mut vault, &booked.transaction.unwrap().meta().id).unwrap();
    assert_eq!(purchase_cashback(&vault, &[id])[0].net, amount("36"));
}

#[test]
fn cashback_unlink_returns_the_income_to_an_ordinary_one() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let id = purchase.meta().id.clone();
    let income_id = book_cashback(&mut vault, &id, &line(&card, "1", true))
        .unwrap()
        .transaction
        .unwrap()
        .meta()
        .id
        .clone();
    let unlinked = unlink_cashback(&mut vault, &income_id).unwrap();
    assert_eq!(unlinked.meta().cashback_for, None);
    assert_eq!(purchase_cashback(&vault, &[id])[0].net, amount("36"));
}

#[test]
fn cashback_a_link_on_a_payment_is_refused() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let mut other = payment(&card, "5", "tea");
    other.meta_mut().cashback_for = Some(purchase.meta().id.clone());
    assert!(add_transaction(&mut vault, other).is_err());
}

#[test]
fn cashback_an_edit_of_the_income_keeps_its_link() {
    let (_dir, mut vault, card) = card_with_money();
    let purchase = buy(&mut vault, &card, "36");
    let id = purchase.meta().id.clone();
    let income = book_cashback(&mut vault, &id, &line(&card, "1", true))
        .unwrap()
        .transaction
        .unwrap();
    let mut edited = income.clone();
    edited.meta_mut().comment = "bank bonus".into();
    edited.meta_mut().cashback_for = None;
    let saved = crate::usecases::money::transactions::update_transaction(
        &mut vault,
        &income.meta().id,
        edited,
    )
    .unwrap();
    assert_eq!(saved.meta().cashback_for.as_deref(), Some(id.as_str()));
}
