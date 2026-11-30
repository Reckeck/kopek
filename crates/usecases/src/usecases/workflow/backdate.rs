//! «Задним числом» (owner request Q62, reworked 29.11): an automation or a scheme run as of a past
//! moment, and the catch-up of the planned moments of a repeat that never ran, do not book
//! anything by themselves. Each moment becomes the question a live run asks when it needs the
//! user («Записать?»): a run as of that moment that sleeps before its first step, with `as_of` on
//! its journal entry and on its wait. Nothing is written until the user answers; «yes» books the
//! operation on that day (the amount the user put in for a repeat whose amount differs, see
//! [`answer_with_amount`]), «no» drops it.
//!
//! A back-dated question has no deadline: it waits until answered. The repeat's planned local
//! date is stamped on the run, so neither the scheduler nor a later catch-up offers that day again.
//! Every batch is tried on a copy of the vault first: a refused moment (in the future, before an
//! account the run books on was opened, not a missed occurrence) creates nothing at all.

use std::collections::{BTreeMap, HashSet};

use serde_json::{Map, Value, json};

use crate::Amount;
use crate::calendar::{Calendar, iso};
use crate::error::{Error, Result};
pub use crate::ipc_contract::MissedOccurrence;
use crate::model::transaction::Transaction;
use crate::service::Session;
use crate::time::unix_secs;
use crate::usecases::planning::automation_rules::{Confirmation, run_graph};
use crate::workflow::exec::{self, RunContext, RunMode, RunReport};
use crate::workflow::graph::{Edge, Graph, Node};
use crate::workflow::model::{
    QueuedActions, RunOutcome, WaitKind, Workflow, WorkflowRun, WorkflowWait,
};
use crate::workflow::nodes::triggers::schedule_moments_limited;
use crate::workflow::service::marks;
use crate::workflow::service::records::workflow as workflow_record;
use crate::workflow::service::runs::{
    WorkflowPass, booked_moments, context, pick_trigger, sample_trigger_values, stamp_planned_date,
    trigger_label,
};
use crate::workflow::types::WfValue;
use crate::workflow::validate::validate;
use crate::workflow::{IssueLevel, automation};

use super::runs::{commit_applied, forget_wait, keep_run, link_to_property};
use crate::planning::automation_card::{CANCELLED_REASON, answered_no};

/// The error of a moment after now; the message starts with it (the screen words it).
pub const AS_OF_FUTURE: &str = "as_of_future";
/// The error of a moment before an account the run books on was opened: `as_of_before_account:
/// <account name>`.
pub const AS_OF_BEFORE_ACCOUNT: &str = "as_of_before_account";
/// The error of a catch-up moment that is not a missed occurrence (already run or asked, or not
/// planned).
pub const AS_OF_NOT_MISSED: &str = "as_of_not_missed";
/// The error of a single moment the automation already covers on that local day (a live operation
/// it booked, an open question, or a run that did its job without an operation), or for a scheme
/// the same as of that minute:
/// `as_of_already: <date> already run`.
pub const AS_OF_ALREADY: &str = "as_of_already";
/// The error of a catch-up for a workflow that is not a repeat on a schedule.
pub const AS_OF_NO_SCHEDULE: &str = "as_of_no_schedule";
/// Most missed occurrences one listing (and one catch-up) holds.
pub const MAX_MISSED: usize = 120;
/// The node a back-dated run sleeps at when its graph would not ask by itself.
pub const AS_OF_ASK: &str = "as_of_ask";
/// The category of the operation that opens an account: before it, the account did not exist.
const OPENING_CATEGORY: &str = "opening_balance";
const YEAR_SECS: i64 = 366 * 86_400;

/// What one workflow runs as of a past moment: the record, the graph it runs (asking first) and
/// the trigger it starts from (a repeat's schedule, else the one a run by hand starts from).
struct Target {
    workflow: Workflow,
    graph: Graph,
    trigger: Node,
}

