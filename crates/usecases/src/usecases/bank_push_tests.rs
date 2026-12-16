//! The inbox of bank notifications. Every wording and number is made up.

use kopek_bankpush::{Bank, BankRules, Capture};
use kopek_model::{BankItemState, StoreKind};

use super::*;
use crate::service::test_support::*;
use crate::usecases::money::bulk::delete_transactions;
use crate::usecases::money::transactions::add_transaction;

const NOW: i64 = 1_790_000_000_000;
const PACKAGE: &str = "com.example.bank";

fn rules(card_text: &str) -> Vec<BankRules> {
    let bank: Bank = serde_json::from_value(serde_json::json!({
        "id": "demo",
        "name": "Demo",
        "version": 1,
        "packages": [PACKAGE],
        "rules": [
            { "id": "advert", "kind": "ignore", "text": "Sale! {any}" },
            { "id": "card", "kind": "expense", "text": card_text },
        ]
    }))
    .unwrap();
    vec![BankRules::new(&bank).unwrap()]
}

fn known() -> Vec<BankRules> {
    rules("Purchase {amount} {currency}. {merchant}. Card *{mask}")
}

fn captured(key: &str, text: &str) -> Captured {
    Captured {
        package: PACKAGE.into(),
        key: key.into(),
        posted_ms: NOW - 1000,
        capture: Capture {
            title: "Demo".into(),
            text: text.into(),
            big_text: String::new(),
        },
    }
}

fn purchase(key: &str) -> Captured {
    captured(key, "Purchase 20 RUB. Test Cafe. Card *1111")
}

fn book(vault: &mut Session, id: &str, tx: Transaction) -> Result<Transaction> {
    confirm(vault, id, tx, None, &CreationRules::default())
}

fn ready() -> (tempfile::TempDir, Session, String) {
    let (dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "500", "top up")).unwrap();
    vault.doc.bank_push.banks = vec!["demo".into()];
    (dir, vault, card)
}

#[test]
fn a_delivery_becomes_one_item_however_often_it_comes() {
    let (_dir, mut vault, _) = ready();
    let batch = [purchase("k1"), purchase("k1")];
    let first = ingest(&mut vault, &batch, &known(), NOW).unwrap();
    assert_eq!((first.added, first.repeated), (1, 1));
    let again = ingest(&mut vault, &batch, &known(), NOW).unwrap();
    assert_eq!((again.added, again.repeated), (0, 2));
    // The same purchase made twice is two notifications, so two items.
    ingest(&mut vault, &[purchase("k2")], &known(), NOW).unwrap();
    assert_eq!(inbox(&vault).len(), 2);
    assert_eq!(vault.doc.transactions.len(), 1, "nothing books itself");
}

#[test]
fn what_is_not_for_the_inbox_leaves_no_trace() {
    let (_dir, mut vault, _) = ready();
    let stranger = Captured {
        package: "com.example.chat".into(),
        ..purchase("k1")
    };
    let old = Captured {
        posted_ms: NOW - 31 * DAY_MS,
        ..purchase("k2")
    };
    let batch = [
        stranger,
        old,
        captured("k3", "Your code is 000000"),
        captured("k4", "Sale! -20%"),
        captured("k6", "See you at 12:30"),
    ];
    let report = ingest(&mut vault, &batch, &known(), NOW).unwrap();
    assert_eq!(report.dropped, 5);
    vault.doc.bank_push.banks.clear();
    let off = ingest(&mut vault, &[purchase("k5")], &known(), NOW).unwrap();
    assert_eq!(off.dropped, 1);
    assert!(vault.doc.bank_inbox.is_empty());
}

#[test]
fn confirming_books_once_and_deletes_the_text() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    let id = inbox(&vault)[0].id.clone();
    let booked = book(&mut vault, &id, payment(&card, "20", "cafe")).unwrap();
    let item = &inbox(&vault)[0];
    assert_eq!(item.state, BankItemState::Booked);
    assert_eq!(item.tx_id.as_deref(), Some(booked.meta().id.as_str()));
    assert_eq!(item.text, None);
    assert!(book(&mut vault, &id, payment(&card, "20", "cafe")).is_err());
    assert_eq!(vault.doc.transactions.len(), 2);
    // Put back only when its operation is gone.
    assert!(reopen(&mut vault, &id, None, false).is_err());
    delete_transactions(&mut vault, std::slice::from_ref(&booked.meta().id)).unwrap();
    reopen(&mut vault, &id, None, false).unwrap();
    assert_eq!(inbox(&vault)[0].state, BankItemState::Pending);
}

#[test]
fn a_refused_operation_leaves_the_item_waiting() {
    let (_dir, mut vault, _) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    let id = inbox(&vault)[0].id.clone();
    assert!(book(&mut vault, &id, payment("no-such-store", "20", "cafe")).is_err());
    let item = &inbox(&vault)[0];
    assert_eq!(item.state, BankItemState::Pending);
    assert!(item.text.is_some());
}

