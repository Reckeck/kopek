//! What the socket needs from the parts built elsewhere: pairing (T5), the
//! agent's rights (T5), the batch around a write (T3) and the owner's switch.
//! Pairing is `auth::VaultAuth`, rights `rights::VaultRights`, the switch
//! and the paired agents are read from the open vault; the batch is
//! [`VaultBatch`]. The owner's question (E7) refuses until T6.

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
    /// More than [`ASK_ABOVE_RECORDS`] records, known after the dry run (T6).
    #[allow(dead_code, reason = "raised by T6's dry run")]
    Size,
    /// The agent's «Спрашивать каждое изменение».
    EveryChange,
}

/// A change of more records than this asks the owner.
#[allow(dead_code, reason = "compared by T6's dry run")]
pub const ASK_ABOVE_RECORDS: u32 = 20;

/// What the owner is asked about. `size` is `None` until the dry run (T6) exists.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChangePreview {
    pub agent: AgentId,
    pub command: &'static str,
    pub reason: AskReason,
    pub size: Option<u32>,
}

/// The owner's answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    #[allow(dead_code, reason = "given by T6's dialog")]
    Allow,
    Refuse,
}

/// Ask the owner in the app (E7). T6 builds the dialog, the dry run and the
/// two-minute time-out; until then every such change is refused.
pub fn ask_owner(_preview: &ChangePreview) -> Decision {
    Decision::Refuse
}

/// The agent's rights per area (T5). Asked after the table, before the call.
pub trait AgentRights: Send + Sync {
    fn allows(&self, agent: &AgentId, command: &Command) -> bool;

    /// Whether a write of `command` must wait for the owner, and why.
    fn asks(&self, _agent: &AgentId, _command: &Command) -> Option<AskReason> {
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

/// The batch around one write (T3): the diff before and after, the undo, the
/// mark «made by agent X», the journal. `perform` runs the command once; it
/// gets the batch id to put in the invoke's `x-kopek-agent-batch` header
/// (`None`: the command runs outside any batch).
pub trait AgentBatch: Send + Sync {
    fn run(
        &self,
        agent: &AgentId,
        command: &Command,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> (Result<Value, CallError>, BatchReport);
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
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> (Result<Value, CallError>, BatchReport) {
        (perform(None), BatchReport::default())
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

impl<R: tauri::Runtime> AgentBatch for VaultBatch<R> {
    fn run(
        &self,
        agent: &AgentId,
        command: &Command,
        perform: &mut dyn FnMut(Option<u64>) -> Result<Value, CallError>,
    ) -> (Result<Value, CallError>, BatchReport) {
        use tauri::Manager;

        let state = self.app.state::<crate::commands::AppState>();
        let outcome = crate::agent_access::run_as_agent(
            state.inner(),
            &self.writes,
            &agent.0,
            command,
            |batch| {
                perform(batch).map_err(|error| {
                    crate::ipc::IpcError::from(
                        format!("{}: {}", error.code, error.message).as_str(),
                    )
                })
            },
        );
        match outcome {
            Ok((value, summary)) => {
                let report = summary.map_or_else(BatchReport::default, |summary| BatchReport {
                    added: summary.counts.added,
                    updated: summary.counts.changed,
                    removed: summary.counts.removed,
                });
                (Ok(value), report)
            }
            Err(error) => (
                Err(super::dispatch::map_error(Value::String(error.to_string()))),
                BatchReport::default(),
            ),
        }
    }
}