fn target(vault: &Session, id: &str) -> Result<Target> {
    let workflow = workflow_record(&vault.doc, id)?;
    let graph = run_graph(&vault.doc, &workflow)?;
    if let Some(issue) = validate(&graph)
        .into_iter()
        .find(|issue| issue.level == IssueLevel::Error)
    {
        return Err(Error::InvalidInput(issue.text_en));
    }
    let trigger = match &workflow.automation {
        Some(_) => graph
            .node(automation::TRIGGER)
            .cloned()
            .ok_or_else(|| Error::Missing(format!("trigger {}", automation::TRIGGER)))?,
        None => pick_trigger(&graph, None)?,
    };
    Ok(Target {
        workflow,
        graph,
        trigger,
    })
}

/// The graph with a «Wait for confirmation» right after the trigger, unless the trigger already
/// leads straight into one: the back-dated run asks before it does anything.
pub fn asking_graph(graph: &Graph, trigger_id: &str) -> Graph {
    let starts = |edge: &&Edge| edge.from == trigger_id && edge.from_port == "out";
    let asks_first = graph.edges.iter().filter(starts).all(|edge| {
        graph
            .node(&edge.to)
            .is_some_and(|node| node.kind == "action.confirm" && !node.disabled)
    }) && graph.edges.iter().any(|edge| starts(&edge));
    if asks_first {
        return graph.clone();
    }
    let mut asked = graph.clone();
    for edge in asked
        .edges
        .iter_mut()
        .filter(|edge| edge.from == trigger_id && edge.from_port == "out")
    {
        edge.from = AS_OF_ASK.to_string();
        edge.from_port = "true".to_string();
        edge.id = format!("{AS_OF_ASK}.true>{}.{}", edge.to, edge.to_port);
    }
    let position = graph
        .node(trigger_id)
        .map(|node| node.position.clone())
        .unwrap_or_default();
    asked.nodes.push(Node {
        id: AS_OF_ASK.to_string(),
        kind: "action.confirm".to_string(),
        params: Map::from_iter([("question".to_string(), Value::String(String::new()))]),
        position,
        disabled: false,
        label: String::new(),
    });
    asked.edges.push(Edge {
        id: format!("{trigger_id}.out>{AS_OF_ASK}.in"),
        from: trigger_id.to_string(),
        from_port: "out".to_string(),
        to: AS_OF_ASK.to_string(),
        to_port: "in".to_string(),
    });
    asked
}

/// The zone the dates of the schedules are cut in: the one stored, else the device's.
fn schedule_zone(vault: &Session, zone: &str) -> String {
    vault
        .doc
        .settings
        .schedule_timezone
        .clone()
        .unwrap_or_else(|| zone.to_string())
}

/// The question a back-dated run asks, in the language of the device: the day it is for.
fn question_for(vault: &Session, at: i64, zone: &str) -> String {
    let day = Calendar::new(zone).date_of(at);
    if crate::usecases::sync::peer_sync::notice_in_russian(vault) {
        format!("Записать за {}?", day.format("%d.%m.%Y"))
    } else {
        format!("Record it for {}?", day.format("%Y-%m-%d"))
    }
}

/// The context of a run as of `at`: the clock reads `at`, a schedule fires at `at`.
fn as_of_context(vault: &Session, target: &Target, at: i64, zone: &str) -> RunContext {
    let trigger = &target.trigger;
    let mut ctx = context(&target.workflow, trigger, at, zone);
    ctx.trigger_label = trigger_label(&trigger.kind, &format!("as of {}", iso(at)));
    ctx.trigger_values = if trigger.kind == "trigger.schedule" {
        BTreeMap::from([("at".to_string(), WfValue::Date(iso(at)))])
    } else {
        sample_trigger_values(vault, &vault.doc.transactions, trigger, at, zone)
    };
    ctx.mode = RunMode::Live;
    ctx
}

/// Shift an RFC3339 deadline set as of `at` to count from `now`; empty stays empty.
fn shifted(deadline: &str, at: i64, now: i64) -> String {
    unix_secs(deadline).map_or_else(|| deadline.to_string(), |secs| iso(now + (secs - at)))
}

