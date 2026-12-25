//! An automation marked «Необязательно» (a bonus that may not come): a run that books nothing is
//! «не было», never a failure to act on. A plain automation keeps every old row and to-do.

use crate::calendar;
use crate::model::planning::{
    AmountMode, AutomationOutcome, AutomationSpec, RejectReason, Schedule, TransactionDraft,
    WorkdayShift,
};
use crate::model::store::StoreKind;
use crate::model::transaction::{TopupTx, Transaction};
use crate::model::workflow::{RunOutcome, WorkflowRun};
use crate::planning::agenda::UpcomingKind;
use crate::planning::automation_card::{JournalEntry, JournalStatus};
use crate::planning::automations::AutomationDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::planning::automation_card::automation_journal;
use crate::usecases::planning::automations::create_automation;
use crate::usecases::workflow::backdate::{catch_up_workflow, missed_occurrences};
use kopek_reports::dashboard_today::{TodayTodoKind, all_today_todos};
use pretty_assertions::assert_eq;

const DAY: i64 = 86_400;
const ZONE: &str = "UTC";

fn bonus(vault: &mut Session, store: &str, optional: bool) -> String {
    let Transaction::Topup(inner) = income(store, "100", "bonus") else {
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
            optional,
            name: "Премия".into(),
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

fn refused(vault: &mut Session, workflow: &str, outcome: RunOutcome) -> String {
    let id = format!("run-{}", vault.doc.workflow_runs.len());
    vault.doc.workflow_runs.push(WorkflowRun {
        id: id.clone(),
        workflow_id: workflow.into(),
        trigger: "schedule 2026-03-01T09:00:00Z".into(),
        started_at: "2026-03-01T09:00:05Z".into(),
        outcome,
        created: Vec::new(),
        queued: 0,
        trace: Vec::new(),
        dry_run: false,
        planned_date: None,
        as_of: None,
        books_run: None,
    });
    id
}

fn rejected() -> RunOutcome {
    RunOutcome::Rejected {
        reason: RejectReason::Invalid {
            message: "no funds".into(),
        },
        trigger_node: "t".into(),
        planned_at: Some("2026-03-01T09:00:00Z".into()),
    }
}

fn journal_of(vault: &Session, workflow: &str, now: i64) -> Vec<JournalEntry> {
    automation_journal(vault, 50, now, ZONE)
        .into_iter()
        .filter(|row| row.source_id == workflow)
        .collect()
}

fn reject_items(vault: &Session, now: i64) -> usize {
    crate::planning::upcoming::upcoming(&vault.books(), 30, now, ZONE)
        .iter()
        .filter(|item| item.kind == UpcomingKind::RejectedRun)
        .count()
}

#[test]
fn a_refused_run_of_an_optional_automation_is_not_a_to_do_and_reads_as_not_happened() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let id = bonus(&mut vault, &card, true);
    let run = refused(&mut vault, &id, rejected());
    let now = calendar::now_secs();
    assert_eq!(reject_items(&vault, now), 0);
    let rows = journal_of(&vault, &id, now);
    assert_eq!(rows.len(), 1, "{rows:?}");
    assert_eq!(rows[0].status, JournalStatus::Skipped);
    assert_eq!(rows[0].note, "not_happened");
    assert_eq!(
        rows[0].book, None,
        "a run that did not happen has nothing to book"
    );
    let runs = crate::planning::automation_plan::automation_runs(&vault.books(), Some(&id));
    assert_eq!(runs.len(), 1);
    assert_eq!(runs[0].id, run);
    assert_eq!(runs[0].outcome, AutomationOutcome::Skipped);
}

#[test]
fn a_failed_run_of_an_optional_automation_reads_as_not_happened() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let id = bonus(&mut vault, &card, true);
    refused(
        &mut vault,
        &id,
        RunOutcome::Failed {
            message: "boom".into(),
        },
    );
    let rows = journal_of(&vault, &id, calendar::now_secs());
    assert_eq!(rows[0].status, JournalStatus::Skipped);
    assert_eq!(rows[0].note, "not_happened");
    assert_eq!(rows[0].problem, None);
}

