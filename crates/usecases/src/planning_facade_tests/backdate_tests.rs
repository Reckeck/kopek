//! «Задним числом» (Q62, reworked 29.11): a run as of a past moment and the catch-up of missed
//! occurrences create questions «Записать?», one per moment; nothing is booked until answered.

use crate::calendar::{self, iso};
use crate::error::Error;
use crate::model::planning::{AmountMode, Schedule, TransactionDraft, WorkdayShift};
use crate::model::store::StoreKind;
use crate::model::transaction::{TopupTx, Transaction, TxOrigin};
use crate::planning::automations::AutomationDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::planning::automations::create_automation;
use crate::usecases::workflow::backdate::{
    AS_OF_BEFORE_ACCOUNT, AS_OF_FUTURE, AS_OF_NOT_MISSED, answer_with_amount, catch_up_workflow,
    missed_occurrences, run_workflow_as_of, undo_backdated_runs,
};
use crate::usecases::workflow::runs::{answer_workflow_wait, run_due_workflows};
use crate::workflow::model::{RunOutcome, WaitKind, WorkflowWait};
use pretty_assertions::assert_eq;

const DAY: i64 = 86_400;
const ZONE: &str = "UTC";

fn salary_draft(store: &str, sum: &str) -> TransactionDraft {
    let Transaction::Topup(inner) = income(store, sum, "salary") else {
        unreachable!()
    };
    TransactionDraft::Topup(TopupTx { ..inner })
}

/// A monthly salary on `day`, starting now (the form's default): nothing before now is planned.
fn salary(vault: &mut Session, store: &str, day: u8, mode: AmountMode, asks: bool) -> String {
    create_automation(
        vault,
        AutomationDraft {
            time: None,
            asks,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Зарплата".into(),
            active: true,
            preset: None,
            schedule: Schedule::Monthly { day },
            starts_at: crate::model::vault::now_iso(),
            template: salary_draft(store, "1000"),
            amount_mode: mode,
            workday_shift: WorkdayShift::Back,
            property_id: None,
        },
    )
    .unwrap()
    .id
}

fn card(vault: &mut Session) -> String {
    store(vault, "Card", StoreKind::Bank, None)
}

fn invalid(error: Error) -> String {
    match error {
        Error::InvalidInput(message) => message,
        other => panic!("expected InvalidInput, got {other:?}"),
    }
}

fn secs(text: &str) -> i64 {
    crate::time::unix_secs(text).unwrap()
}

fn questions(vault: &Session) -> Vec<WorkflowWait> {
    vault
        .doc
        .workflow_waits
        .iter()
        .filter(|wait| wait.kind == WaitKind::Confirm)
        .cloned()
        .collect()
}

fn tx_of(vault: &Session, id: &str) -> Transaction {
    vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id)
        .cloned()
        .unwrap()
}

#[test]
fn a_run_as_of_a_past_moment_asks_first_and_books_nothing() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, false);
    let now = calendar::now_secs();
    let at = now - 40 * DAY;
    let report = run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    assert!(matches!(
        report.run.outcome,
        RunOutcome::Asking { until: None, .. }
    ));
    assert_eq!(report.run.as_of.as_deref(), Some(iso(at).as_str()));
    assert_eq!(report.run.started_at, iso(now));
    assert!(vault.doc.transactions.is_empty());
    let asked = questions(&vault);
    assert_eq!(asked.len(), 1);
    assert_eq!(asked[0].as_of.as_deref(), Some(iso(at).as_str()));
    // No deadline: the scheduler never answers it «no».
    assert_eq!(asked[0].resume_at, "");
    run_due_workflows(&mut vault, now + 10 * DAY, ZONE).unwrap();
    assert_eq!(questions(&vault).len(), 1);
    let card = crate::usecases::planning::automation_card::automation_card(&vault, &id, now, ZONE)
        .unwrap();
    assert!(
        card.runs
            .iter()
            .any(|run| run.as_of.as_deref() == Some(iso(at).as_str()))
    );
}

#[test]
fn yes_books_the_operation_on_the_day_of_the_question() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, true);
    let now = calendar::now_secs();
    let at = now - 30 * DAY;
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    // An automation that asks by itself asks once, not twice.
    let asked = questions(&vault);
    assert_eq!(asked.len(), 1);
    let answered = answer_workflow_wait(&mut vault, &asked[0].id, true, now, ZONE).unwrap();
    let made = tx_of(&vault, &answered.run.created[0]);
    assert_eq!(made.meta().timestamp, iso(at));
    assert!(matches!(
        &made.meta().origin,
        TxOrigin::Workflow {
            planned_date: Some(_),
            ..
        }
    ));
    assert_eq!(answered.run.as_of.as_deref(), Some(iso(at).as_str()));
    assert!(questions(&vault).is_empty());
}

