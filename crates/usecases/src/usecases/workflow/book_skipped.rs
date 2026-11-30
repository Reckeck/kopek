//! «Записать» on a skipped run of a repeat (owner request Q123): a run answered «нет», refused for
//! want of money, failed, stopped or dropped books its planned day now, without asking again — the
//! user is answering at this moment. It goes the «Задним числом» way: a question as of the planned
//! moment (refused when the day already has a live operation of the repeat), answered «да» at once
//! (at the amount put in for a repeat whose amount differs). Both new runs carry `books_run`, so
//! the journal shows the skipped run as «записано позже» and hides them; the skipped run itself
//! stays as it was. The undo is [`super::backdate::undo_backdated_runs`] of the runs returned: the
//! operation goes and the run reads «пропущено» again.

use crate::Amount;
use crate::calendar::Calendar;
use crate::error::{Error, Result};
use crate::service::Session;
use crate::time::unix_secs;
use crate::workflow::exec::RunReport;
use crate::workflow::model::{RunOutcome, WaitKind, WorkflowRun};
use crate::workflow::service::marks;
use crate::workflow::service::records::workflow as workflow_record;

use super::backdate::{AS_OF_ALREADY, answer_with_amount, day_taken, run_workflow_as_of};
use super::runs::commit_applied;
use crate::planning::automation_card::{
    CANCELLED_REASON, SkippedBook, answered_no, booked_late, operations_deleted,
};

/// The error of a run that is not a skipped run of a repeat: `book_not_skipped`.
pub const BOOK_NOT_SKIPPED: &str = "book_not_skipped";

/// A run of a repeat that did not book its day: answered «нет», refused, failed, stopped or dropped
/// (not one taken back by «Отменить», not one booked later already).
pub fn is_skipped(run: &WorkflowRun) -> bool {
    if run.dry_run || run.books_run.is_some() {
        return false;
    }
    match &run.outcome {
        RunOutcome::Done => answered_no(run),
        RunOutcome::Rejected { .. } | RunOutcome::Failed { .. } | RunOutcome::Stopped { .. } => {
            true
        }
        RunOutcome::Dropped { reason } => reason != CANCELLED_REASON,
        _ => false,
    }
}

/// The moment the skipped run was planned for: its `as_of`, the refused moment, the moment of its
/// schedule trigger, else noon of its planned day.
fn planned_moment(run: &WorkflowRun, cal: &Calendar) -> Option<i64> {
    let from_trigger = || {
        let label = run.trigger.strip_prefix("schedule ")?;
        unix_secs(label.split_whitespace().next()?)
    };
    let refused = match &run.outcome {
        RunOutcome::Rejected {
            planned_at: Some(at),
            ..
        } => unix_secs(at),
        _ => None,
    };
    run.as_of
        .as_deref()
        .and_then(unix_secs)
        .or(refused)
        .or_else(from_trigger)
        .filter(|at| run.planned_date.is_none_or(|date| cal.date_of(*at) == date))
        .or_else(|| {
            let date = run.planned_date?;
            Some(cal.at_local(date, 12))
        })
}

/// A skipped run, or a run whose operations were all deleted since («Отменить запись»).
fn skipped_in(vault: &Session, run: &WorkflowRun) -> bool {
    is_skipped(run)
        || (!run.dry_run
            && run.books_run.is_none()
            && run.outcome == RunOutcome::Done
            && operations_deleted(&vault.doc, run))
}

/// What «Записать» offers on a journal row of `run`: `None` for a run that is not a skipped run of
/// a repeat or has no planned day.
pub fn book_state(vault: &Session, run: &WorkflowRun, zone: &str) -> Option<SkippedBook> {
    if !skipped_in(vault, run) || booked_late(&vault.doc, run).is_some() {
        return None;
    }
    let workflow = workflow_record(&vault.doc, &run.workflow_id).ok()?;
    workflow.automation.as_ref()?;
    let zone = vault
        .doc
        .settings
        .schedule_timezone
        .clone()
        .unwrap_or_else(|| zone.to_string());
    let cal = Calendar::new(&zone);
    let at = planned_moment(run, &cal)?;
    Some(if day_taken(vault, &workflow.id, cal.date_of(at), &cal) {
        SkippedBook::DayTaken
    } else {
        SkippedBook::Available
    })
}

/// «Записать»: book the skipped run's planned day now. Returns the two runs made (the question as
/// of that moment and its «да»), for the undo.
pub fn book_skipped_run(
    vault: &mut Session,
    run_id: &str,
    amount: Option<Amount>,
    now: i64,
    zone: &str,
) -> Result<Vec<RunReport>> {
    let run = vault
        .doc
        .workflow_runs
        .iter()
        .find(|run| run.id == run_id)
        .cloned()
        .ok_or_else(|| Error::Missing(format!("workflow run {run_id}")))?;
    let not_skipped = || Error::InvalidInput(format!("{BOOK_NOT_SKIPPED}: {run_id}"));
    let workflow = workflow_record(&vault.doc, &run.workflow_id)?;
    if workflow.automation.is_none() || !skipped_in(vault, &run) {
        return Err(not_skipped());
    }
    if booked_late(&vault.doc, &run).is_some() {
        return Err(Error::InvalidInput(format!(
            "{AS_OF_ALREADY}: run {run_id} already booked"
        )));
    }
    let zone = marks::schedule_zone(&mut vault.doc, zone);
    let at = planned_moment(&run, &Calendar::new(&zone)).ok_or_else(not_skipped)?;
    let asked = run_workflow_as_of(vault, &workflow.id, at, now, &zone)?;
    let wait_id = vault
        .doc
        .workflow_waits
        .iter()
        .find(|wait| wait.run_id == asked.run.id && wait.kind == WaitKind::Confirm)
        .map(|wait| wait.id.clone())
        .ok_or_else(|| Error::Missing(format!("question of run {}", asked.run.id)))?;
    let answered = match amount {
        Some(amount) => answer_with_amount(vault, &wait_id, amount, now, &zone)?,
        None => super::runs::answer_workflow_wait(vault, &wait_id, true, now, &zone)?,
    };
    let made = [asked.run.id.clone(), answered.run.id.clone()];
    let notice = format!("wf-ask:{wait_id}");
    vault.run(|tx| {
        tx.doc_mut()
            .notification_log
            .retain(|logged| logged.key != notice);
        for id in &made {
            tx.collection::<WorkflowRun>()
                .update(id, |made| made.books_run = Some(run_id.to_string()))?;
        }
        Ok(())
    })?;
    commit_applied(vault)?;
    let mut reports = vec![asked, answered];
    for report in &mut reports {
        report.run.books_run = Some(run_id.to_string());
    }
    Ok(reports)
}
