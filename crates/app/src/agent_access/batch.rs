//! An agent's write as one batch around the command it calls (E6), the glue
//! between the socket (T4) and `kopek_usecases::usecases::agent`.
//!
//! The whole batch runs under one hold of the vault (`crate::vault_mutex`):
//!
//! 1. [`AgentWrites`] lets one agent write run at a time, whichever agent asks.
//! 2. The batch takes the agent hold: from now on only the command it runs
//!    reaches the vault; the owner's commands, the scheduler and sync wait.
//!    The copies of the row's collections are taken and the open vault's id
//!    is remembered.
//! 3. The command runs (through the window's entry, on whatever thread or
//!    task Tauri gives it) with the batch id in its invoke headers; its
//!    `State` claims the hold, so its own vault locks pass.
//! 4. Still under the hold: the vault must be the same one (it always is
//!    through the gate, which waits for the call before a lock or a swap);
//!    then the diff, the refusal of a change outside the row, or the rollback
//!    when the command failed, and the history entry. Then the hold ends.
//!
//! So nothing but the agent's command can change the vault between the copy
//! and the diff: the batch holds exactly the agent's change.

use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};

use kopek_base::Error;
use kopek_usecases::usecases::agent::{self, AgentCall, ChangeSummary};
use serde_json::Value;

use super::{Access, Command};
use crate::commands::{AppState, VaultSlot};
use crate::ipc::IpcError;

/// One agent write at a time.
#[derive(Debug, Default)]
pub(crate) struct AgentWrites {
    gate: Mutex<()>,
}

static NEXT_BATCH: AtomicU64 = AtomicU64::new(1);

fn poisoned<T>(_: T) -> IpcError {
    Error::Crypto("lock poisoned".into()).into()
}

/// Run `call` (the command, through the window's entry) for `agent` as one
/// batch. `call` gets the batch id to put in the invoke's
/// `crate::vault_mutex::AGENT_BATCH_HEADER` (`None` for a read, which runs as
/// it is and has no summary). The caller has checked the row is open and the
/// agent's rights.
pub(crate) fn run_as_agent(
    state: &AppState,
    writes: &AgentWrites,
    agent: &str,
    row: &Command,
    call: impl FnOnce(Option<u64>) -> Result<Value, IpcError>,
) -> Result<(Value, Option<ChangeSummary>), IpcError> {
    if row.access == Access::Read {
        return call(None).map(|value| (value, None));
    }
    if let Some(reason) = row.closed {
        return Err(
            Error::InvalidInput(format!("{} is closed to agents: {reason}", row.name)).into(),
        );
    }
    let area = format!("{:?}", row.area);
    let batch = AgentCall {
        agent,
        command: row.name,
        area: &area,
        touches: row.touches,
    };
    let _one_at_a_time = writes
        .gate
        .lock()
        .map_err(|_| Error::Crypto("agent gate poisoned".into()))?;
    let id = NEXT_BATCH.fetch_add(1, Ordering::Relaxed);
    let hold = state.vault.hold_for_agent(id);
    let (vault_id, snapshot) = {
        let guard = hold.vault().map_err(poisoned)?;
        let vault = guard.vault()?;
        (vault.doc.id.clone(), agent::begin_call(vault, &batch))
    };
    let outcome = call(Some(id));
    let mut guard = hold.vault().map_err(poisoned)?;
    let vault = guard.vault_mut()?;
    if vault.doc.id != vault_id {
        return Err(Error::RequiresUnlock.into());
    }
    let summary = agent::finish_call(
        vault,
        &batch,
        snapshot,
        outcome.is_err(),
        chrono::Utc::now(),
    )?;
    drop(guard);
    drop(hold);
    if summary.result == kopek_model::ChangeResult::Refused {
        return Err(Error::InvalidInput(format!(
            "{} changed what its row does not declare; put back",
            row.name
        ))
        .into());
    }
    outcome.map(|value| (value, Some(summary)))
}
