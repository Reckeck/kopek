//! The history of agents' changes in the vault (`VaultDoc::agent_changes`,
//! this device's own): recording a batch, the bound, the journal (E11), the
//! mark of who changed a record, and the owner's undo.

use chrono::{DateTime, Duration, Utc};
use kopek_model::{
    AGENT_CHANGE_DAYS, AgentChange, ChangeAuthor, ChangeCounts, ChangeResult, MAX_AGENT_CHANGES,
    RecordChange,
};

use crate::error::{Error, Result};
use crate::model::vault::VaultDoc;
use crate::service::Session;

use super::batch::{self, Change, Snapshot, SyncKeep};
use super::collection::{Collection, UndoStep};

/// Who asks and what for: the row of the table the call matched.
#[derive(Debug, Clone, Copy)]
pub struct AgentCall<'call> {
    pub agent: &'call str,
    pub command: &'call str,
    /// The row's area, as the journal names it.
    pub area: &'call str,
    pub touches: &'call [Collection],
}

/// What an agent's write did, as the caller (the socket) answers it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChangeSummary {
    /// The history entry; `None` when nothing changed.
    pub change_id: Option<String>,
    pub counts: ChangeCounts,
    pub result: ChangeResult,
}

/// One line of the journal: no names, no amounts, no record values.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JournalEntry {
    pub change_id: String,
    pub at: String,
    /// The agent's id; `None` for the owner's undo.
    pub agent: Option<String>,
    pub command: String,
    pub area: String,
    pub counts: ChangeCounts,
    pub result: ChangeResult,
    pub undone: bool,
    /// Whether the entry kept its records ([`MAX_CHANGE_RECORDS`]); one that
    /// did not cannot be undone.
    pub records_kept: bool,
}

/// Who last changed a record, when that was an agent (C4 «сделал агент X»).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentMark {
    pub agent: String,
    pub change_id: String,
    pub at: String,
}

/// What undoing a change did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UndoReport {
    /// The owner's change recording the undo.
    pub change_id: String,
    pub restored: usize,
    /// Records left as they are: `(collection, key)`. Changed since, or
    /// added by the agent and named by a record outside the change since
    /// (also in `still_used`).
    pub left: Vec<(String, String)>,
    /// The added records left because something else names them now (a
    /// category the owner filed an operation under): removing them would
    /// leave a dangling link.
    pub still_used: Vec<(String, String)>,
}

/// Take the copy before an agent's command runs (under the vault lock).
///
/// The session's change tracker and its keys to announce are taken out for
/// the batch: a command that deletes from a capped log stamps sync at once
/// (`sync_forget_log_record`: the tracker, `doc.sync`, `announce`); while
/// they are out that touches only a fresh tracker and a fresh set, which
/// [`finish_call`] and [`take_back`] drop when they put the change back, and
/// fold into the kept ones when the change stays. `doc.sync` is in the copy.
pub fn begin_call(vault: &mut Session, call: &AgentCall<'_>) -> Snapshot {
    let mut snapshot = batch::begin(&vault.doc, call.touches);
    snapshot.keep_sync(SyncKeep {
        tracker: vault.tracker.take(),
        announce: std::mem::take(&mut vault.announce),
    });
    snapshot
}

/// Give the session its tracker and keys back: as they were before the
/// batch when its change was put back; when it stays, the keys a command
/// stamped are announced as well.
fn give_back_sync(vault: &mut Session, snapshot: &mut Snapshot, kept: bool) {
    let Some(keep) = snapshot.take_sync() else {
        return;
    };
    vault.tracker = keep.tracker;
    let stamped = std::mem::replace(&mut vault.announce, keep.announce);
    if kept {
        vault.announce.extend(stamped);
    }
}