/// Mark a run made as of `at` (at the real moment `now`): the journal says when it ran and as of
/// when; a wait it left goes on as of `at`, a timer counts from now.
pub(super) fn stamp_report(report: &mut RunReport, at: i64, now: i64) {
    report.run.as_of = Some(iso(at));
    report.run.started_at = iso(now);
    if let RunOutcome::Waiting { until } = &mut report.run.outcome {
        *until = shifted(until, at, now);
    }
    if let Some(wait) = &mut report.wait {
        wait.as_of = Some(iso(at));
        wait.resume_at = shifted(&wait.resume_at, at, now);
        wait.created_at = iso(now);
    }
}

/// A back-dated question waits until it is answered: no deadline counts it as «no».
fn without_deadline(report: &mut RunReport) {
    if let RunOutcome::Asking { until, .. } = &mut report.run.outcome {
        *until = None;
    }
    if let Some(wait) = &mut report.wait
        && wait.kind == WaitKind::Confirm
    {
        wait.resume_at = String::new();
    }
}

/// The moment a sleeping run goes on as of: its `as_of`, for a wait of a back-dated run.
pub(super) fn wait_as_of(wait: &WorkflowWait) -> Option<i64> {
    wait.as_of.as_deref().and_then(unix_secs)
}

/// One back-dated question as of `at`, kept: the asking run in the journal, its wait, its notice.
fn ask_once(
    vault: &mut Session,
    target: &Target,
    at: i64,
    now: i64,
    zone: &str,
    pass: &mut WorkflowPass,
) -> Result<RunReport> {
    let ctx = as_of_context(vault, target, at, zone);
    let mut graph = asking_graph(&target.graph, &target.trigger.id);
    if let Some(ask) = graph.nodes.iter_mut().find(|node| node.id == AS_OF_ASK) {
        ask.params
            .insert("question".into(), json!(question_for(vault, at, zone)));
    }
    let mut report = exec::run(vault, &graph, &ctx);
    stamp_report(&mut report, at, now);
    without_deadline(&mut report);
    if target.workflow.automation.is_some() {
        let planned = Calendar::new(zone).date_of(at);
        report.run.planned_date = Some(planned);
    }
    keep_run(vault, &report, pass)?;
    Ok(report)
}

fn find_tx(vault: &Session, id: &str) -> Option<Transaction> {
    vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id)
        .cloned()
}

/// When the account was opened: its first opening-balance operation; `None` when it has none
/// (the vault keeps no creation date of an account, so nothing bounds it then).
pub fn account_opened_at(vault: &Session, store_id: &str) -> Option<i64> {
    vault
        .doc
        .transactions
        .iter()
        .filter(|tx| {
            tx.meta()
                .categories
                .iter()
                .any(|key| key == OPENING_CATEGORY)
        })
        .filter(|tx| tx.legs().iter().any(|leg| leg.store_id == store_id))
        .filter_map(|tx| unix_secs(&tx.meta().timestamp))
        .min()
}

/// An RFC3339 moment the screen sent.
pub fn moment(text: &str) -> Result<i64> {
    unix_secs(text).ok_or_else(|| Error::InvalidInput(format!("«{text}» is not a moment")))
}

/// Refuse a moment after now.
fn check_moment(at: i64, now: i64) -> Result<()> {
    if at > now {
        return Err(Error::InvalidInput(format!(
            "{AS_OF_FUTURE}: {} is after now",
            iso(at)
        )));
    }
    Ok(())
}

/// Refuse, from what «yes» would book, a moment before an account it books on was opened.
fn check_accounts(vault: &Session, booked: &[Transaction], at: i64) -> Result<()> {
    for tx in booked {
        for leg in tx.legs() {
            if account_opened_at(vault, &leg.store_id).is_some_and(|opened| at < opened) {
                let name = crate::money::tree::find_store(&vault.doc, &leg.store_id)
                    .map_or_else(|| leg.store_id.clone(), |store| store.name.clone());
                return Err(Error::InvalidInput(format!(
                    "{AS_OF_BEFORE_ACCOUNT}: {name}"
                )));
            }
        }
    }
    Ok(())
}

