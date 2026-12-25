//! «Записать» on a skipped run (Q123): a monthly expense that asks first, its run on the 20th
//! skipped (answered «нет», refused for want of money, failed), booked later on that day; the
//! undo; refused when the day already has a live operation. And the root cause of «не
//! устанавливается»: «Задним числом» for a repeat goes by the missed list, which left a skipped
//! day out even when the user picked that very day.

use crate::calendar::{self, Calendar};
use crate::error::Error;
use crate::model::planning::{AmountMode, RejectReason, Schedule, TransactionDraft, WorkdayShift};
use crate::model::store::StoreKind;
use crate::model::transaction::{PaymentTx, Transaction};
use crate::model::workflow::{RunOutcome, WaitKind, WorkflowRun};
use crate::planning::automation_card::{JournalStatus, SkippedBook};
use crate::planning::automations::AutomationDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::transactions::add_transaction;
use crate::usecases::planning::automation_card::automation_journal;
use crate::usecases::planning::automations::create_automation;
use crate::usecases::workflow::backdate::{
    AS_OF_ALREADY, catch_up_workflow, missed_occurrences, run_workflow_as_of, undo_backdated_runs,
};
use crate::usecases::workflow::book_skipped::book_skipped_run;
use crate::usecases::workflow::runs::answer_workflow_wait;

const DAY: i64 = 86_400;
const ZONE: &str = "UTC";

fn rent(vault: &mut Session, mode: AmountMode) -> String {
    let card = store(vault, "Card", StoreKind::Bank, None);
    let mut salary = income(&card, "5000", "salary");
    at(&mut salary, "2026-01-01T09:00:00Z");
    add_transaction(vault, salary).unwrap();
    let Transaction::Payment(inner) = payment(&card, "300", "rent") else {
        unreachable!()
    };
    create_automation(
        vault,
        AutomationDraft {
            time: None,
            asks: true,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Аренда".into(),
            active: true,
            preset: None,
            schedule: Schedule::Monthly { day: 20 },
            starts_at: "2026-01-01T00:00:00Z".into(),
            template: TransactionDraft::Payment(PaymentTx { ..inner }),
            amount_mode: mode,
            workday_shift: WorkdayShift::None,
            property_id: None,
        },
    )
    .unwrap()
    .id
}

/// The planned moment of the 20th in the last two months.
fn twentieth(vault: &Session, id: &str, now: i64) -> i64 {
    let missed = missed_occurrences(vault, id, now - 70 * DAY, now, ZONE).unwrap();
    let first = missed.iter().find(|day| day.date.ends_with("-20")).unwrap();
    crate::time::unix_secs(&first.at).unwrap()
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

/// The run on `at` answered «нет»: the answer run is the skipped row.
fn answered_no(vault: &mut Session, id: &str, at: i64, now: i64) -> String {
    run_workflow_as_of(vault, id, at, now, ZONE).unwrap();
    answer(vault, false, now);
    vault.doc.workflow_runs.last().unwrap().id.clone()
}

/// A scheduled run on `at` that ended `outcome` (refused, failed), as the scheduler leaves it.
fn ended(vault: &mut Session, id: &str, at: i64, outcome: RunOutcome) -> String {
    let run = WorkflowRun {
        id: format!("run-{}", vault.doc.workflow_runs.len()),
        workflow_id: id.into(),
        trigger: format!("schedule {}", calendar::iso(at)),
        started_at: calendar::iso(at),
        outcome,
        created: Vec::new(),
        queued: 0,
        trace: Vec::new(),
        dry_run: false,
        planned_date: Some(Calendar::new(ZONE).date_of(at)),
        as_of: None,
        books_run: None,
    };
    vault.doc.workflow_runs.push(run.clone());
    run.id
}

fn refused(vault: &mut Session, id: &str, at: i64) -> String {
    let outcome = RunOutcome::Rejected {
        reason: RejectReason::Invalid {
            message: "no free balance".into(),
        },
        trigger_node: crate::workflow::automation::TRIGGER.into(),
        planned_at: Some(calendar::iso(at)),
    };
    ended(vault, id, at, outcome)
}

fn failed(vault: &mut Session, id: &str, at: i64) -> String {
    let outcome = RunOutcome::Failed {
        message: "boom".into(),
    };
    ended(vault, id, at, outcome)
}

fn row(vault: &Session, run_id: &str) -> crate::planning::automation_card::JournalEntry {
    automation_journal(vault, 100, 0, "UTC")
        .into_iter()
        .find(|entry| entry.id == run_id)
        .unwrap()
}

fn day_of_tx(vault: &Session, tx_id: &str) -> String {
    let tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == tx_id)
        .unwrap();
    tx.meta().timestamp[..10].to_string()
}

