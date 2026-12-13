//! The record of one change an agent made to the vault, or of the owner's
//! undo of one (spec `vault-cli`, E6 and E11). Kept in the vault as this
//! device's own data: `agent_changes` is in `registry::LOCAL` and never syncs.
//! The per-record values are what undo puts back; the journal shows only the
//! counts and never a value.
//!
//! An agent's call that changed nothing (a read, or a call refused before it
//! ran) is an [`AgentCallLine`] in `agent_calls`, also local: who, which
//! command, its areas and the result code, never an argument or a value.

use serde::{Deserialize, Serialize};

/// Most changes kept: the history is cut to the newest `MAX_AGENT_CHANGES`
/// and to the last `AGENT_CHANGE_DAYS` days, whichever keeps fewer.
pub const MAX_AGENT_CHANGES: usize = 200;
/// Days a change stays undoable and in the journal.
pub const AGENT_CHANGE_DAYS: i64 = 30;

/// Most call lines kept, apart from the changes: a polling agent fills this
/// list, never the undo history. Cut to the last [`AGENT_CHANGE_DAYS`] days too.
pub const MAX_AGENT_CALLS: usize = 500;
/// Calls of one agent to one command with one result within this many
/// seconds of a line's first call fold into that line.
pub const AGENT_CALL_FOLD_SECS: i64 = 60;

/// What a call line records.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CallKind {
    /// A read that ran: its result code is `ok` or the command's error code.
    Read,
    /// A read or a write refused before it ran: no right, or a closed row.
    Refused,
}

/// One line of the journal for calls that changed nothing: no arguments, no
/// values, no counts of what was returned. Not undoable, no mark.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentCallLine {
    pub kind: CallKind,
    /// The agent's id.
    pub agent: String,
    /// The IPC command (a row of the table, never the agent's own text).
    pub command: String,
    /// The area of the command's row (its debug name).
    pub area: String,
    /// The row's `also_reads` areas.
    #[serde(default)]
    pub also_reads: Vec<String>,
    /// `ok` or the error code.
    pub code: String,
    /// RFC 3339 of the first call of the line.
    pub at: String,
    /// RFC 3339 of the last call folded into the line.
    pub last_at: String,
    /// Calls folded into the line.
    pub count: u32,
}

/// Who made a change: a paired agent, or the owner undoing an agent's change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "kind", content = "id")]
pub enum ChangeAuthor {
    Agent(String),
    Owner,
}

/// How a change ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChangeResult {
    /// Applied and kept.
    Applied,
    /// The command failed; what it had changed was put back.
    RolledBack,
    /// The command changed a collection its row does not declare; put back.
    Refused,
}

/// One record before and after, as JSON text (every vault format carries a
/// string). `None` before: the record was added; `None` after: removed.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecordChange {
    /// The `VaultDoc` field.
    pub collection: String,
    /// The record's key in its collection; a single field is its own name.
    pub id: String,
    #[serde(default)]
    pub before: Option<String>,
    #[serde(default)]
    pub after: Option<String>,
}

/// Records added, changed and removed.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChangeCounts {
    pub added: u32,
    pub changed: u32,
    pub removed: u32,
}

impl ChangeCounts {
    /// Records touched in all: the size the asking rule (E7) compares.
    pub fn size(&self) -> u32 {
        self.added + self.changed + self.removed
    }
}

/// One change in the history.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AgentChange {
    pub id: String,
    pub author: ChangeAuthor,
    /// The IPC command, or `undo` for an owner's undo.
    pub command: String,
    /// The area of the command's row (its debug name).
    pub area: String,
    /// RFC 3339.
    pub at: String,
    pub result: ChangeResult,
    pub counts: ChangeCounts,
    /// What changed; empty for a change that was put back.
    #[serde(default)]
    pub records: Vec<RecordChange>,
    /// The change this one undid.
    #[serde(default)]
    pub undoes: Option<String>,
    /// The change was undone, by the change with this id.
    #[serde(default)]
    pub undone_by: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_call_line_round_trips_and_an_old_one_without_also_reads_loads() {
        let line = AgentCallLine {
            kind: CallKind::Refused,
            agent: "agent-1".into(),
            command: "create_contact".into(),
            area: "Contacts".into(),
            also_reads: vec!["Accounts".into()],
            code: "AGENT_FORBIDDEN".into(),
            at: "2026-12-12T10:00:00+00:00".into(),
            last_at: "2026-12-12T10:00:30+00:00".into(),
            count: 2,
        };
        let text = serde_json::to_string(&line).unwrap();
        assert!(text.contains(r#""kind":"refused""#));
        assert_eq!(serde_json::from_str::<AgentCallLine>(&text).unwrap(), line);
        let old = r#"{"kind":"read","agent":"a","command":"list_contacts","area":"Contacts",
            "code":"ok","at":"2026-12-12T10:00:00Z","last_at":"2026-12-12T10:00:00Z","count":1}"#;
        assert!(
            serde_json::from_str::<AgentCallLine>(old)
                .unwrap()
                .also_reads
                .is_empty()
        );
    }

    #[test]
    fn a_vault_saved_before_the_read_journal_loads_with_none() {
        let mut value = serde_json::to_value(crate::VaultDoc::default()).unwrap();
        assert!(
            value
                .as_object_mut()
                .unwrap()
                .remove("agent_calls")
                .is_some()
        );
        let doc: crate::VaultDoc = serde_json::from_value(value).unwrap();
        assert!(doc.agent_calls.is_empty());
    }
}
