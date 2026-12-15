//! What the socket needs from the parts built elsewhere: pairing (T5), the
//! agent's rights (T5), the batch around a write (T3) and the owner's switch.
//! Pairing is `auth::VaultAuth`, rights `rights::VaultRights`, the switch
//! and the paired agents are read from the open vault; the batch and
//! the preview the owner is asked about (E7) are [`VaultBatch`].

use kopek_usecases::usecases::agent::Change;
use serde_json::Value;

use crate::agent_access::Command;

use super::protocol::CallError;

/// A paired agent, as pairing names it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentId(pub String);

/// What the server sent in its first frame and the agent signs:
/// `challenge || vault id || socket path` (see `auth::signed_message`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Challenge {
    /// Fresh random bytes of this connection.
    pub nonce: [u8; 32],
    pub vault_id: String,
    pub socket_path: String,
    /// The process that connected (pid and executable), as the kernel names
    /// it; not signed, shown to the owner with a pair request.
    pub peer: kopek_usecases::usecases::agent::pairing::Requester,
}

/// What the hello frame turned out to be.
#[derive(Debug, Clone, PartialEq)]
pub enum Admission {
    /// A paired agent proved its key: the connection goes on.
    Agent(AgentId),
    /// A pair request was taken: answer this and close.
    Reply(Value),
}

/// Pairing and the key check (T5): turns the hello frame into an agent.
pub trait AgentAuth: Send + Sync {
    fn authenticate(&self, hello: &Value, challenge: &Challenge) -> Result<Admission, CallError>;
}

/// No agent gets in (tests of the socket alone).
#[cfg(test)]
pub struct RefuseAll;

#[cfg(test)]
impl AgentAuth for RefuseAll {
    fn authenticate(&self, _hello: &Value, _challenge: &Challenge) -> Result<Admission, CallError> {
        Err(CallError::new("AGENT_UNKNOWN", "this agent is not paired"))
    }
}

/// Why a change waits for the owner (E7).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AskReason {
    Delete,
    Bulk,
    RunsLater,
    /// More than [`ASK_ABOVE_RECORDS`] records, known after the run.
    Size,
    /// The agent's «Спрашивать каждое изменение».
    EveryChange,
}

impl AskReason {
    /// As the request names it.
    pub fn name(self) -> &'static str {
        match self {
            Self::Delete => "delete",
            Self::Bulk => "bulk",
            Self::RunsLater => "runs_later",
            Self::Size => "size",
            Self::EveryChange => "every_change",
        }
    }
}

/// A change of more records than this asks the owner.
pub const ASK_ABOVE_RECORDS: u32 = 20;

/// The agent's rights per area (T5). Asked after the table, before the call.
pub trait AgentRights: Send + Sync {
    fn allows(&self, agent: &AgentId, command: &Command) -> bool;

    /// Whether a write of `command` must wait for the owner, and why.
    fn asks(&self, _agent: &AgentId, _command: &Command) -> Option<AskReason> {
        None
    }

    /// The name the owner gave the agent, for the question.
    fn name(&self, agent: &AgentId) -> String {
        agent.0.clone()
    }

    /// The IANA zone the app cuts days in, told to the agent in the welcome frame.
    fn zone(&self) -> Option<String> {
        None
    }
}

/// An agent may do nothing (tests).
#[cfg(test)]
pub struct NoRights;

#[cfg(test)]
impl AgentRights for NoRights {
    fn allows(&self, _agent: &AgentId, _command: &Command) -> bool {
        false
    }
}

/// What a batch reports of a write that went through it, as the diff counts.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct BatchReport {
    pub added: u32,
    pub updated: u32,
    pub removed: u32,
}

impl BatchReport {
    /// Records the write touched in all.
    pub fn total(&self) -> u32 {
        self.added + self.updated + self.removed
    }
}

/// What a write is held to before its batch is kept (E7).
#[derive(Debug, Clone)]
pub enum BatchCheck {
    /// More than [`ASK_ABOVE_RECORDS`] records are put back: ask first.
    Size,
    /// What the owner allowed: a change unlike it is put back.
    Same(Change),
}

/// How a write through the batch ended.
#[derive(Debug)]
pub enum BatchRun {
    /// The command's answer and the counts of what it kept.
    Done(Result<Value, CallError>, BatchReport),
    /// Too big to keep unasked; put back. The owner is asked with this.
    Ask(Change),
    /// Not what the owner allowed; put back.
    ChangedSince,
}

/// A call that changed nothing, for the journal (E11): a read that ran, or
/// a read or write refused before it ran. Only the table's row and the
/// result code: never the arguments or the answer.
#[derive(Debug, Clone, Copy)]
pub struct CallJournal<'call> {
    pub kind: kopek_model::CallKind,
    pub row: &'static Command,
    /// `ok` or the error code.
    pub code: &'call str,
}

