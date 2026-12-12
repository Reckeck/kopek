//! What the socket needs from the parts built elsewhere: pairing (T5), the
//! agent's rights (T5), the batch around a write (T3) and the owner's switch.
//! Pairing, rights and the switch have a closed default here, so nothing is
//! reachable until they are wired; the batch is [`VaultBatch`].

use serde_json::Value;

use crate::agent_access::Command;

use super::protocol::CallError;

/// A paired agent, as pairing names it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentId(pub String);

/// Pairing (T5): turns the first frame of a connection into an agent.
pub trait AgentAuth: Send + Sync {
    fn authenticate(&self, hello: &Value) -> Result<AgentId, CallError>;
}

/// Until pairing lands no agent gets in.
pub struct RefuseAll;

impl AgentAuth for RefuseAll {
    fn authenticate(&self, _hello: &Value) -> Result<AgentId, CallError> {
        Err(CallError::new("AGENT_UNKNOWN", "this agent is not paired"))
    }
}

/// The agent's rights per area (T5). Asked after the table, before the call.
pub trait AgentRights: Send + Sync {
    fn allows(&self, agent: &AgentId, command: &Command) -> bool;
}

/// Until rights land an agent may do nothing.
pub struct NoRights;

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

/// Whether the owner turned agent access on (Settings › Security). Off until
/// the setting exists.
pub fn agent_access_enabled() -> bool {
    false
}

/// Whether at least one agent is paired. None until pairing exists.
pub fn any_agent_paired() -> bool {
    false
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