#[test]
fn a_future_moment_is_refused_and_nothing_is_written() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, false);
    let now = calendar::now_secs();
    let error = run_workflow_as_of(&mut vault, &id, now + DAY, now, ZONE).unwrap_err();
    assert!(invalid(error).starts_with(AS_OF_FUTURE));
    assert!(vault.doc.transactions.is_empty());
    assert!(questions(&vault).is_empty());
}

#[test]
fn a_moment_before_the_account_was_opened_is_refused_with_its_name() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let now = calendar::now_secs();
    let mut opening = income(&card, "5", "opening");
    opening.meta_mut().categories = vec!["opening_balance".into()];
    at(&mut opening, &iso(now - 10 * DAY));
    crate::usecases::money::transactions::add_transaction(&mut vault, opening).unwrap();
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, false);
    let error = run_workflow_as_of(&mut vault, &id, now - 20 * DAY, now, ZONE).unwrap_err();
    assert_eq!(invalid(error), format!("{AS_OF_BEFORE_ACCOUNT}: Card"));
    assert!(questions(&vault).is_empty());
    assert!(run_workflow_as_of(&mut vault, &id, now - 5 * DAY, now, ZONE).is_ok());
}

#[test]
fn the_amount_typed_into_the_question_of_a_varying_payout_is_booked_as_final() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Varies, false);
    let now = calendar::now_secs();
    let at = now - 3 * DAY;
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    let wait = questions(&vault).remove(0);
    let answered = answer_with_amount(&mut vault, &wait.id, amount("1234.5"), now, ZONE).unwrap();
    let made = tx_of(&vault, &answered.run.created[0]);
    let Transaction::Topup(topup) = &made else {
        panic!("a top-up")
    };
    assert_eq!(topup.amount, amount("1234.5"));
    assert_eq!(made.meta().timestamp, iso(at));
    assert!(matches!(
        &made.meta().origin,
        TxOrigin::Workflow {
            estimated: false,
            ..
        }
    ));
}

#[test]
fn a_catch_up_asks_for_each_missed_occurrence_and_answering_one_leaves_the_rest() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Varies, false);
    let now = calendar::now_secs();
    let from = now - 100 * DAY;
    let missed = missed_occurrences(&vault, &id, from, now, ZONE).unwrap();
    assert!(missed.len() >= 3, "{missed:?}");
    let picks: Vec<i64> = missed.iter().rev().map(|item| secs(&item.at)).collect();
    let reports = catch_up_workflow(&mut vault, &id, picks.clone(), now, ZONE).unwrap();
    assert_eq!(reports.len(), missed.len());
    assert!(vault.doc.transactions.is_empty());
    let mut dated: Vec<String> = questions(&vault)
        .into_iter()
        .filter_map(|wait| wait.as_of)
        .collect();
    dated.sort();
    let planned: Vec<String> = missed.iter().map(|item| item.at.clone()).collect();
    assert_eq!(dated, planned);
    // An occurrence with a question is not missed: not offered again, not run by the scheduler.
    assert!(
        missed_occurrences(&vault, &id, from, now, ZONE)
            .unwrap()
            .is_empty()
    );
    let again = catch_up_workflow(&mut vault, &id, picks, now, ZONE).unwrap_err();
    assert!(invalid(again).starts_with(AS_OF_NOT_MISSED));
    let pass = run_due_workflows(&mut vault, now, ZONE).unwrap();
    assert!(pass.created.is_empty());
    let first = questions(&vault)
        .into_iter()
        .find(|wait| wait.as_of.as_deref() == Some(missed[0].at.as_str()))
        .unwrap();
    let answered = answer_with_amount(&mut vault, &first.id, amount("90000"), now, ZONE).unwrap();
    assert_eq!(
        tx_of(&vault, &answered.run.created[0]).meta().timestamp,
        missed[0].at
    );
    assert_eq!(questions(&vault).len(), missed.len() - 1);
    assert!(
        missed_occurrences(&vault, &id, from, now, ZONE)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn no_drops_the_question_and_the_day_is_not_offered_again() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, false);
    let now = calendar::now_secs();
    let from = now - 40 * DAY;
    let missed = missed_occurrences(&vault, &id, from, now, ZONE).unwrap();
    catch_up_workflow(&mut vault, &id, vec![secs(&missed[0].at)], now, ZONE).unwrap();
    let wait = questions(&vault).remove(0);
    answer_workflow_wait(&mut vault, &wait.id, false, now, ZONE).unwrap();
    assert!(vault.doc.transactions.is_empty());
    let left = missed_occurrences(&vault, &id, from, now, ZONE).unwrap();
    assert!(!left.contains(&missed[0]), "{left:?}");
}

#[test]
fn a_moment_the_schedule_does_not_plan_is_not_caught_up() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, false);
    let now = calendar::now_secs();
    let missed = missed_occurrences(&vault, &id, now - 60 * DAY, now, ZONE).unwrap();
    let odd = secs(&missed[0].at) + 3600;
    let error = catch_up_workflow(&mut vault, &id, vec![odd], now, ZONE).unwrap_err();
    assert!(invalid(error).starts_with(AS_OF_NOT_MISSED));
    assert!(questions(&vault).is_empty());
}