/// What «yes» to a back-dated run as of `at` would book, worked out on `sandbox` (the run as it
/// is, without the question in front of it).
fn trial_booking(
    sandbox: &mut Session,
    target: &Target,
    at: i64,
    zone: &str,
) -> Result<Vec<Transaction>> {
    let ctx = as_of_context(sandbox, target, at, zone);
    let report = exec::run(sandbox, &target.graph, &ctx);
    let booked = report
        .run
        .created
        .iter()
        .filter_map(|id| find_tx(sandbox, id))
        .collect();
    keep_run(sandbox, &report, &mut WorkflowPass::default())?;
    Ok(booked)
}

/// Try the moments on a copy of the vault: a refused moment refuses them all.
fn trial(vault: &Session, target: &Target, ats: &[i64], now: i64, zone: &str) -> Result<()> {
    for at in ats {
        check_moment(*at, now)?;
    }
    let mut sandbox = vault.sandbox();
    for at in ats {
        let booked = trial_booking(&mut sandbox, target, *at, zone)?;
        check_accounts(vault, &booked, *at)?;
    }
    Ok(())
}

fn sorted(mut ats: Vec<i64>) -> Result<Vec<i64>> {
    if ats.is_empty() {
        return Err(Error::InvalidInput("choose at least one moment".into()));
    }
    if ats.len() > MAX_MISSED {
        return Err(Error::InvalidInput(format!(
            "at most {MAX_MISSED} moments at once"
        )));
    }
    ats.sort_unstable();
    ats.dedup();
    Ok(ats)
}

/// «Запустить задним числом…»: the question «Записать?» for one past moment. Refused for a moment
/// after now or before an account it books on was opened; nothing is created then.
pub fn run_workflow_as_of(
    vault: &mut Session,
    id: &str,
    at: i64,
    now: i64,
    zone: &str,
) -> Result<RunReport> {
    let mut reports = ask_as_of(vault, id, vec![at], now, zone, false)?;
    reports
        .pop()
        .ok_or_else(|| Error::InvalidInput("the run asked nothing".into()))
}

/// «Догнать пропущенные»: a question for each chosen missed occurrence of a repeat, each as of its
/// own moment. A moment that is not a missed occurrence (already run or asked, or never planned)
/// refuses the whole catch-up, so an occurrence is never offered twice.
pub fn catch_up_workflow(
    vault: &mut Session,
    id: &str,
    ats: Vec<i64>,
    now: i64,
    zone: &str,
) -> Result<Vec<RunReport>> {
    ask_as_of(vault, id, ats, now, zone, true)
}

fn ask_as_of(
    vault: &mut Session,
    id: &str,
    ats: Vec<i64>,
    now: i64,
    zone: &str,
    missed_only: bool,
) -> Result<Vec<RunReport>> {
    let target = target(vault, id)?;
    let ats = sorted(ats)?;
    let zone = marks::schedule_zone(&mut vault.doc, zone);
    if missed_only {
        let first = ats.first().copied().unwrap_or(now);
        let missed: HashSet<String> = missed_of(vault, &target, first - 1, now, &zone)?
            .into_iter()
            .map(|occurrence| occurrence.at)
            .collect();
        if let Some(at) = ats.iter().find(|at| !missed.contains(&iso(**at))) {
            return Err(Error::InvalidInput(format!(
                "{AS_OF_NOT_MISSED}: {} is not a missed occurrence",
                iso(*at)
            )));
        }
    } else {
        for at in &ats {
            check_not_taken(vault, &target, *at, &zone)?;
        }
    }
    trial(&*vault, &target, &ats, now, &zone)?;
    let mut pass = WorkflowPass::default();
    let mut reports = Vec::with_capacity(ats.len());
    for at in &ats {
        reports.push(ask_once(vault, &target, *at, now, &zone, &mut pass)?);
    }
    commit_applied(vault)?;
    if !pass.notices.is_empty() {
        crate::usecases::planning::notifications::log_notices(
            vault,
            std::mem::take(&mut pass.notices),
        )?;
    }
    Ok(reports)
}

