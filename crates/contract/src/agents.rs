//! IPC types of the owner's agent settings (spec `vault-cli`, E4, E5, E11):
//! the paired agents, «Подключить агента», rights per area, the journal.
//! An agent's key never appears here; the journal carries no record values.

use serde::{Deserialize, Serialize};

pub use kopek_model::{AccessLevel, AgentArea, AgentRights};

/// One agent paired on this device.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentView {
    pub id: String,
    pub name: String,
    /// RFC 3339.
    pub created_at: String,
    pub last_seen: Option<String>,
    pub rights: AgentRights,
    pub ask_every_change: bool,
    /// RFC 3339 of the revoke; a revoked agent never connects again.
    pub revoked_at: Option<String>,
}

/// A pair request waiting for the owner: the name the agent gave, the six
/// digits its CLI printed and the process that sent it, as the kernel names
/// it (so the owner tells a squatter apart).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentPairingRequestView {
    pub name: String,
    pub code: String,
    /// From `SO_PEERCRED`; `None` where the kernel does not say.
    pub pid: Option<u32>,
    /// The basename of the requester's executable, or `unknown`.
    pub exe: String,
}

/// «Подключить агента» while it is open.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentPairingView {
    /// Seconds until the window closes.
    pub expires_in_secs: u32,
    pub request: Option<AgentPairingRequestView>,
}

/// Settings › Security › «Агенты».
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentsView {
    /// The owner's switch for agent access.
    pub enabled: bool,
    pub agents: Vec<AgentView>,
    /// `Some` while «Подключить агента» is open.
    pub pairing: Option<AgentPairingView>,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SetAgentRightsInput {
    pub id: String,
    pub rights: AgentRights,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SetAgentAskInput {
    pub id: String,
    pub ask_every_change: bool,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RenameAgentInput {
    pub id: String,
    pub name: String,
}

/// What a journal line records (E11).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum AgentJournalKind {
    /// An agent's write, or the owner's undo of one.
    #[default]
    Change,
    /// A read that ran.
    Read,
    /// A read or a write refused before it ran (no right, a closed row).
    Refused,
}

/// One line of the journal (E11): time, agent, command, area, counts,
/// result. A read or a refusal carries no argument, no value and no count
/// of what was returned.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentJournalEntryView {
    pub kind: AgentJournalKind,
    /// RFC 3339 of the change, or of the first call of the line.
    pub at: String,
    /// RFC 3339 of the last call folded into the line; `at` for a change.
    pub last_at: String,
    /// Calls folded into the line (same agent and command within a minute); 1 for a change.
    pub count: u32,
    /// `None`: the owner's own undo.
    pub agent_id: Option<String>,
    pub agent_name: Option<String>,
    pub command: String,
    pub area: String,
    /// The row's other areas a read sees; empty for a change.
    pub also_reads: Vec<String>,
    pub added: u32,
    pub changed: u32,
    pub removed: u32,
    /// A change: `applied`, `rolled_back` or `refused`. A read or a refusal:
    /// `ok` or the error code (`AGENT_FORBIDDEN`, `AGENT_CLOSED`, `NOT_FOUND`...).
    pub result: String,
    pub undone: bool,
    /// Pass it to `undo_agent_change`: `Some` for an agent's applied change
    /// not undone yet, `None` for anything else.
    pub change_id: Option<String>,
}

/// What «Отменить» did (`undo_agent_change`).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentUndoView {
    /// Records put back as they were before the agent's change.
    pub restored: u32,
    /// Records changed since by someone else, left as they are.
    pub left: u32,
}

/// One record an agent's change would touch, as the owner is asked (E7): a
/// name the owner can read, never an amount; the dialog opens the record by
/// its id for the rest.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentApprovalRecord {
    /// The vault collection (`contacts`, `transactions`, ...).
    pub collection: String,
    pub id: String,
    /// The record's name; empty when it has none.
    pub title: String,
    /// `added`, `changed` or `removed`.
    pub kind: String,
}

/// An agent's change waiting for «Разрешить» (E7); also the payload of
/// `agent-approval-requested`. Made by running the change on a copy.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentApprovalRequest {
    /// Pass it to `answer_agent_approval`.
    pub id: String,
    pub agent_id: String,
    pub agent_name: String,
    pub command: String,
    /// The row's area, snake_case.
    pub area: String,
    /// `delete`, `bulk`, `runs_later`, `size` or `every_change`.
    pub reason: String,
    pub added: u32,
    pub changed: u32,
    pub removed: u32,
    /// The first records of the change; `more` counts the rest.
    pub records: Vec<AgentApprovalRecord>,
    pub more: u32,
    /// Seconds the owner has to answer, counted from the request.
    pub expires_in_secs: u32,
}

/// The owner's answer to an agent's waiting change.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AnswerAgentApprovalInput {
    pub id: String,
    pub allow: bool,
}
