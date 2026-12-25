//! «Задним числом» once (Q109, Q118): a single past moment is refused when the automation has a
//! live operation it booked, an open question or a run that did its job without an operation on
//! that local day (one per day per automation); a day answered «нет», refused for want of money or
//! whose operation was deleted is free again. A scheme runs once per moment.

use serde_json::json;

use crate::calendar;
use crate::error::Error;
use crate::model::planning::{AmountMode, Schedule, TransactionDraft, WorkdayShift};
use crate::model::store::StoreKind;
use crate::model::transaction::{TopupTx, Transaction};
use crate::planning::automations::AutomationDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::bulk::delete_transactions;
use crate::usecases::planning::automations::create_automation;
use crate::usecases::workflow::backdate::{
    AS_OF_ALREADY, missed_occurrences, run_workflow_as_of, taken_days,
};
use crate::usecases::workflow::runs::answer_workflow_wait;
use crate::workflow::model::{RunOutcome, WaitKind};
use crate::workflow::service::records::WorkflowDraft;

const DAY: i64 = 86_400;
const ZONE: &str = "UTC";

fn salary(vault: &mut Session) -> String {
    let card = store(vault, "Card", StoreKind::Bank, None);
    let Transaction::Topup(inner) = income(&card, "1000", "salary") else {
        unreachable!()
    };
    create_automation(
        vault,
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
            schedule: Schedule::Monthly { day: 1 },
            starts_at: crate::model::vault::now_iso(),
            template: TransactionDraft::Topup(TopupTx { ..inner }),
            amount_mode: AmountMode::Fixed,
            workday_shift: WorkdayShift::Back,
            property_id: None,
        },
    )
    .unwrap()
    .id
}

fn refusal(error: Error) -> String {
    match error {
        Error::InvalidInput(message) => message,
        other => panic!("expected InvalidInput, got {other:?}"),
    }
}

/// The first planned occurrence of the salary in the last two months.
fn planned(vault: &Session, id: &str, now: i64) -> i64 {
    let missed = missed_occurrences(vault, id, now - 70 * DAY, now, ZONE).unwrap();
    crate::time::unix_secs(&missed[0].at).unwrap()
}

fn answer(vault: &mut Session, yes: bool, now: i64) {
    let wait = vault
        .doc
        .workflow_waits
        .iter()
        .find(|wait| wait.kind == WaitKind::Confirm)
        .cloned()
        .unwrap();
    answer_workflow_wait(vault, &wait.id, yes, now, ZONE).unwrap();
}

fn asked_count(vault: &Session) -> usize {
    vault
        .doc
        .workflow_waits
        .iter()
        .filter(|wait| wait.kind == WaitKind::Confirm)
        .count()
}

#[test]
fn a_planned_day_already_done_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    answer(&mut vault, true, now);
    let booked = vault.doc.transactions.len();
    let error = run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap_err();
    let date = calendar::Calendar::new(ZONE).date_of(at).format("%Y-%m-%d");
    assert_eq!(
        refusal(error),
        format!("{AS_OF_ALREADY}: {date} already run")
    );
    // Another hour of the same day is the same day.
    let later = run_workflow_as_of(&mut vault, &id, at + 3600, now, ZONE).unwrap_err();
    assert!(refusal(later).starts_with(AS_OF_ALREADY));
    assert_eq!(vault.doc.transactions.len(), booked);
    assert_eq!(asked_count(&vault), 0);
}

#[test]
fn a_planned_day_still_waiting_for_an_answer_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    let error = run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap_err();
    assert!(refusal(error).starts_with(AS_OF_ALREADY));
    assert_eq!(asked_count(&vault), 1);
}

fn day_of(at: i64) -> String {
    calendar::Calendar::new(ZONE)
        .date_of(at)
        .format("%Y-%m-%d")
        .to_string()
}

fn taken(vault: &Session, id: &str, now: i64) -> Vec<String> {
    taken_days(vault, id, now - 70 * DAY, now, ZONE).unwrap()
}

#[test]
fn a_planned_day_answered_no_is_free_again() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    answer(&mut vault, false, now);
    let runs = vault.doc.workflow_runs.len();
    assert!(!taken(&vault, &id, now).contains(&day_of(at)));
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    assert_eq!(asked_count(&vault), 1);
    // The «нет» run stays in the journal as it was.
    assert_eq!(vault.doc.workflow_runs.len(), runs + 1);
}