/// The batch around one write (T3): the diff before and after, the undo, the
/// mark «made by agent X», the journal; and the preview the owner is asked
/// about (E7). `perform` runs the command once; it gets the batch id to put
/// in the invoke's `x-kopek-agent-batch` header (`None`: the command runs
/// outside any batch).
pub trait AgentBatch: Send + Sync {
    fn run(
        &self,
        agent: &AgentId,
        command: &Command,
        check: &BatchCheck,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> BatchRun;

    /// Run the command on a copy of the vault: what it would change. Nothing stays.
    fn preview(
        &self,
        agent: &AgentId,
        command: &Command,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> Result<Change, CallError>;

    /// Add `call` of `agent` to the journal of the open vault `vault_id`.
    /// Nothing when no vault or another one is open (locked: skipped).
    fn journal(&self, _agent: &AgentId, _vault_id: &str, _call: &CallJournal<'_>) {}
}

/// Runs the write as it is, with nothing counted (tests of the socket alone).
#[cfg(test)]
pub struct NoBatch;

#[cfg(test)]
impl AgentBatch for NoBatch {
    fn run(
        &self,
        _agent: &AgentId,
        _command: &Command,
        _check: &BatchCheck,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> BatchRun {
        BatchRun::Done(perform(None), BatchReport::default())
    }

    fn preview(
        &self,
        _agent: &AgentId,
        _command: &Command,
        _perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> Result<Change, CallError> {
        Ok(Change::default())
    }
}

/// Whether the owner turned agent access on (Settings › Security) in the
/// open vault. Off while locked.
pub fn agent_access_enabled<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> bool {
    with_doc(
        app,
        kopek_usecases::usecases::agent::pairing::access_enabled,
    )
}

/// Whether at least one agent is paired on this device in the open vault.
pub fn any_agent_paired<R: tauri::Runtime>(app: &tauri::AppHandle<R>, device_id: &str) -> bool {
    with_doc(app, |doc| {
        kopek_usecases::usecases::agent::pairing::any_agent_paired(doc, device_id)
    })
}

fn with_doc<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    read: impl FnOnce(&kopek_usecases::model::vault::VaultDoc) -> bool,
) -> bool {
    use tauri::Manager;
    let Some(state) = app.try_state::<crate::commands::AppState>() else {
        return false;
    };
    let Ok(guard) = state.vault.lock() else {
        return false;
    };
    guard.as_ref().is_some_and(|vault| read(&vault.doc))
}

/// The real batch: `crate::agent_access::run_as_agent` under the vault hold.
pub struct VaultBatch<R: tauri::Runtime> {
    pub app: tauri::AppHandle<R>,
    pub writes: crate::agent_access::AgentWrites,
}

fn to_ipc(error: CallError) -> crate::ipc::IpcError {
    crate::ipc::IpcError::from(format!("{}: {}", error.code, error.message).as_str())
}

fn from_ipc(error: &crate::ipc::IpcError) -> CallError {
    super::dispatch::map_error(Value::String(error.to_string()))
}

impl<R: tauri::Runtime> AgentBatch for VaultBatch<R> {
    fn run(
        &self,
        agent: &AgentId,
        command: &Command,
        check: &BatchCheck,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> BatchRun {
        use crate::agent_access::{Check, Ran};
        use tauri::Manager;

        let state = self.app.state::<crate::commands::AppState>();
        let check = match check {
            BatchCheck::Size => Check::Size(ASK_ABOVE_RECORDS),
            BatchCheck::Same(preview) => Check::Same(preview),
        };
        let outcome = crate::agent_access::run_checked(
            state.inner(),
            &self.writes,
            &agent.0,
            command,
            check,
            |batch| perform(batch).map_err(to_ipc),
        );
        match outcome {
            Ok(Ran::Done(value, summary)) => {
                let report = summary.map_or_else(BatchReport::default, |summary| BatchReport {
                    added: summary.counts.added,
                    updated: summary.counts.changed,
                    removed: summary.counts.removed,
                });
                BatchRun::Done(Ok(value), report)
            }
            Ok(Ran::Ask(change)) => BatchRun::Ask(change),
            Ok(Ran::ChangedSince) => BatchRun::ChangedSince,
            Err(error) => BatchRun::Done(Err(from_ipc(&error)), BatchReport::default()),
        }
    }

    fn preview(
        &self,
        agent: &AgentId,
        command: &Command,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> Result<Change, CallError> {
        use tauri::Manager;

        let state = self.app.state::<crate::commands::AppState>();
        crate::agent_access::preview_as_agent(
            state.inner(),
            &self.writes,
            &agent.0,
            command,
            |batch| perform(batch).map_err(to_ipc),
        )
        .map_err(|error| from_ipc(&error))
    }

    fn journal(&self, agent: &AgentId, vault_id: &str, call: &CallJournal<'_>) {
        use tauri::Manager;

        let state = self.app.state::<crate::commands::AppState>();
        let Ok(mut guard) = state.vault.lock() else {
            return;
        };
        let Some(vault) = guard.as_mut().filter(|vault| vault.doc.id == vault_id) else {
            return;
        };
        let area = format!("{:?}", call.row.area);
        let also: Vec<String> = call
            .row
            .also_reads
            .iter()
            .map(|area| format!("{area:?}"))
            .collect();
        let also: Vec<&str> = also.iter().map(String::as_str).collect();
        kopek_usecases::usecases::agent::note_call(
            vault,
            &kopek_usecases::usecases::agent::CallNote {
                kind: call.kind,
                agent: &agent.0,
                command: call.row.name,
                area: &area,
                also_reads: &also,
                code: call.code,
            },
            chrono::Utc::now(),
        );
    }
}