/// Refuse a single moment already covered (see [`holds_day`]): for an automation, on the moment's
/// local day — a planned occurrence or an extra one, one per day; for a scheme, as of the same
/// minute. A day answered «нет», refused for want of money or whose operations were deleted is
/// free again (Q118).
fn check_not_taken(vault: &Session, target: &Target, at: i64, zone: &str) -> Result<()> {
    let workflow_id = &target.workflow.id;
    if target.workflow.automation.is_some() {
        let cal = Calendar::new(zone);
        let date = cal.date_of(at);
        if taken_dates(vault, workflow_id, &cal).contains(&date) {
            return Err(Error::InvalidInput(format!(
                "{AS_OF_ALREADY}: {} already run",
                date.format("%Y-%m-%d")
            )));
        }
        return Ok(());
    }
    let minute = at.div_euclid(60);
    let taken = vault.doc.workflow_runs.iter().any(|run| {
        run.workflow_id == *workflow_id
            && !run.dry_run
            && holds_day(vault, run)
            && run
                .as_of
                .as_deref()
                .and_then(unix_secs)
                .is_some_and(|secs| secs.div_euclid(60) == minute)
    });
    if taken {
        return Err(Error::InvalidInput(format!(
            "{AS_OF_ALREADY}: {} already run",
            iso(at)
        )));
    }
    Ok(())
}

/// The local dates after `from` up to now a repeat really covers (see [`taken_dates`]), oldest
/// first: «Задним числом» marks them «уже записано» and refuses them.
pub fn taken_days(
    vault: &Session,
    id: &str,
    from: i64,
    now: i64,
    zone: &str,
) -> Result<Vec<String>> {
    let target = target(vault, id)?;
    if target.workflow.automation.is_none() && target.trigger.kind != "trigger.schedule" {
        return Ok(Vec::new());
    }
    let cal = Calendar::new(&schedule_zone(vault, zone));
    let (first, last) = (cal.date_of(from), cal.date_of(now));
    let mut days: Vec<_> = taken_dates(vault, id, &cal)
        .into_iter()
        .filter(|date| *date >= first && *date <= last)
        .collect();
    days.sort_unstable();
    Ok(days
        .into_iter()
        .map(|date| date.format("%Y-%m-%d").to_string())
        .collect())
}

/// «Да» to a question with the amount the user put in (a repeat whose amount differs every
/// time): the operation is booked at that amount, no longer approximate, on the question's day.
pub fn answer_with_amount(
    vault: &mut Session,
    wait_id: &str,
    amount: Amount,
    now: i64,
    zone: &str,
) -> Result<RunReport> {
    if !amount.is_positive() {
        return Err(Error::InvalidInput("the amount must be above zero".into()));
    }
    let workflow_id = vault
        .doc
        .workflow_waits
        .iter()
        .find(|wait| wait.id == wait_id && wait.kind == WaitKind::Confirm)
        .map(|wait| wait.workflow_id.clone())
        .ok_or_else(|| Error::Missing(format!("question {wait_id}")))?;
    vault.confirmation = Some(Confirmation {
        workflow_id,
        amount,
        mode: None,
    });
    let answered = super::runs::answer_workflow_wait(vault, wait_id, true, now, zone);
    vault.confirmation = None;
    answered
}

/// The planned moments of a repeat after `from` up to now that never ran, oldest first: no
/// operation books their local date and no run was made or asked for it (a moment only dropped
/// by the catch-up limit, the hourly limit or a switched-off rule counts as never run).
pub fn missed_occurrences(
    vault: &Session,
    id: &str,
    from: i64,
    now: i64,
    zone: &str,
) -> Result<Vec<MissedOccurrence>> {
    if from > now {
        return Err(Error::InvalidInput(format!(
            "{AS_OF_FUTURE}: {} is after now",
            iso(from)
        )));
    }
    let target = target(vault, id)?;
    missed_of(vault, &target, from - 1, now, &schedule_zone(vault, zone))
}

