//! The automation card and the journal (redesign Auto-1 · 3–4): what a
//! scheme or a repeat does in four lines — when, if, do, asks — when it fires
//! next and its latest runs; and every run and notice in one list. Words come
//! from the screen: the core gives facts, wallet and category ids included.
//! What reads a workflow graph (the trigger and the actions of a scheme) is in
//! `usecases::planning::automation_card`: `planning` may not use `workflow`.

use serde_json::{Map, Value};

use crate::my_automations::MineKind;
use crate::run_problem::{RunProblem, run_problem};
use kopek_base::Amount;
use kopek_base::calendar;
use kopek_model::VaultDoc;
use kopek_model::{AccountRef, Transaction};
use kopek_model::{Automation, Schedule, TransactionDraft, WorkdayShift};
use kopek_model::{NoticeCategory, NoticeRecord};
use kopek_model::{RunOutcome, Workflow, WorkflowRun, WorkflowWait};

/// "Last runs" on the card.
pub const CARD_RUNS: usize = 5;

/// The money of one operation, made or about to be made.
#[derive(Debug, Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CardMoney {
    /// What arrives (or leaves, for a payment), without a sign.
    pub amount: Option<Amount>,
    /// Lowercase code: `usd`, `usdt`.
    pub currency: Option<String>,
    pub from_store: Option<String>,
    pub to_store: Option<String>,
    /// The saved contact the money goes to, when it leaves the user's wallets.
    #[serde(default)]
    pub to_contact: Option<String>,
    /// The saved contact the money comes from.
    #[serde(default)]
    pub from_contact: Option<String>,
    /// The category key a payment goes to (the «where» of money that leaves).
    #[serde(default)]
    pub category: Option<String>,
}

impl CardMoney {
    pub fn of(tx: &Transaction) -> Self {
        let legs = tx.legs();
        let (from_contact, to_contact) = match tx {
            Transaction::Transfer(transfer) => (
                transfer.from.contact_id().map(str::to_string),
                transfer.to.contact_id().map(str::to_string),
            ),
            _ => (None, None),
        };
        let out = legs.iter().find(|leg| leg.amount.is_negative());
        let into = legs.iter().find(|leg| leg.amount.is_positive());
        let main = into.or(out);
        Self {
            amount: main.map(|leg| leg.amount.abs()),
            currency: main.map(|leg| leg.asset.symbol.to_lowercase()),
            from_store: out.map(|leg| leg.store_id.clone()),
            to_store: into.map(|leg| leg.store_id.clone()),
            to_contact,
            from_contact,
            category: tx.meta().categories.first().cloned(),
        }
    }

    /// What the operation template says, for what the node itself leaves empty.
    pub fn fill_from(&mut self, draft: &TransactionDraft) {
        let probe = kopek_model::draft_to_transaction(draft, "", "", "");
        let from_template = Self::of(&probe);
        self.currency = self.currency.take().or(from_template.currency);
        self.from_store = self.from_store.take().or(from_template.from_store);
        self.to_store = self.to_store.take().or(from_template.to_store);
        self.to_contact = self.to_contact.take().or(from_template.to_contact);
        self.from_contact = self.from_contact.take().or(from_template.from_contact);
        self.category = self.category.take().or(from_template.category);
    }
}

/// "If": what starts it.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum CardTrigger {
    /// Only the time: nothing more to say than "When".
    Schedule,
    /// An operation arrives: `tx_kind` as the node has it (`any`, `topup` …),
    /// a category key and a wallet when set.
    Transaction {
        tx_kind: String,
        category: Option<String>,
        store: Option<String>,
    },
    Manual,
    /// Any other trigger node, by its kind.
    Other {
        node_kind: String,
    },
}

/// "Do": one action of it.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CardAction {
    /// The operation kind (`transfer`, `payment` …), `distribute`, `notify`,
    /// `reminder`, or another action node's kind.
    pub kind: String,
    /// The amount is this share of the incoming one, in percent.
    pub percent: Option<Amount>,
    pub money: CardMoney,
    /// A notice's title.
    pub title: String,
}

/// How a run ended, as the journal says it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum JournalStatus {
    Done,
    /// Waits for "yes".
    Asking,
    /// Asleep at "Wait".
    Waiting,
    Partial,
    Failed,
    Stopped,
    /// Not enough money: waits for "Retry" or "Skip".
    Rejected,
    Skipped,
    /// A reminder or an alert that was shown.
    Shown,
    /// A back-dated run taken back by «Отменить»: what it booked or asked is gone.
    Cancelled,
}

