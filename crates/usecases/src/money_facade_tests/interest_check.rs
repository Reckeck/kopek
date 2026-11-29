//! Q110: the payout day of deposit interest and the question whether the
//! booked interest matches the bank.

use super::interest::{amount_str, date, savings, terms};
use crate::model::deposit::{DepositTerms, InterestDay};
use crate::model::ids::StoreId;
use crate::model::store::SubType;
use crate::model::transaction::Transaction;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::interest::{check_interest, post_due_interest, set_deposit_terms};

fn with_day(vault: &mut Session, account: &str, day: Option<InterestDay>) {
    let rules = DepositTerms {
        interest_day: day,
        ..terms(&[("2026-01-01", "18.25")])
    };
    set_deposit_terms(vault, &StoreId::from(account), Some(rules)).unwrap();
}

fn interest_txs(vault: &Session) -> Vec<Transaction> {
    vault
        .doc
        .transactions
        .iter()
        .filter(|tx| {
            tx.meta()
                .categories
                .iter()
                .any(|key| key == "deposit_interest")
        })
        .cloned()
        .collect()
}

fn check_of(vault: &Session, account: &str) -> crate::model::deposit::InterestCheck {
    vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == account)
        .and_then(|store| store.deposit.as_ref())
        .and_then(|terms| terms.interest_check.clone())
        .unwrap()
}

fn amount_of(tx: &Transaction) -> crate::Amount {
    match tx {
        Transaction::Topup(topup) => topup.amount,
        _ => panic!("not a top-up"),
    }
}

#[test]
fn the_fifteenth_books_once_on_that_day() {
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, Some(InterestDay::Day(15)));
    assert_eq!(
        post_due_interest(&mut vault, date("2026-02-14")).unwrap(),
        1
    );
    assert_eq!(
        post_due_interest(&mut vault, date("2026-02-14")).unwrap(),
        0
    );
    assert_eq!(
        post_due_interest(&mut vault, date("2026-02-15")).unwrap(),
        1
    );
    assert_eq!(
        post_due_interest(&mut vault, date("2026-02-20")).unwrap(),
        0
    );
    let booked = interest_txs(&vault);
    assert_eq!(booked.len(), 2);
    assert!(booked[1].meta().timestamp.starts_with("2026-02-15"));
}

#[test]
fn the_last_day_books_on_februarys_end() {
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, Some(InterestDay::LastDay));
    post_due_interest(&mut vault, date("2026-02-28")).unwrap();
    let last = interest_txs(&vault).pop().unwrap();
    assert!(last.meta().timestamp.starts_with("2026-02-28"));
}

#[test]
fn a_booking_waits_for_a_check_and_saved_terms_keep_it() {
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, None);
    post_due_interest(&mut vault, date("2026-02-03")).unwrap();
    let check = check_of(&vault, &account);
    assert!(!check.confirmed);
    assert_eq!(check.booked, amount_str("1550"));
    with_day(&mut vault, &account, Some(InterestDay::Day(10)));
    assert_eq!(check_of(&vault, &account), check);
}

#[test]
fn confirming_marks_it_and_keeps_the_amount() {
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, None);
    post_due_interest(&mut vault, date("2026-02-03")).unwrap();
    let id = StoreId::from(account.as_str());
    check_interest(&mut vault, &id, amount_str("1550"), true).unwrap();
    assert!(check_of(&vault, &account).confirmed);
    assert_eq!(amount_of(&interest_txs(&vault)[0]), amount_str("1550"));
}

#[test]
fn correcting_updates_the_operation_and_undo_restores_it() {
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, None);
    post_due_interest(&mut vault, date("2026-02-03")).unwrap();
    let before = interest_txs(&vault)[0].clone();
    let id = StoreId::from(account.as_str());
    check_interest(&mut vault, &id, amount_str("1300"), true).unwrap();
    let after = interest_txs(&vault);
    assert_eq!(after.len(), 1);
    assert_eq!(amount_of(&after[0]), amount_str("1300"));
    assert_eq!(after[0].meta().id, before.meta().id);
    assert_eq!(after[0].meta().timestamp, before.meta().timestamp);
    assert_eq!(after[0].meta().categories, before.meta().categories);
    let check = check_of(&vault, &account);
    assert!(check.confirmed);
    assert_eq!(check.booked, amount_str("1550"));
    let report =
        crate::money::interest::deposit_report(&vault.books(), &id, date("2026-02-03")).unwrap();
    let last = report.last_interest.unwrap();
    assert_eq!(
        (last.amount, last.booked, last.confirmed),
        (amount_str("1300"), amount_str("1550"), true)
    );
    check_interest(&mut vault, &id, amount_str("1550"), false).unwrap();
    assert_eq!(amount_of(&interest_txs(&vault)[0]), amount_str("1550"));
    assert!(!check_of(&vault, &account).confirmed);
}

#[test]
fn a_check_needs_a_booking_and_a_positive_sum() {
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, None);
    let id = StoreId::from(account.as_str());
    assert!(check_interest(&mut vault, &id, amount_str("10"), true).is_err());
    post_due_interest(&mut vault, date("2026-02-03")).unwrap();
    assert!(check_interest(&mut vault, &id, amount_str("0"), true).is_err());
}

#[test]
fn old_terms_without_the_fields_load_and_pay_on_the_first() {
    let raw = r#"{"rates":[{"from":"2026-01-01","rate":"18.25"}],"capitalization":"monthly","opened_at":null,"term_months":null,"auto_accrue":true,"pds":null}"#;
    let old: DepositTerms = serde_json::from_str(raw).unwrap();
    assert_eq!(old.interest_day, None);
    assert_eq!(old.interest_check, None);
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    set_deposit_terms(&mut vault, &StoreId::from(account.as_str()), Some(old)).unwrap();
    post_due_interest(&mut vault, date("2026-02-03")).unwrap();
    let booked = interest_txs(&vault);
    assert_eq!(booked.len(), 1);
    assert!(booked[0].meta().timestamp.starts_with("2026-02-01"));
}

#[test]
fn the_question_waits_in_the_todos_until_answered() {
    use crate::reports::dashboard_today::{TodayTodoKind, all_today_todos};
    let (_dir, mut vault) = empty_vault();
    let account = savings(&mut vault, SubType::Savings);
    with_day(&mut vault, &account, None);
    post_due_interest(&mut vault, date("2026-02-03")).unwrap();
    let now = date("2026-02-03")
        .and_hms_opt(12, 0, 0)
        .unwrap()
        .and_utc()
        .timestamp();
    let asks = |vault: &Session| {
        all_today_todos(&vault.books(), now, "UTC", None)
            .into_iter()
            .filter(|todo| todo.kind == TodayTodoKind::InterestCheck)
            .collect::<Vec<_>>()
    };
    let todos = asks(&vault);
    assert_eq!(todos.len(), 1);
    assert_eq!(todos[0].source_id, account);
    assert_eq!(todos[0].date.as_deref(), Some("2026-02-01"));
    assert_eq!(todos[0].amount, Some(amount_str("1550")));
    check_interest(
        &mut vault,
        &StoreId::from(account.as_str()),
        amount_str("1550"),
        true,
    )
    .unwrap();
    assert!(asks(&vault).is_empty());
}