fn books_and_undoes(skip: fn(&mut Session, &str, i64, i64) -> String) {
    let (_dir, mut vault) = empty_vault();
    let id = rent(&mut vault, AmountMode::Fixed);
    let now = calendar::now_secs();
    let at = twentieth(&vault, &id, now);
    let day = calendar::iso(at)[..10].to_string();
    let skipped = skip(&mut vault, &id, at, now);
    let before = row(&vault, &skipped);
    assert_ne!(before.status, JournalStatus::Done);
    assert_eq!(before.book, Some(SkippedBook::Available));

    let reports = book_skipped_run(&mut vault, &skipped, None, now, ZONE).unwrap();
    let booked = row(&vault, &skipped);
    assert_eq!(booked.status, JournalStatus::Done);
    assert!(booked.booked_late_at.is_some());
    assert_eq!(booked.book, None);
    assert_eq!(booked.tx_ids.len(), 1);
    assert_eq!(day_of_tx(&vault, &booked.tx_ids[0]), day);
    // No question is left, and the two runs it made are not rows of their own.
    assert!(vault.doc.workflow_waits.is_empty());
    let journal = automation_journal(&vault, 100, 0, "UTC");
    assert!(
        reports
            .iter()
            .all(|report| journal.iter().all(|entry| entry.id != report.run.id))
    );

    let ids: Vec<String> = reports.iter().map(|report| report.run.id.clone()).collect();
    undo_backdated_runs(&mut vault, &ids).unwrap();
    assert!(
        vault
            .doc
            .transactions
            .iter()
            .all(|tx| tx.meta().id != booked.tx_ids[0])
    );
    let back = row(&vault, &skipped);
    assert_eq!(back.status, before.status);
    assert_eq!(back.book, Some(SkippedBook::Available));
}

#[test]
fn a_run_answered_no_is_booked_later_and_undone() {
    books_and_undoes(answered_no);
}

#[test]
fn a_run_refused_for_want_of_money_is_booked_later_and_undone() {
    books_and_undoes(|vault, id, at, _| refused(vault, id, at));
}

#[test]
fn a_failed_run_is_booked_later_and_undone() {
    books_and_undoes(|vault, id, at, _| failed(vault, id, at));
}

#[test]
fn a_repeat_whose_amount_differs_books_the_amount_put_in() {
    let (_dir, mut vault) = empty_vault();
    let id = rent(&mut vault, AmountMode::Varies);
    let now = calendar::now_secs();
    let at = twentieth(&vault, &id, now);
    let skipped = answered_no(&mut vault, &id, at, now);
    book_skipped_run(&mut vault, &skipped, Some(amount("412")), now, ZONE).unwrap();
    let booked = row(&vault, &skipped);
    let tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == booked.tx_ids[0])
        .unwrap();
    let Transaction::Payment(paid) = tx else {
        panic!("expected a payment")
    };
    assert_eq!(paid.amount, amount("412"));
}

#[test]
fn a_skipped_day_with_a_live_operation_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let id = rent(&mut vault, AmountMode::Fixed);
    let now = calendar::now_secs();
    let at = twentieth(&vault, &id, now);
    let skipped = refused(&mut vault, &id, at);
    // Booked some other way: «Задним числом» for that day, answered «да».
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    answer(&mut vault, true, now);
    assert_eq!(row(&vault, &skipped).book, Some(SkippedBook::DayTaken));
    let booked = vault.doc.transactions.len();
    let Error::InvalidInput(message) =
        book_skipped_run(&mut vault, &skipped, None, now, ZONE).unwrap_err()
    else {
        panic!("expected a refusal")
    };
    assert!(message.starts_with(AS_OF_ALREADY), "{message}");
    assert_eq!(vault.doc.transactions.len(), booked);
}

#[test]
fn a_run_booked_later_cannot_be_booked_twice() {
    let (_dir, mut vault) = empty_vault();
    let id = rent(&mut vault, AmountMode::Fixed);
    let now = calendar::now_secs();
    let at = twentieth(&vault, &id, now);
    let skipped = failed(&mut vault, &id, at);
    book_skipped_run(&mut vault, &skipped, None, now, ZONE).unwrap();
    assert!(book_skipped_run(&mut vault, &skipped, None, now, ZONE).is_err());
}