/// The reason of a back-dated run taken back by «Отменить» (`RunOutcome::Dropped`).
pub const CANCELLED_REASON: &str = "cancelled";
/// The note of a run whose operations were all deleted (Q123): for the user it is skipped again.
pub const OPERATION_DELETED: &str = "operation_deleted";
/// The note of a run that went on from a «Нет» answer and did nothing.
pub const ANSWERED_NO: &str = "answered_no";
/// The note of a run of an optional automation that booked nothing (refused, failed, answered «Нет» or a question
/// left unanswered past its day): for the user it did not happen, it is no failure.
pub const NOT_HAPPENED: &str = "not_happened";

/// One row of the journal: a run or a notice shown.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct JournalEntry {
    /// The run id, or the notice key.
    pub id: String,
    pub kind: MineKind,
    /// The workflow, reminder or alert.
    pub source_id: String,
    pub name: String,
    /// RFC3339.
    pub at: String,
    pub status: JournalStatus,
    /// What it did, or what it asks to do.
    pub money: CardMoney,
    /// For "Confirm" in the row.
    pub wait_id: Option<String>,
    /// The reason or the error, as the run wrote it.
    pub note: String,
    /// The record a failed run could not use (an archived account …), for the row to name it.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub problem: Option<RunProblem>,
    /// A run made «задним числом»: the moment (RFC3339) it ran as of.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub as_of: Option<String>,
    /// The operations the run booked that still exist: the row opens them.
    #[serde(default)]
    pub tx_ids: Vec<String>,
    /// A skipped run booked later by «Записать» (Q123): when (RFC3339); the row reads done.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub booked_late_at: Option<String>,
    /// Whether «Записать» can book a skipped run of a repeat now (Q123); `None` for any other row.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub book: Option<SkippedBook>,
}

/// «Записать» on a skipped run of a repeat (Q123).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum SkippedBook {
    /// The planned day is free: «Записать» books it.
    Available,
    /// The day already has a live operation of the repeat (booked some other way).
    DayTaken,
}

/// The run that booked `run` later («Записать», Q123) and still has a live operation.
pub fn booked_late<'doc>(doc: &'doc VaultDoc, run: &WorkflowRun) -> Option<&'doc WorkflowRun> {
    doc.workflow_runs.iter().find(|other| {
        other.books_run.as_deref() == Some(run.id.as_str())
            && other.created.iter().any(|id| live_tx(doc, id))
    })
}

/// A run that booked operations which are all deleted now («Отменить запись», Q123).
pub fn operations_deleted(doc: &VaultDoc, run: &WorkflowRun) -> bool {
    !run.created.is_empty() && !run.created.iter().any(|id| live_tx(doc, id))
}

fn live_tx(doc: &VaultDoc, id: &str) -> bool {
    doc.transactions.iter().any(|tx| tx.meta().id == id)
}

/// The card of a scheme or a repeat.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AutomationCard {
    pub kind: MineKind,
    pub id: String,
    pub name: String,
    pub description: String,
    pub active: bool,
    /// "When"; for a scheme on an income, the schedule of the repeat that
    /// books it (see `follows`).
    pub schedule: Option<Schedule>,
    pub workday: WorkdayShift,
    /// The repeat whose schedule "When" borrows.
    pub follows: Option<String>,
    pub trigger: CardTrigger,
    pub actions: Vec<CardAction>,
    pub asks: bool,
    /// RFC3339.
    pub next_at: Option<String>,
    pub runs: Vec<JournalEntry>,
}