/// After the command ran (under the vault lock again): on `failed` put the
/// copies back; otherwise diff, refuse a change outside the row, and record
/// what changed. The history entry is saved with the change.
pub fn finish_call(
    vault: &mut Session,
    call: &AgentCall<'_>,
    mut snapshot: Snapshot,
    failed: bool,
    now: DateTime<Utc>,
) -> Result<ChangeSummary> {
    let (change, result) = if failed {
        give_back_sync(vault, &mut snapshot, false);
        batch::restore(&mut vault.doc, snapshot);
        (Change::default(), ChangeResult::RolledBack)
    } else {
        let checked = batch::compare(&vault.doc, &snapshot);
        give_back_sync(vault, &mut snapshot, checked.is_ok());
        match checked {
            Ok(change) => (change, ChangeResult::Applied),
            Err(_outside) => {
                batch::restore(&mut vault.doc, snapshot);
                (Change::default(), ChangeResult::Refused)
            }
        }
    };
    if result != ChangeResult::Applied {
        settle(vault, call)?;
    }
    if result == ChangeResult::Applied && change.is_empty() {
        return Ok(ChangeSummary {
            change_id: None,
            counts: ChangeCounts::default(),
            result,
        });
    }
    let entry = AgentChange {
        id: uuid::Uuid::new_v4().to_string(),
        author: ChangeAuthor::Agent(call.agent.into()),
        command: call.command.into(),
        area: call.area.into(),
        at: now.to_rfc3339(),
        result,
        counts: change.counts,
        records: bounded(change.records),
        undoes: None,
        undone_by: None,
    };
    let summary = ChangeSummary {
        change_id: Some(entry.id.clone()),
        counts: entry.counts,
        result,
    };
    vault.transact(|tx| {
        push(tx.doc_mut(), entry, now);
        Ok(())
    })?;
    Ok(summary)
}

/// Put the copies back without a history entry (under the vault lock): a
/// change the owner must be asked about first (E7), or one that came out
/// unlike what the owner allowed. Nothing of it stays.
pub fn take_back(vault: &mut Session, call: &AgentCall<'_>, mut snapshot: Snapshot) -> Result<()> {
    give_back_sync(vault, &mut snapshot, false);
    batch::restore(&mut vault.doc, snapshot);
    settle(vault, call)
}

/// After the copies went back: holdings follow the operations, and the file
/// follows the document.
fn settle(vault: &mut Session, call: &AgentCall<'_>) -> Result<()> {
    if call.touches.contains(&Collection::Transactions) {
        crate::usecases::money::portfolio::recompute_holdings(vault);
    }
    vault.persist()
}

/// The most records one history entry keeps. A bigger change keeps its
/// counts only: it cannot be undone and marks no record (the journal offers
/// no «Отменить» for it). 200 entries of this size stay in the low hundreds
/// of megabytes at worst; the usual record is far smaller.
pub const MAX_CHANGE_RECORDS: usize = 2000;

fn bounded(records: Vec<RecordChange>) -> Vec<RecordChange> {
    if records.len() > MAX_CHANGE_RECORDS {
        Vec::new()
    } else {
        records
    }
}

/// Whether the entry kept its records (see [`MAX_CHANGE_RECORDS`]).
pub fn records_kept(entry: &AgentChange) -> bool {
    !(entry.records.is_empty() && entry.counts.size() > 0)
}

/// Add an entry and cut the history to its bound.
pub(crate) fn push(doc: &mut VaultDoc, entry: AgentChange, now: DateTime<Utc>) {
    doc.agent_changes.push(entry);
    prune(doc, now);
}

/// Keep the newest [`MAX_AGENT_CHANGES`] entries of the last
/// [`AGENT_CHANGE_DAYS`] days. An entry with an unreadable time is kept.
pub fn prune(doc: &mut VaultDoc, now: DateTime<Utc>) {
    let oldest = now - Duration::days(AGENT_CHANGE_DAYS);
    doc.agent_changes.retain(|entry| {
        DateTime::parse_from_rfc3339(&entry.at).map_or(true, |at| at.with_timezone(&Utc) >= oldest)
    });
    let extra = doc.agent_changes.len().saturating_sub(MAX_AGENT_CHANGES);
    doc.agent_changes.drain(..extra);
}

/// The journal, newest first.
pub fn journal(doc: &VaultDoc) -> Vec<JournalEntry> {
    doc.agent_changes
        .iter()
        .rev()
        .map(|entry| JournalEntry {
            change_id: entry.id.clone(),
            at: entry.at.clone(),
            agent: match &entry.author {
                ChangeAuthor::Agent(agent) => Some(agent.clone()),
                ChangeAuthor::Owner => None,
            },
            command: entry.command.clone(),
            area: entry.area.clone(),
            counts: entry.counts,
            result: entry.result,
            undone: entry.undone_by.is_some(),
            records_kept: records_kept(entry),
        })
        .collect()
}

