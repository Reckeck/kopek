//! The record of one change an agent made to the vault, or of the owner's
//! undo of one (spec `vault-cli`, E6 and E11). Kept in the vault as this
//! device's own data: `agent_changes` is in `registry::LOCAL` and never syncs.
//! The per-record values are what undo puts back; the journal shows only the
//! counts and never a value.

use serde::{Deserialize, Serialize};

/// Most changes kept: the history is cut to the newest `MAX_AGENT_CHANGES`
/// and to the last `AGENT_CHANGE_DAYS` days, whichever keeps fewer.
pub const MAX_AGENT_CHANGES: usize = 200;
/// Days a change stays undoable and in the journal.
pub const AGENT_CHANGE_DAYS: i64 = 30;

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