pub fn text(params: &Map<String, Value>, name: &str) -> Option<String> {
    match params.get(name)? {
        Value::String(raw) if !raw.trim().is_empty() => Some(raw.trim().to_string()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

pub(crate) fn whole(params: &Map<String, Value>, name: &str) -> Option<i64> {
    text(params, name)?.parse().ok()
}

/// An account field as the executor reads it: `{ "store": id }` or a bare store id (the templates write that).
pub fn store_of(value: Option<&Value>) -> Option<String> {
    if let Value::String(id) = value? {
        return Some(id.trim().to_string()).filter(|id| !id.is_empty());
    }
    let account: AccountRef = serde_json::from_value(value?.clone()).ok()?;
    account.store_id().map(str::to_string)
}

/// An account field that names a saved contact: `{ "contact": { "contact_id": … } }`.
pub fn contact_of(value: Option<&Value>) -> Option<String> {
    let account: AccountRef = serde_json::from_value(value?.clone()).ok()?;
    account.contact_id().map(str::to_string)
}

pub fn workday_of(params: &Map<String, Value>) -> WorkdayShift {
    match text(params, "workday").as_deref() {
        Some("back") => WorkdayShift::Back,
        Some("forward") => WorkdayShift::Forward,
        _ => WorkdayShift::None,
    }
}

/// "on schedule" read back as the form's schedule.
pub fn schedule_of(params: &Map<String, Value>) -> Option<Schedule> {
    let clamp = |value: i64, low: i64, high: i64| value.clamp(low, high);
    match text(params, "every").as_deref()? {
        // Every third month: a quarter, its month from the phase (0 — January, April, July, October).
        "month" if whole(params, "interval") == Some(3) => Some(Schedule::Quarterly {
            day: clamp(whole(params, "day").unwrap_or(1), 1, 31) as u8,
            month: (whole(params, "phase").unwrap_or(0).rem_euclid(3) + 1) as u8,
        }),
        "month" => Some(Schedule::Monthly {
            day: clamp(whole(params, "day").unwrap_or(1), 1, 31) as u8,
        }),
        "week" => Some(Schedule::Weekly {
            weekday: clamp(whole(params, "weekday").unwrap_or(0), 0, 6) as u8,
        }),
        "day" => Some(Schedule::EveryNDays {
            days: clamp(whole(params, "interval").unwrap_or(1), 1, 3650) as u16,
        }),
        _ => None,
    }
}

pub fn first_store(params: &Map<String, Value>) -> Option<String> {
    store_of(params.get("store")).or_else(|| text(params, "store"))
}

/// A run that asked "yes" and was answered: the answer is a run of its own,
/// so the question no longer belongs in the lists.
pub fn answered_question(doc: &VaultDoc, run: &WorkflowRun) -> bool {
    matches!(run.outcome, RunOutcome::Asking { .. })
        && !doc.workflow_waits.iter().any(|wait| wait.run_id == run.id)
}

/// Whether the workflow is an automation the user marked «Необязательно».
pub fn is_optional(workflow: &Workflow) -> bool {
    workflow
        .automation
        .as_ref()
        .is_some_and(|spec| spec.optional)
}

/// A question of an optional automation still unanswered after the end of its planned day: nobody waits on it
/// any more, it is «не было». `planned_at` is the run's `as_of`, its schedule moment or when it started.
pub fn question_lapsed(
    workflow: &Workflow,
    planned_at: &str,
    now: i64,
    cal: &calendar::Calendar,
) -> bool {
    is_optional(workflow)
        && cal
            .date_of_iso(planned_at)
            .is_some_and(|day| day < cal.date_of(now))
}

/// The moment a run or a wait was planned for.
pub fn planned_moment<'a>(as_of: Option<&'a str>, trigger: &'a str, fallback: &'a str) -> &'a str {
    as_of.unwrap_or_else(|| trigger.strip_prefix("schedule ").unwrap_or(fallback))
}

/// One run as a journal row. `asked` reads the money a sleeping run will
/// move from the graph it slept in (`(graph, memo)`), which only the
/// scenario may parse.
pub fn journal_entry(
    doc: &VaultDoc,
    workflow: &Workflow,
    run: &WorkflowRun,
    asked: impl Fn(&str, &str) -> CardMoney,
    now: i64,
    cal: &calendar::Calendar,
) -> JournalEntry {
    let late = booked_late(doc, run);
    let optional = is_optional(workflow);
    let lapsed = || {
        let moment = planned_moment(run.as_of.as_deref(), &run.trigger, &run.started_at);
        question_lapsed(workflow, moment, now, cal)
    };
    let (status, note) = match &run.outcome {
        _ if late.is_some() => (JournalStatus::Done, String::new()),
        RunOutcome::Done if optional && answered_no(run) => {
            (JournalStatus::Skipped, NOT_HAPPENED.into())
        }
        RunOutcome::Done if answered_no(run) => (JournalStatus::Skipped, ANSWERED_NO.into()),
        RunOutcome::Done if operations_deleted(doc, run) => {
            (JournalStatus::Skipped, OPERATION_DELETED.into())
        }
        RunOutcome::Done => (JournalStatus::Done, String::new()),
        RunOutcome::Dropped { reason } if reason == CANCELLED_REASON => {
            (JournalStatus::Cancelled, String::new())
        }
        RunOutcome::Asking { .. } if lapsed() => (JournalStatus::Skipped, NOT_HAPPENED.into()),
        RunOutcome::Asking { question, .. } => (JournalStatus::Asking, question.clone()),
        RunOutcome::Waiting { until } => (JournalStatus::Waiting, until.clone()),
        RunOutcome::Partial { failed } => (JournalStatus::Partial, failed.join("; ")),
        RunOutcome::Failed { .. } | RunOutcome::Rejected { .. } if optional => {
            (JournalStatus::Skipped, NOT_HAPPENED.into())
        }
        RunOutcome::Failed { message } => (JournalStatus::Failed, message.clone()),
        RunOutcome::Stopped { reason } => (JournalStatus::Stopped, reason.clone()),
        RunOutcome::Rejected { .. } => (JournalStatus::Rejected, String::new()),
        RunOutcome::Dropped { reason } => (JournalStatus::Skipped, reason.clone()),
    };
    let wait: Option<&WorkflowWait> = doc.workflow_waits.iter().find(|wait| wait.run_id == run.id);
    let booked = late.unwrap_or(run);
    let money = match (booked.created.first(), wait) {
        (Some(id), _) => doc
            .transactions
            .iter()
            .find(|tx| tx.meta().id == *id)
            .map(CardMoney::of)
            .unwrap_or_default(),
        (None, Some(wait)) => asked(
            if wait.graph.is_empty() {
                &workflow.graph
            } else {
                &wait.graph
            },
            &wait.memo,
        ),
        _ => CardMoney::default(),
    };
    JournalEntry {
        id: run.id.clone(),
        kind: if workflow.automation.is_some() {
            MineKind::Repeat
        } else {
            MineKind::Scheme
        },
        source_id: workflow.id.clone(),
        name: workflow.name.clone(),
        at: run.started_at.clone(),
        status,
        money,
        wait_id: wait
            .filter(|_| status == JournalStatus::Asking)
            .map(|wait| wait.id.clone()),
        problem: matches!(status, JournalStatus::Failed | JournalStatus::Partial)
            .then(|| run_problem(&note))
            .flatten(),
        note,
        as_of: run.as_of.clone(),
        tx_ids: booked
            .created
            .iter()
            .filter(|id| live_tx(doc, id))
            .cloned()
            .collect(),
        booked_late_at: late.map(|late| late.started_at.clone()),
        book: None,
    }
}

/// A run that went on from a «Нет» answer and booked nothing: for the user it was skipped.
pub fn answered_no(run: &WorkflowRun) -> bool {
    run.trigger.ends_with(" → no") && run.created.is_empty() && run.queued == 0
}

/// The reminders and alerts that were shown, as journal rows.
pub fn notice_entries(notices: Vec<NoticeRecord>) -> Vec<JournalEntry> {
    let mut out = Vec::new();
    for notice in notices {
        let kind = match notice.category {
            NoticeCategory::Reminder => MineKind::Reminder,
            NoticeCategory::PriceAlert => MineKind::Alert,
            _ => continue,
        };
        out.push(JournalEntry {
            source_id: notice.key.split(':').nth(1).unwrap_or_default().to_string(),
            id: notice.key,
            kind,
            name: notice.title,
            at: if notice.delivered_at.is_empty() {
                notice.at
            } else {
                notice.delivered_at
            },
            status: JournalStatus::Shown,
            money: CardMoney::default(),
            wait_id: None,
            note: notice.body,
            problem: None,
            as_of: None,
            tx_ids: Vec::new(),
            booked_late_at: None,
            book: None,
        });
    }
    out
}

/// The newest first, at most `limit` rows.
pub fn newest(mut entries: Vec<JournalEntry>, limit: usize) -> Vec<JournalEntry> {
    entries.sort_by(|left, right| right.at.cmp(&left.at));
    entries.truncate(limit);
    entries
}

/// The card of a repeat: its schedule, its one operation and the next one.
pub fn fill_repeat(
    card: &mut AutomationCard,
    automation: Automation,
    next: Option<(i64, Transaction)>,
) {
    card.kind = MineKind::Repeat;
    card.schedule = Some(automation.schedule);
    card.workday = automation.workday_shift;
    card.trigger = CardTrigger::Schedule;
    card.asks = automation.asks;
    card.next_at = next.as_ref().map(|(moment, _)| calendar::iso(*moment));
    let money = next.map(|(_, tx)| CardMoney::of(&tx)).unwrap_or_default();
    let kind = match automation.template {
        TransactionDraft::Topup(_) => "topup",
        TransactionDraft::Payment(_) => "payment",
        TransactionDraft::Transfer(_) => "transfer",
        TransactionDraft::Convert(_) => "convert",
    };
    card.actions.push(CardAction {
        kind: kind.into(),
        percent: None,
        money,
        title: String::new(),
    });
}

/// A scheme on an income fires when that income comes: "When" and "Next
/// time" follow the soonest repeat that books its category.
pub fn follow(card: &mut AutomationCard, moment: i64, automation: Automation) {
    card.schedule = Some(automation.schedule);
    card.workday = automation.workday_shift;
    card.follows = Some(automation.name.clone());
    card.next_at = Some(calendar::iso(moment));
}