#[test]
fn ignoring_deletes_the_text_and_can_be_undone() {
    let (_dir, mut vault, _) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    let id = inbox(&vault)[0].id.clone();
    ignore(&mut vault, &id).unwrap();
    assert_eq!(inbox(&vault)[0].text, None);
    let again = ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    assert_eq!(again.repeated, 1, "an ignored item does not come back");
    reopen(&mut vault, &id, None, false).unwrap();
    assert!(inbox(&vault)[0].operation.is_some());
}

#[test]
fn new_rules_read_what_waited() {
    let (_dir, mut vault, _) = ready();
    let report = ingest(&mut vault, &[captured("k1", "Spent 20 RUB")], &known(), NOW).unwrap();
    assert_eq!(report.unparsed, 1);
    assert_eq!(inbox(&vault)[0].operation, None);
    ingest(&mut vault, &[], &rules("Spent {amount} {currency}"), NOW).unwrap();
    let read = inbox(&vault)[0].operation.clone().unwrap();
    assert_eq!(read.amount, amount("20"));
}

#[test]
fn after_thirty_days_the_text_goes_and_the_operation_waits() {
    let (_dir, mut vault, _) = ready();
    let batch = [
        purchase("k1"),
        purchase("k2"),
        captured("k3", "Something new 5 RUB"),
    ];
    ingest(&mut vault, &batch, &known(), NOW).unwrap();
    let reviewed = vault.doc.bank_inbox[1].id.clone();
    ignore(&mut vault, &reviewed).unwrap();
    ingest(&mut vault, &[], &known(), NOW + 29 * DAY_MS).unwrap();
    assert_eq!(vault.doc.bank_inbox.len(), 3);
    ingest(&mut vault, &[], &known(), NOW + 31 * DAY_MS).unwrap();
    let left = inbox(&vault);
    assert_eq!(left.len(), 1);
    assert_eq!(
        (left[0].text.is_none(), left[0].operation.is_some()),
        (true, true)
    );
}

#[test]
fn the_oldest_reviewed_items_make_room() {
    let (_dir, mut vault, _) = ready();
    let batch: Vec<Captured> = (0..MAX_BANK_INBOX)
        .map(|index| purchase(&format!("k{index}")))
        .collect();
    ingest(&mut vault, &batch, &known(), NOW).unwrap();
    let reviewed = vault.doc.bank_inbox[5].id.clone();
    ignore(&mut vault, &reviewed).unwrap();
    let first = vault.doc.bank_inbox[0].id.clone();
    ingest(&mut vault, &[purchase("new")], &known(), NOW).unwrap();
    let ids: Vec<&str> = vault
        .doc
        .bank_inbox
        .iter()
        .map(|item| item.id.as_str())
        .collect();
    assert_eq!(ids.len(), MAX_BANK_INBOX);
    assert!(!ids.contains(&reviewed.as_str()));
    assert!(ids.contains(&first.as_str()));
}

#[test]
fn a_card_is_asked_about_once_and_forgotten_with_its_account() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    let item = inbox(&vault).remove(0);
    assert_eq!(account_of(&vault.doc, &item), None);
    // The bank's account for notifications without a card does not stand in for a named card.
    set_card(&mut vault, "demo", "", Some(&card)).unwrap();
    assert_eq!(account_of(&vault.doc, &item), None);
    set_card(&mut vault, "demo", "1111", Some(&card)).unwrap();
    set_card(&mut vault, "demo", "1111", Some(&card)).unwrap();
    assert_eq!(account_of(&vault.doc, &item), Some(card.as_str()));
    assert_eq!(vault.doc.bank_cards.len(), 2);
    assert!(set_card(&mut vault, "demo", "2222", Some("no-such-store")).is_err());
    set_card(&mut vault, "demo", "1111", None).unwrap();
    assert_eq!(account_of(&vault.doc, &item), None);
    wipe(&mut vault).unwrap();
    assert!(vault.doc.bank_inbox.is_empty() && vault.doc.bank_cards.is_empty());
}

#[test]
fn only_a_known_bank_can_be_switched_on() {
    let (_dir, mut vault, _) = ready();
    let with = |bank: &str| BankPushSettings {
        banks: vec![bank.into()],
        review_notice: false,
    };
    assert!(set_settings(&mut vault, with("no-such-bank")).is_err());
    set_settings(&mut vault, with("tbank")).unwrap();
    assert_eq!(settings(&vault), &with("tbank"));
}