/// The agent whose applied, not undone change last wrote `id` of `collection`,
/// unless someone changed the record since (its value is no longer that
/// change's after-value).
pub fn changed_by_agent(doc: &VaultDoc, collection: Collection, id: &str) -> Option<AgentMark> {
    let field = collection.field();
    for entry in doc.agent_changes.iter().rev() {
        let Some(record) = entry
            .records
            .iter()
            .find(|record| record.collection == field && record.id == id)
        else {
            continue;
        };
        let ChangeAuthor::Agent(agent) = &entry.author else {
            return None;
        };
        if entry.result != ChangeResult::Applied || entry.undone_by.is_some() {
            return None;
        }
        return collection
            .holds_after(doc, record)
            .ok()
            .filter(|holds| *holds)
            .map(|_| AgentMark {
                agent: agent.clone(),
                change_id: entry.id.clone(),
                at: entry.at.clone(),
            });
    }
    None
}

/// Why a change cannot be undone; each has the code the owner's window reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UndoRefusal {
    /// Not in the history: it never was, or it is older than the history keeps.
    Gone,
    /// Not an agent's applied change (rolled back, refused, or the owner's
    /// own undo), or one too big to keep its records.
    NotUndoable,
    AlreadyUndone,
    /// Every record it touched changed since: nothing of it is left to put back.
    ChangedSince,
}

impl UndoRefusal {
    pub fn code(self) -> &'static str {
        match self {
            Self::Gone => "AGENT_UNDO_GONE",
            Self::NotUndoable => "AGENT_UNDO_NOT_UNDOABLE",
            Self::AlreadyUndone => "AGENT_UNDO_ALREADY",
            Self::ChangedSince => "AGENT_UNDO_CHANGED_SINCE",
        }
    }

    pub fn message(self) -> &'static str {
        match self {
            Self::Gone => "the change is no longer in the history",
            Self::NotUndoable => "only an agent's applied change can be undone",
            Self::AlreadyUndone => "the change is undone already",
            Self::ChangedSince => "every record of the change was changed since",
        }
    }

    fn error(self, change_id: &str) -> Error {
        let text = format!("{} ({change_id})", self.message());
        match self {
            Self::Gone => Error::NotFound(text),
            _ => Error::InvalidInput(text),
        }
    }
}

/// Whether the owner may undo `change_id` now; `None` when they may.
pub fn undo_refusal(doc: &VaultDoc, change_id: &str) -> Option<UndoRefusal> {
    let Some(target) = doc.agent_changes.iter().find(|entry| entry.id == change_id) else {
        return Some(UndoRefusal::Gone);
    };
    if !matches!(target.author, ChangeAuthor::Agent(_))
        || target.result != ChangeResult::Applied
        || !records_kept(target)
    {
        return Some(UndoRefusal::NotUndoable);
    }
    if target.undone_by.is_some() {
        return Some(UndoRefusal::AlreadyUndone);
    }
    let any_left = target.records.iter().any(|record| {
        Collection::from_field(&record.collection)
            .is_some_and(|collection| collection.holds_after(doc, record).unwrap_or(false))
    });
    (!any_left).then_some(UndoRefusal::ChangedSince)
}

