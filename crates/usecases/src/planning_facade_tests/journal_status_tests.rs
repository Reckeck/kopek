//! Q84: every run leaves a journal row — a «Нет» answer reads as skipped, an undone back-dated run
//! as cancelled, and a run that booked operations names them so the row can open them.

use crate::calendar;
use crate::model::planning::{AmountMode, Schedule, TransactionDraft, WorkdayShift};
use crate::model::store::StoreKind;
use crate::model::transaction::{TopupTx, Transaction};
use crate::planning::automation_card::{JournalEntry, JournalStatus};
use crate::planning::automations::AutomationDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::planning::automation_card::automation_journal;
use crate::usecases::planning::automations::create_automation;
use crate::usecases::workflow::backdate::{
    catch_up_workflow, missed_occurrences, undo_backdated_runs,
};
use crate::usecases::workflow::runs::answer_workflow_wait;
use crate::workflow::model::WaitKind;
use pretty_assertions::assert_eq;

const DAY: i64 = 86_400;
const ZONE: &str = "UTC";

fn salary(vault: &mut Session, store: &str) -> String {
    let Transaction::Topup(inner) = income(store, "1000", "salary") else {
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

/// A salary with two missed paydays caught up: two questions «Записать?».
fn caught_up(vault: &mut Session) -> (String, Vec<String>, i64) {
    let card = store(vault, "Card", StoreKind::Bank, None);
    let id = salary(vault, &card);
    let now = calendar::now_secs();
    let missed = missed_occurrences(vault, &id, now - 70 * DAY, now, ZONE).unwrap();
    let picks = missed
        .iter()
        .map(|item| crate::time::unix_secs(&item.at).unwrap())
        .collect();
    let reports = catch_up_workflow(vault, &id, picks, now, ZONE).unwrap();
    let runs = reports.iter().map(|report| report.run.id.clone()).collect();
    (id, runs, now)
}

fn question_ids(vault: &Session) -> Vec<String> {
    vault
        .doc
        .workflow_waits
        .iter()
        .filter(|wait| wait.kind == WaitKind::Confirm)
        .map(|wait| wait.id.clone())
        .collect()
}

fn rows_of(vault: &Session, workflow: &str) -> Vec<JournalEntry> {
    automation_journal(vault, 50, 0, "UTC")
        .into_iter()
        .filter(|row| row.source_id == workflow)
        .collect()
}

#[test]
fn a_no_answer_leaves_a_skipped_row_that_says_so() {
    let (_dir, mut vault) = empty_vault();
    let (id, _, now) = caught_up(&mut vault);
    let wait = question_ids(&vault).remove(0);
    answer_workflow_wait(&mut vault, &wait, false, now, ZONE).unwrap();
    let skipped: Vec<_> = rows_of(&vault, &id)
        .into_iter()
        .filter(|row| row.status == JournalStatus::Skipped)
        .collect();
    assert_eq!(skipped.len(), 1, "{:?}", rows_of(&vault, &id));
    assert_eq!(skipped[0].note, "answered_no");
    assert!(skipped[0].as_of.is_some());
}

#[test]
fn an_undone_back_dated_run_stays_in_the_journal_as_cancelled() {
    let (_dir, mut vault) = empty_vault();
    let (id, runs, _) = caught_up(&mut vault);
    undo_backdated_runs(&mut vault, &runs).unwrap();
    let rows = rows_of(&vault, &id);
    assert_eq!(rows.len(), runs.len(), "{rows:?}");
    assert!(
        rows.iter()
            .all(|row| row.status == JournalStatus::Cancelled),
        "{rows:?}"
    );
    assert!(
        rows.iter()
            .all(|row| row.wait_id.is_none() && row.tx_ids.is_empty())
    );
    let now = calendar::now_secs();
    let missed = missed_occurrences(&vault, &id, now - 70 * DAY, now, ZONE).unwrap();
    assert_eq!(
        missed.len(),
        runs.len(),
        "the cancelled paydays are missed again"
    );
}

#[test]
fn a_yes_answer_row_names_the_operation_it_booked() {
    let (_dir, mut vault) = empty_vault();
    let (id, _, now) = caught_up(&mut vault);
    let wait = question_ids(&vault).remove(0);
    let report = answer_workflow_wait(&mut vault, &wait, true, now, ZONE).unwrap();
    let done = rows_of(&vault, &id)
        .into_iter()
        .find(|row| row.status == JournalStatus::Done)
        .unwrap();
    assert_eq!(done.tx_ids, report.run.created);
    assert_eq!(done.tx_ids.len(), 1);
}