fn missed_of(
    vault: &Session,
    target: &Target,
    after: i64,
    now: i64,
    zone: &str,
) -> Result<Vec<MissedOccurrence>> {
    // A repeat, or a scheme started by a schedule (a rule of «Новое правило», Q114).
    if target.trigger.kind != "trigger.schedule" {
        return Err(Error::InvalidInput(format!(
            "{AS_OF_NO_SCHEDULE}: only a workflow on a schedule catches up"
        )));
    }
    let cal = Calendar::new(zone);
    let ran = ran_dates(vault, &target.workflow.id, &cal);
    // The day the user starts from is offered even when a run on it was skipped (answered «нет»,
    // refused, failed: Q123): picking it is the explicit ask; later skipped days are not.
    let start = cal.date_of(after + 1);
    let taken = taken_dates(vault, &target.workflow.id, &cal);
    let mut out = Vec::new();
    let mut from = after;
    while from < now && out.len() < MAX_MISSED {
        let until = (from + YEAR_SECS).min(now);
        let (moments, _) =
            schedule_moments_limited(&target.trigger.params, &cal, from, until, usize::MAX);
        for moment in moments {
            let date = cal.date_of(moment);
            let skipped = ran.contains(&date);
            let offered = !skipped || (date == start && !taken.contains(&date));
            if !offered || out.len() >= MAX_MISSED {
                continue;
            }
            out.push(MissedOccurrence {
                at: iso(moment),
                date: date.format("%Y-%m-%d").to_string(),
                skipped,
            });
        }
        from = until;
    }
    Ok(out)
}

/// A journal entry of a moment that never reached a node: dropped by a limit or a switch.
fn never_ran(run: &WorkflowRun) -> bool {
    match &run.outcome {
        RunOutcome::Dropped { reason } if reason == CANCELLED_REASON => true,
        RunOutcome::Dropped { .. } => run.trace.iter().all(|step| step.kind.is_empty()),
        _ => false,
    }
}

/// The local dates a repeat already ran (or asked) for: booked by an operation or by a run. The
/// catch-up goes by it, so a day answered «нет» or refused is not offered again by itself.
fn ran_dates(vault: &Session, workflow_id: &str, cal: &Calendar) -> HashSet<chrono::NaiveDate> {
    dates_of(vault, workflow_id, cal, |run| !never_ran(run))
}

/// The local dates «Задним числом» refuses: a live operation the repeat booked, or a run that
/// holds the day ([`holds_day`]).
fn taken_dates(vault: &Session, workflow_id: &str, cal: &Calendar) -> HashSet<chrono::NaiveDate> {
    dates_of(vault, workflow_id, cal, |run| holds_day(vault, run))
}

/// Whether the repeat already covers `date` (a live operation, an open question, a run that did
/// its job): «Записать» on a skipped run of that day is refused then (Q123).
pub(crate) fn day_taken(
    vault: &Session,
    workflow_id: &str,
    date: chrono::NaiveDate,
    cal: &Calendar,
) -> bool {
    taken_dates(vault, workflow_id, cal).contains(&date)
}

/// A run that still covers its day for an explicit back-dated run: an open question or wait, a
/// run with a live operation, or one that did its job without an operation by design (a
/// reminder). A run answered «нет», refused, failed, dropped or whose operations are all deleted
/// does not; the journal keeps it as it was.
fn holds_day(vault: &Session, run: &WorkflowRun) -> bool {
    let live = || run.created.iter().any(|id| find_tx(vault, id).is_some());
    match &run.outcome {
        // The asleep run keeps its outcome after the answer (the answer is a run of its own), so
        // only a wait still open holds the day.
        RunOutcome::Asking { .. } | RunOutcome::Waiting { .. } => vault
            .doc
            .workflow_waits
            .iter()
            .any(|wait| wait.run_id == run.id),
        RunOutcome::Done => {
            if run.created.is_empty() {
                !answered_no(run)
            } else {
                live()
            }
        }
        RunOutcome::Partial { .. } => live(),
        _ => false,
    }
}