#[test]
fn the_workday_shift_moves_a_missed_payday_off_the_weekend() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 5, AmountMode::Fixed, false);
    let now = calendar::now_secs();
    let missed = missed_occurrences(&vault, &id, now - 365 * DAY, now, ZONE).unwrap();
    for occurrence in &missed {
        let date = chrono::NaiveDate::parse_from_str(&occurrence.date, "%Y-%m-%d").unwrap();
        assert!(
            chrono::Datelike::weekday(&date).number_from_monday() <= 5,
            "{date} is a weekend"
        );
    }
}

#[test]
fn an_undone_catch_up_takes_its_questions_back_and_the_occurrences_are_missed_again() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Fixed, false);
    let now = calendar::now_secs();
    let from = now - 70 * DAY;
    let missed = missed_occurrences(&vault, &id, from, now, ZONE).unwrap();
    let picks = missed.iter().map(|item| secs(&item.at)).collect();
    let reports = catch_up_workflow(&mut vault, &id, picks, now, ZONE).unwrap();
    let ids: Vec<String> = reports.iter().map(|report| report.run.id.clone()).collect();
    let asked = |vault: &Session| {
        vault
            .doc
            .notification_log
            .iter()
            .filter(|notice| notice.key.starts_with("wf-ask:"))
            .count()
    };
    assert_eq!(asked(&vault), missed.len());
    undo_backdated_runs(&mut vault, &ids).unwrap();
    assert_eq!(asked(&vault), 0);
    assert!(questions(&vault).is_empty());
    assert!(vault.doc.transactions.is_empty());
    assert_eq!(
        missed_occurrences(&vault, &id, from, now, ZONE).unwrap(),
        missed
    );
}

#[test]
fn each_question_of_a_catch_up_is_a_home_to_do_on_its_own_day() {
    use kopek_reports::dashboard_today::{TodayTodoKind, all_today_todos};
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = salary(&mut vault, &card, 1, AmountMode::Varies, false);
    let now = calendar::now_secs();
    let missed = missed_occurrences(&vault, &id, now - 70 * DAY, now, ZONE).unwrap();
    let picks = missed.iter().map(|item| secs(&item.at)).collect();
    catch_up_workflow(&mut vault, &id, picks, now, ZONE).unwrap();
    let days: Vec<Option<String>> = all_today_todos(&vault.books(), now, ZONE, None)
        .into_iter()
        .filter(|todo| todo.kind == TodayTodoKind::Question && todo.source_id == id)
        .map(|todo| todo.date)
        .collect();
    let planned: Vec<Option<String>> = missed.iter().map(|item| Some(item.date.clone())).collect();
    assert_eq!(days, planned);
}

/// Q82: «Запустить задним числом…» from 1 August asks for every payday the schedule would have
/// run since then (the 5th of each month), never for the start day itself; a re-run asks nothing.
#[test]
fn a_backdate_from_a_start_day_asks_for_each_occurrence_since_then() {
    let (_dir, mut vault) = empty_vault();
    let card = card(&mut vault);
    let id = create_automation(
        &mut vault,
        AutomationDraft {
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Зарплата".into(),
            active: true,
            preset: None,
            schedule: Schedule::Monthly { day: 5 },
            starts_at: "2026-11-29T12:00:00Z".into(),
            template: salary_draft(&card, "1000"),
            amount_mode: AmountMode::Fixed,
            workday_shift: WorkdayShift::None,
            property_id: None,
        },
    )
    .unwrap()
    .id;
    let now = secs("2026-11-29T12:00:00Z");
    let start = secs("2026-08-01T00:00:00Z");
    let missed = missed_occurrences(&vault, &id, start, now, ZONE).unwrap();
    let days: Vec<&str> = missed.iter().map(|item| item.date.as_str()).collect();
    assert_eq!(
        days,
        ["2026-08-05", "2026-09-05", "2026-10-05", "2026-11-05"]
    );
    let picks = missed.iter().map(|item| secs(&item.at)).collect();
    let reports = catch_up_workflow(&mut vault, &id, picks, now, ZONE).unwrap();
    assert_eq!(reports.len(), 4);
    let mut dated: Vec<String> = questions(&vault)
        .into_iter()
        .filter_map(|wait| wait.as_of)
        .map(|at| at[..10].to_string())
        .collect();
    dated.sort();
    assert_eq!(dated, days);
    assert!(!dated.iter().any(|day| day == "2026-08-01"));
    assert!(vault.doc.transactions.is_empty());
    assert!(
        missed_occurrences(&vault, &id, start, now, ZONE)
            .unwrap()
            .is_empty()
    );
}