/// Undo an agent's change: each record goes back to its value before unless
/// it changed since (then it is left and named, the rule of `sync_undo`).
/// The undo is the owner's change and goes into the history and journal.
/// Refused as [`undo_refusal`] says.
pub fn undo(vault: &mut Session, change_id: &str, now: DateTime<Utc>) -> Result<UndoReport> {
    if let Some(refusal) = undo_refusal(&vault.doc, change_id) {
        return Err(refusal.error(change_id));
    }
    let Some(target) = vault
        .doc
        .agent_changes
        .iter()
        .find(|entry| entry.id == change_id)
        .cloned()
    else {
        return Err(UndoRefusal::Gone.error(change_id));
    };
    let undo_id = uuid::Uuid::new_v4().to_string();
    let still_used = still_used(&vault.doc, &target)?;
    let report = vault.transact(|tx| {
        let doc = tx.doc_mut();
        let mut restored = Vec::new();
        let mut left = Vec::new();
        let mut counts = ChangeCounts::default();
        for record in target.records.iter().rev() {
            let Some(collection) = Collection::from_field(&record.collection) else {
                left.push((record.collection.clone(), record.id.clone()));
                continue;
            };
            let key = (record.collection.clone(), record.id.clone());
            if still_used.contains(&key) {
                left.push(key);
                continue;
            }
            match collection.undo(doc, record)? {
                UndoStep::Restored => {
                    match (&record.before, &record.after) {
                        (None, _) => counts.removed += 1,
                        (_, None) => counts.added += 1,
                        _ => counts.changed += 1,
                    }
                    restored.push(RecordChange {
                        collection: record.collection.clone(),
                        id: record.id.clone(),
                        before: record.after.clone(),
                        after: record.before.clone(),
                    });
                }
                UndoStep::ChangedSince => left.push((record.collection.clone(), record.id.clone())),
            }
        }
        let report = UndoReport {
            change_id: undo_id.clone(),
            restored: restored.len(),
            left,
            still_used: still_used.clone(),
        };
        if let Some(entry) = doc
            .agent_changes
            .iter_mut()
            .find(|entry| entry.id == target.id)
        {
            entry.undone_by = Some(undo_id.clone());
        }
        push(
            doc,
            AgentChange {
                id: undo_id.clone(),
                author: ChangeAuthor::Owner,
                command: "undo".into(),
                area: target.area.clone(),
                at: now.to_rfc3339(),
                result: ChangeResult::Applied,
                counts,
                records: bounded(restored),
                undoes: Some(target.id.clone()),
                undone_by: None,
            },
            now,
        );
        Ok(report)
    })?;
    if target
        .records
        .iter()
        .any(|record| record.collection == Collection::Transactions.field())
    {
        crate::usecases::money::portfolio::recompute_holdings(vault);
        vault.persist()?;
    }
    Ok(report)
}

/// The records `target` added that a record outside the change names now
/// (by its id), so undoing them would leave a dangling link: a category the
/// owner filed an operation under, a contact a debt points at.
///
/// The search is textual: the document as JSON (without the local fields)
/// holds the id as a JSON string `"<id>"` this many times, less the times
/// the change's own records hold it now, plus the times they will hold it
/// once undone. Ids are UUIDs or keys of the vault's own making; a short key
/// that happens to equal some other text counts as named, and the record is
/// left: the error goes the safe way.
fn still_used(doc: &VaultDoc, target: &AgentChange) -> Result<Vec<(String, String)>> {
    fn normal(text: Option<&str>) -> Result<String> {
        let Some(text) = text else {
            return Ok(String::new());
        };
        let value: serde_json::Value = serde_json::from_str(text)
            .map_err(|error| Error::Serialize(format!("agent change: {error}")))?;
        Ok(value.to_string())
    }
    let holding: Vec<&RecordChange> = target
        .records
        .iter()
        .filter(|record| {
            Collection::from_field(&record.collection)
                .is_some_and(|collection| collection.holds_after(doc, record).unwrap_or(false))
        })
        .collect();
    if !holding.iter().any(|record| record.before.is_none()) {
        return Ok(Vec::new());
    }
    let mut value =
        serde_json::to_value(doc).map_err(|error| Error::Serialize(error.to_string()))?;
    if let Some(fields) = value.as_object_mut() {
        for name in super::collection::NOT_COLLECTIONS {
            fields.remove(*name);
        }
    }
    let whole = value.to_string();
    let texts = holding
        .iter()
        .map(|record| {
            Ok((
                normal(record.after.as_deref())?,
                normal(record.before.as_deref())?,
            ))
        })
        .collect::<Result<Vec<_>>>()?;
    // Fixed point: a record left stays in the document and may name another.
    let mut kept = vec![false; holding.len()];
    loop {
        let mut grew = false;
        for (index, record) in holding.iter().enumerate() {
            if record.before.is_some() || kept[index] {
                continue;
            }
            let needle = serde_json::Value::String(record.id.clone()).to_string();
            let count = |text: &str| text.matches(needle.as_str()).count() as i64;
            let mut named = count(&whole);
            for (other, (after, before)) in texts.iter().enumerate() {
                named -= count(after);
                named += if kept[other] {
                    count(after)
                } else {
                    count(before)
                };
            }
            if named > 0 {
                kept[index] = true;
                grew = true;
            }
        }
        if !grew {
            break;
        }
    }
    Ok(holding
        .iter()
        .zip(kept)
        .filter(|(_, kept)| *kept)
        .map(|(record, _)| (record.collection.clone(), record.id.clone()))
        .collect())
}