#[test]
fn the_first_confirmed_item_of_a_card_teaches_its_account() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1"), purchase("k2")], &known(), NOW).unwrap();
    let other = store(&mut vault, "Other", StoreKind::Bank, None);
    let items = inbox(&vault);
    assert_eq!(account_of(&vault.doc, &items[0]), None);
    book(&mut vault, &items[0].id, payment(&card, "20", "cafe")).unwrap();
    assert_eq!(account_of(&vault.doc, &items[1]), Some(card.as_str()));
    // A later purchase put on another account is the user's exception, not a new rule.
    add_transaction(&mut vault, income(&other, "500", "top up")).unwrap();
    book(&mut vault, &items[1].id, payment(&other, "20", "cafe")).unwrap();
    assert_eq!(account_of(&vault.doc, &items[1]), Some(card.as_str()));
}

#[test]
fn an_operation_already_booked_closes_one_item_only() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1"), purchase("k2")], &known(), NOW).unwrap();
    let items = inbox(&vault);
    let typed = add_transaction(&mut vault, payment(&card, "20", "cafe")).unwrap();
    let tx_id = typed.meta().id.clone();
    assert!(attach(&mut vault, &items[0].id, "no-such-operation").is_err());
    attach(&mut vault, &items[0].id, &tx_id).unwrap();
    let closed = inbox(&vault)
        .into_iter()
        .find(|item| item.id == items[0].id)
        .unwrap();
    assert_eq!((closed.state, closed.text), (BankItemState::Booked, None));
    assert_eq!(closed.tx_id.as_deref(), Some(tx_id.as_str()));
    assert!(attach(&mut vault, &items[1].id, &tx_id).is_err());
    assert_eq!(vault.doc.transactions.len(), 2, "attaching books nothing");
}

#[test]
fn a_shop_paid_the_same_way_twice_suggests_its_category() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    let item = inbox(&vault)[0].clone();
    let mut pay = |name: &str, category: &str, day: u32| {
        let Transaction::Payment(mut paid) = payment(&card, "1", "") else {
            unreachable!()
        };
        paid.to = Some(AccountRef::Raw(name.into()));
        paid.meta.categories = vec![category.into()];
        paid.meta.timestamp = format!("2026-08-{day:02}T10:00:00Z");
        add_transaction(&mut vault, Transaction::Payment(paid)).unwrap();
        usual_categories(&vault.doc, &item)
    };
    assert!(
        pay("Test Cafe", "groceries", 1).is_empty(),
        "once is chance"
    );
    assert_eq!(pay(" test  CAFE ", "groceries", 2), ["groceries"]);
    assert_eq!(pay("Another", "transport", 3), ["groceries"]);
    assert!(pay("Test Cafe", "transport", 4).is_empty(), "now it varies");
}

/// A payment in the currency of [`purchase`], `hours` away from it.
fn typed(vault: &mut Session, card: &str, hours: i64) -> String {
    let Transaction::Payment(mut paid) = payment(card, "20", "cafe") else {
        unreachable!()
    };
    paid.asset.symbol = "RUB".into();
    paid.meta.timestamp = unix_to_iso(NOW / 1000 + hours * 3600);
    let tx = Transaction::Payment(paid);
    let id = tx.meta().id.clone();
    vault.doc.transactions.push(tx);
    id
}

#[test]
fn an_operation_typed_by_hand_is_recognised_when_only_one_fits() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    let item = inbox(&vault)[0].clone();
    let found = |vault: &Session| recorded(&vault.doc, &item).map(|tx| tx.meta().id.clone());
    let first = typed(&mut vault, &card, 0);
    assert_eq!(found(&vault), None, "the card's account is not known yet");
    set_card(&mut vault, "demo", "1111", Some(&card)).unwrap();
    assert_eq!(found(&vault), Some(first.clone()));
    typed(&mut vault, &card, 72);
    assert_eq!(
        found(&vault),
        Some(first.clone()),
        "days away is another one"
    );
    vault.doc.transactions.last_mut().unwrap().meta_mut().id = "second".into();
    vault
        .doc
        .transactions
        .last_mut()
        .unwrap()
        .meta_mut()
        .timestamp = unix_to_iso(NOW / 1000);
    assert_eq!(found(&vault), None, "two fit: the user says which");
}

#[test]
fn undoing_a_link_keeps_the_operation() {
    let (_dir, mut vault, card) = ready();
    ingest(&mut vault, &[purchase("k1")], &known(), NOW).unwrap();
    set_card(&mut vault, "demo", "1111", Some(&card)).unwrap();
    let item = inbox(&vault)[0].clone();
    let tx_id = typed(&mut vault, &card, 0);
    attach(&mut vault, &item.id, &tx_id).unwrap();
    assert!(reopen(&mut vault, &item.id, item.text.clone(), false).is_err());
    reopen(&mut vault, &item.id, item.text.clone(), true).unwrap();
    assert_eq!(inbox(&vault)[0], item);
    assert!(recorded(&vault.doc, &item).is_some(), "offered again");
}