#[test]
fn the_catch_up_does_not_offer_a_day_answered_no() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    answer(&mut vault, false, now);
    let missed = missed_occurrences(&vault, &id, now - 70 * DAY, now, ZONE).unwrap();
    // Only as the start day itself is it offered again, marked skipped (Q123).
    assert!(
        missed
            .iter()
            .all(|occurrence| occurrence.date != day_of(at) || occurrence.skipped)
    );
}

#[test]
fn a_planned_day_whose_operation_was_deleted_is_free_again() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    answer(&mut vault, true, now);
    assert_eq!(taken(&vault, &id, now), vec![day_of(at)]);
    let booked: Vec<String> = vault
        .doc
        .workflow_runs
        .iter()
        .flat_map(|run| run.created.clone())
        .collect();
    assert!(!booked.is_empty());
    delete_transactions(&mut vault, &booked).unwrap();
    assert!(taken(&vault, &id, now).is_empty());
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    assert_eq!(asked_count(&vault), 1);
}

#[test]
fn a_planned_day_refused_for_want_of_money_is_free_again() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    let run = vault.doc.workflow_runs.last_mut().unwrap();
    run.outcome = RunOutcome::Rejected {
        reason: crate::model::planning::RejectReason::Invalid {
            message: "no free balance".into(),
        },
        trigger_node: crate::workflow::automation::TRIGGER.into(),
        planned_at: Some(crate::calendar::iso(at)),
    };
    vault.doc.workflow_waits.clear();
    assert!(!taken(&vault, &id, now).contains(&day_of(at)));
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    assert_eq!(asked_count(&vault), 1);
}

#[test]
fn an_open_question_is_listed_as_taken() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    assert_eq!(taken(&vault, &id, now), vec![day_of(at)]);
}

#[test]
fn a_free_planned_day_is_allowed() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let at = planned(&vault, &id, now);
    assert!(run_workflow_as_of(&mut vault, &id, at, now, ZONE).is_ok());
    assert_eq!(asked_count(&vault), 1);
}

#[test]
fn an_extra_day_is_allowed_once() {
    let (_dir, mut vault) = empty_vault();
    let id = salary(&mut vault);
    let now = calendar::now_secs();
    let extra = planned(&vault, &id, now) + 3 * DAY;
    assert!(run_workflow_as_of(&mut vault, &id, extra, now, ZONE).is_ok());
    let error = run_workflow_as_of(&mut vault, &id, extra + 1800, now, ZONE).unwrap_err();
    assert!(refusal(error).starts_with(AS_OF_ALREADY));
    assert_eq!(asked_count(&vault), 1);
}

fn scheme(vault: &mut Session) -> String {
    let card = store(vault, "Card", StoreKind::Bank, None);
    let graph = json!({
        "version": 1,
        "nodes": [
            { "id": "start", "kind": "trigger.manual", "params": {} },
            { "id": "pay", "kind": "action.transaction", "params": {
                "tx_kind": "topup", "amount": "100", "asset": "RUB",
                "account": { "store": card } } },
        ],
        "edges": [
            { "id": "e1", "from": "start", "from_port": "out", "to": "pay", "to_port": "in" },
        ],
    });
    let draft = WorkflowDraft {
        name: "Bonus".into(),
        description: String::new(),
        active: true,
        graph: graph.to_string(),
        react_to_workflows: false,
        max_amount: None,
        max_amount_currency: None,
    };
    let now = calendar::now_secs();
    crate::usecases::workflow::records::save_workflow(vault, None, draft, now)
        .unwrap()
        .workflow
        .id
}

#[test]
fn a_scheme_runs_once_per_moment() {
    let (_dir, mut vault) = empty_vault();
    let id = scheme(&mut vault);
    let now = calendar::now_secs();
    let at = (now - 10 * DAY) / 60 * 60;
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    let error = run_workflow_as_of(&mut vault, &id, at + 30, now, ZONE).unwrap_err();
    assert!(refusal(error).starts_with(AS_OF_ALREADY));
    // Another minute of the same day is another moment.
    assert!(run_workflow_as_of(&mut vault, &id, at + 60, now, ZONE).is_ok());
}