fn refused_in_upcoming(vault: &Session, now: i64) -> usize {
    crate::planning::upcoming::upcoming(&vault.books(), 30, now, ZONE)
        .iter()
        .filter(|item| item.kind == crate::planning::agenda::UpcomingKind::RejectedRun)
        .count()
}

/// «Записать» leaves the refused run as it was, yet its occasion is booked: the payments calendar
/// must not keep calling it «не прошёл» (owner, 04.12: the salary booked later stayed missed).
#[test]
fn a_refused_run_booked_later_leaves_the_upcoming_list_and_returns_with_the_deletion() {
    let (_dir, mut vault) = empty_vault();
    let id = rent(&mut vault, AmountMode::Varies);
    let now = calendar::now_secs();
    let at = twentieth(&vault, &id, now);
    let skipped = refused(&mut vault, &id, at);
    assert_eq!(refused_in_upcoming(&vault, now), 1);

    let reports = book_skipped_run(&mut vault, &skipped, Some(amount("777")), now, ZONE).unwrap();
    assert_eq!(refused_in_upcoming(&vault, now), 0);

    let ids: Vec<String> = reports.iter().map(|report| report.run.id.clone()).collect();
    undo_backdated_runs(&mut vault, &ids).unwrap();
    assert_eq!(refused_in_upcoming(&vault, now), 1);
}

/// The root cause of Q123: picking the skipped day itself as «Начиная с» listed nothing for it, so
/// «Задним числом» had no question to create. Now the start day is offered, marked skipped.
#[test]
fn backdate_from_the_skipped_day_offers_that_day() {
    for skip in [
        answered_no as fn(&mut Session, &str, i64, i64) -> String,
        |vault, id, at, _| refused(vault, id, at),
        |vault, id, at, _| failed(vault, id, at),
    ] {
        let (_dir, mut vault) = empty_vault();
        let id = rent(&mut vault, AmountMode::Fixed);
        let now = calendar::now_secs();
        let at = twentieth(&vault, &id, now);
        skip(&mut vault, &id, at, now);
        let start = Calendar::new(ZONE).start_of(Calendar::new(ZONE).date_of(at));
        let missed = missed_occurrences(&vault, &id, start, now, ZONE).unwrap();
        let first = missed.first().unwrap();
        assert_eq!(first.at, calendar::iso(at));
        assert!(first.skipped);
        assert!(missed[1..].iter().all(|day| !day.skipped));
        // From an earlier day the skipped day is not offered by itself.
        let earlier = missed_occurrences(&vault, &id, start - 5 * DAY, now, ZONE).unwrap();
        assert!(earlier.iter().all(|day| day.at != first.at));
        catch_up_workflow(&mut vault, &id, vec![at], now, ZONE).unwrap();
        answer(&mut vault, true, now);
        assert!(
            missed_occurrences(&vault, &id, start, now, ZONE)
                .unwrap()
                .iter()
                .all(|day| day.at != first.at)
        );
    }
}

/// «Отменить запись» in the journal menu deletes the operation: the run reads skipped again and
/// «Записать» books it back.
#[test]
fn a_run_whose_operation_was_deleted_reads_skipped_and_books_again() {
    let (_dir, mut vault) = empty_vault();
    let id = rent(&mut vault, AmountMode::Fixed);
    let now = calendar::now_secs();
    let at = twentieth(&vault, &id, now);
    run_workflow_as_of(&mut vault, &id, at, now, ZONE).unwrap();
    answer(&mut vault, true, now);
    let done = vault.doc.workflow_runs.last().unwrap().id.clone();
    let booked = row(&vault, &done);
    assert_eq!(booked.status, JournalStatus::Done);
    assert_eq!(booked.book, None);
    crate::usecases::money::bulk::delete_transactions(&mut vault, &booked.tx_ids).unwrap();
    let deleted = row(&vault, &done);
    assert_eq!(deleted.status, JournalStatus::Skipped);
    assert_eq!(
        deleted.note,
        crate::planning::automation_card::OPERATION_DELETED
    );
    assert_eq!(deleted.book, Some(SkippedBook::Available));
    book_skipped_run(&mut vault, &done, None, now, ZONE).unwrap();
    assert_eq!(row(&vault, &done).status, JournalStatus::Done);
    assert!(row(&vault, &done).booked_late_at.is_some());
}