#[test]
fn a_refused_run_of_a_plain_automation_stays_a_failure() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let id = bonus(&mut vault, &card, false);
    refused(&mut vault, &id, rejected());
    let now = calendar::now_secs();
    assert_eq!(reject_items(&vault, now), 1);
    let rows = journal_of(&vault, &id, now);
    assert_eq!(rows[0].status, JournalStatus::Rejected);
    assert!(
        rows[0].book.is_some(),
        "a refused plain run can be booked later"
    );
}

#[test]
fn a_no_answer_of_an_optional_automation_reads_as_not_happened() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let id = bonus(&mut vault, &card, true);
    let now = calendar::now_secs();
    let missed = missed_occurrences(&vault, &id, now - 70 * DAY, now, ZONE).unwrap();
    let picks = missed
        .iter()
        .map(|item| crate::time::unix_secs(&item.at).unwrap())
        .collect();
    catch_up_workflow(&mut vault, &id, picks, now, ZONE).unwrap();
    let wait = vault.doc.workflow_waits[0].id.clone();
    crate::usecases::workflow::runs::answer_workflow_wait(&mut vault, &wait, false, now, ZONE)
        .unwrap();
    let rows = journal_of(&vault, &id, now);
    let skipped: Vec<_> = rows
        .iter()
        .filter(|row| row.status == JournalStatus::Skipped)
        .collect();
    assert!(!skipped.is_empty(), "{rows:?}");
    assert!(
        skipped.iter().all(|row| row.note == "not_happened"),
        "{rows:?}"
    );
}

#[test]
fn an_unanswered_question_of_an_optional_automation_lapses_after_its_day() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let optional = bonus(&mut vault, &card, true);
    let plain = bonus(&mut vault, &card, false);
    let now = calendar::now_secs();
    let last_payday = missed_occurrences(&vault, &optional, now - 70 * DAY, now, ZONE)
        .unwrap()
        .iter()
        .map(|item| crate::time::unix_secs(&item.at).unwrap())
        .max()
        .unwrap();
    for id in [&optional, &plain] {
        let missed = missed_occurrences(&vault, id, now - 70 * DAY, now, ZONE).unwrap();
        let picks = missed
            .iter()
            .map(|item| crate::time::unix_secs(&item.at).unwrap())
            .collect();
        catch_up_workflow(&mut vault, id, picks, now, ZONE).unwrap();
    }
    let later = now + 60 * DAY;
    let questions = |id: &str, at: i64| {
        all_today_todos(&vault.books(), at, ZONE, None)
            .into_iter()
            .filter(|todo| todo.kind == TodayTodoKind::Question && todo.source_id == id)
            .count()
    };
    assert!(
        questions(&optional, last_payday + 3_600) > 0,
        "waits while its day is not over"
    );
    assert_eq!(questions(&optional, later), 0);
    assert!(questions(&plain, later) > 0);
    assert!(
        journal_of(&vault, &optional, later)
            .iter()
            .all(|row| row.status == JournalStatus::Skipped && row.note == "not_happened"),
        "{:?}",
        journal_of(&vault, &optional, later)
    );
    assert!(
        journal_of(&vault, &plain, later)
            .iter()
            .all(|row| row.status == JournalStatus::Asking)
    );
}

#[test]
fn an_old_spec_without_the_field_is_not_optional() {
    let spec = AutomationSpec {
        preset: None,
        schedule: Schedule::Monthly { day: 1 },
        starts_at: "2026-01-01T00:00:00Z".into(),
        template: TransactionDraft::Topup(match income("s", "1", "x") {
            Transaction::Topup(inner) => inner,
            _ => unreachable!(),
        }),
        amount_mode: AmountMode::Fixed,
        workday_shift: WorkdayShift::None,
        property_id: None,
        time: None,
        asks: false,
        for_month_offset: None,
        operation_template_id: None,
        mandatory: None,
        optional: true,
    };
    let mut json = serde_json::to_value(&spec).unwrap();
    json.as_object_mut().unwrap().remove("optional");
    let old: AutomationSpec = serde_json::from_value(json).unwrap();
    assert!(!old.optional);
}
