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

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};

use kopek_base::Error;
use kopek_usecases::usecases::agent::{self, AgentCall, Change, ChangeSummary};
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

/// What a write is held to before its batch is kept (E7).
#[derive(Debug, Clone, Copy)]
pub(crate) enum Check<'preview> {
    /// Kept as it is (the batch alone: rollback on error, refusal outside the row).
    None,
    /// A change of more records than this is put back: the owner is asked first.
    Size(u32),
    /// The owner allowed this preview: a change unlike it is put back.
    Same(&'preview Change),
}

/// How a checked write ended.
#[derive(Debug)]
pub(crate) enum Ran {
    /// Kept (or rolled back on the command's error, which `run_as_agent` returns).
    Done(Value, Option<ChangeSummary>),
    /// Over [`Check::Size`]: put back with no history entry; ask with this.
    Ask(Change),
    /// Unlike [`Check::Same`]: put back with no history entry.
    ChangedSince,
}

fn closed_refusal(row: &Command) -> Option<IpcError> {
    row.closed.map(|reason| {
        Error::InvalidInput(format!("{} is closed to agents: {reason}", row.name)).into()
    })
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
    match run_checked(state, writes, agent, row, Check::None, call)? {
        Ran::Done(value, summary) => Ok((value, summary)),
        Ran::Ask(_) | Ran::ChangedSince => Err(Error::InvalidInput(format!(
            "{} was put back by a check it was not given",
            row.name
        ))
        .into()),
    }
}

/// [`run_as_agent`] with a [`Check`] made under the same hold, before the
/// history entry: a change that fails it is put back and leaves no entry.
pub(crate) fn run_checked(
    state: &AppState,
    writes: &AgentWrites,
    agent: &str,
    row: &Command,
    check: Check<'_>,
    call: impl FnOnce(Option<u64>) -> Result<Value, IpcError>,
) -> Result<Ran, IpcError> {
    if row.access == Access::Read {
        return call(None).map(|value| Ran::Done(value, None));
    }
    if let Some(refused) = closed_refusal(row) {
        return Err(refused);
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
    let (vault_id, mark, snapshot) = {
        let mut guard = hold.vault().map_err(poisoned)?;
        let vault = guard.vault_mut()?;
        (
            vault.doc.id.clone(),
            vault.save_mark(),
            agent::begin_call(vault, &batch),
        )
    };
    let outcome = call(Some(id));
    let mut guard = hold.vault().map_err(poisoned)?;
    let vault = guard.vault_mut()?;
    if vault.doc.id != vault_id {
        return Err(Error::RequiresUnlock.into());
    }
    // A put-back is clean only while the command's change waits for the
    // writer. Saved at once (no open row does: `no_open_write_row_saves_at_once`),
    // the file and its sync stamps already carry it; putting it back would
    // add a second, visible change. It is kept as applied instead, in the
    // history for the owner to undo, and the call fails.
    let saved_at_once = vault.saved_since(mark);
    let mut put_back = outcome.is_err().then_some(None);
    if outcome.is_ok()
        && let Ok(change) = agent::compare(&vault.doc, &snapshot)
    {
        put_back = match check {
            Check::None => None,
            Check::Size(limit) => (change.size() > limit).then_some(Some(Ran::Ask(change))),
            Check::Same(preview) => {
                (!agent::same_change(preview, &change)).then_some(Some(Ran::ChangedSince))
            }
        };
    }
    if saved_at_once && put_back.is_some() {
        let summary = agent::finish_call(vault, &batch, snapshot, false, chrono::Utc::now())?;
        drop(guard);
        drop(hold);
        let kept = if summary.result == kopek_model::ChangeResult::Refused {
            "changed what its row does not declare; put back".to_owned()
        } else {
            "saved at once, so it was kept as an applied change the owner can undo \
             instead of being put back"
                .to_owned()
        };
        return Err(Error::InvalidInput(format!("{} {kept}", row.name)).into());
    }
    if let Some(Some(ran)) = put_back {
        agent::take_back(vault, &batch, snapshot)?;
        return Ok(ran);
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
    outcome.map(|value| Ran::Done(value, Some(summary)))
}

/// Run `call` for `agent` on a copy of the vault and return what it would
/// change (E7). Under the agent hold the open session is swapped for its
/// sandbox (`Session::sandbox`: it never writes the file, stamps nothing for
/// sync and has no save hook), the command runs on it, the change is read off
/// it, and the real session goes back untouched. No history entry.
pub(crate) fn preview_as_agent(
    state: &AppState,
    writes: &AgentWrites,
    agent: &str,
    row: &Command,
    call: impl FnOnce(Option<u64>) -> Result<Value, IpcError>,
) -> Result<Change, IpcError> {
    if row.access == Access::Read {
        return Ok(Change::default());
    }
    if let Some(refused) = closed_refusal(row) {
        return Err(refused);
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
    let (real, snapshot) = {
        let mut guard = hold.vault().map_err(poisoned)?;
        let real = guard.take().ok_or(Error::RequiresUnlock)?;
        let mut copy = real.sandbox();
        let snapshot = agent::begin_call(&mut copy, &batch);
        *guard = Some(copy);
        (real, snapshot)
    };
    let outcome = call(Some(id));
    // The real session goes back whatever happened: a poisoned lock (a
    // command that panicked holding it) must not leave the sandbox open.
    let copy = {
        let mut guard = hold.vault().unwrap_or_else(PoisonError::into_inner);
        guard.replace(real)
    };
    drop(hold);
    outcome?;
    let copy = copy.ok_or(Error::RequiresUnlock)?;
    agent::compare(&copy.doc, &snapshot).map_err(|outside| Error::from(outside).into())
}