fn dates_of(
    vault: &Session,
    workflow_id: &str,
    cal: &Calendar,
    counts: impl Fn(&WorkflowRun) -> bool,
) -> HashSet<chrono::NaiveDate> {
    let mut dates: HashSet<_> = booked_moments(&vault.doc)
        .into_iter()
        .filter(|(id, ..)| id == workflow_id)
        .filter_map(|(_, date, moment)| date.or_else(|| cal.date_of_iso(&moment)))
        .collect();
    for run in &vault.doc.workflow_runs {
        if run.workflow_id != workflow_id || run.dry_run || !counts(run) {
            continue;
        }
        if let Some(date) = run_date(run, cal) {
            dates.insert(date);
        }
    }
    dates
}

fn run_date(run: &WorkflowRun, cal: &Calendar) -> Option<chrono::NaiveDate> {
    let planned = match &run.outcome {
        RunOutcome::Rejected {
            planned_at: Some(at),
            ..
        } => Some(at.clone()),
        // A back-dated run's trigger reads «schedule as of <moment>»: its `as_of` is the moment.
        _ => run
            .as_of
            .clone()
            .or_else(|| run.trigger.strip_prefix("schedule ").map(str::to_string)),
    };
    run.planned_date
        .or_else(|| planned.and_then(|at| cal.date_of_iso(&at)))
}

/// Take back back-dated runs (the undo of «Запустить задним числом» and of a catch-up): their
/// questions go, any operation they already booked goes too (a distribution with its income), and
/// the runs stay in the journal marked cancelled (Q84), so the occurrences count as missed again.
pub fn undo_backdated_runs(vault: &mut Session, run_ids: &[String]) -> Result<()> {
    if run_ids.is_empty() {
        return Err(Error::InvalidInput("nothing to undo".into()));
    }
    let mut created = Vec::new();
    for id in run_ids {
        let run = vault
            .doc
            .workflow_runs
            .iter()
            .find(|run| run.id == *id)
            .ok_or_else(|| Error::Missing(format!("workflow run {id}")))?;
        if run.as_of.is_none() {
            return Err(Error::InvalidInput(format!(
                "run {id} was not made as of a past moment"
            )));
        }
        created.extend(
            run.created
                .iter()
                .filter(|tx_id| find_tx(vault, tx_id).is_some())
                .cloned(),
        );
    }
    if !created.is_empty() {
        crate::usecases::money::bulk::delete_transactions(vault, &created)?;
    }
    let waits: Vec<String> = vault
        .doc
        .workflow_waits
        .iter()
        .filter(|wait| run_ids.contains(&wait.run_id))
        .map(|wait| wait.id.clone())
        .collect();
    let queued: Vec<String> = vault
        .doc
        .workflow_queue
        .iter()
        .filter(|batch| run_ids.contains(&batch.run_id))
        .map(|batch| batch.id.clone())
        .collect();
    for id in &waits {
        forget_wait(vault, id)?;
    }
    let asked: HashSet<String> = waits.iter().map(|id| format!("wf-ask:{id}")).collect();
    vault.run(|tx| {
        tx.doc_mut()
            .notification_log
            .retain(|notice| !asked.contains(&notice.key));
        Ok(())
    })?;
    for id in &queued {
        vault.run(|tx| tx.collection::<QueuedActions>().remove(id).map(drop))?;
    }
    for id in run_ids {
        vault.run(|tx| {
            tx.collection::<WorkflowRun>().update(id, |run| {
                run.outcome = RunOutcome::Dropped {
                    reason: CANCELLED_REASON.into(),
                };
                run.created.clear();
                run.queued = 0;
            })
        })?;
    }
    commit_applied(vault)
}

/// Stamp what an answered back-dated question booked: the repeat's planned date (on the run and
/// on its operations) and the property link.
pub(super) fn stamp_answered(vault: &mut Session, report: &mut RunReport, zone: &str) {
    let Some(at) = report.run.as_of.as_deref().and_then(unix_secs) else {
        return;
    };
    let Ok(workflow) = workflow_record(&vault.doc, &report.run.workflow_id) else {
        return;
    };
    if workflow.automation.is_none() {
        return;
    }
    let planned = Calendar::new(&schedule_zone(vault, zone)).date_of(at);
    report.run.planned_date = Some(planned);
    stamp_planned_date(&mut vault.doc, &report.run.created, planned);
    link_to_property(vault, &workflow, &report.run.created);
}
