//! `State<'_, AppState>` for the commands: Tauri's state, plus the agent
//! claim. When the invoke carries [`AGENT_BATCH_HEADER`] with the id of the
//! agent batch running now, the command claims that batch's hold on the vault
//! for its whole run (see `crate::vault_mutex`). Any other invoke is plain.

use tauri::Runtime;
use tauri::ipc::{CommandArg, CommandItem, InvokeError};

use super::AppState;
use crate::vault_mutex::{AGENT_BATCH_HEADER, AgentClaim};

/// What a command gets for `state: State<'_, AppState>`.
pub struct State<'r, T: Send + Sync + 'static> {
    inner: tauri::State<'r, T>,
    _claim: Option<AgentClaim<'r>>,
}

impl<'r, T: Send + Sync + 'static> State<'r, T> {
    /// The state as code outside a command finds it (no agent batch).
    pub fn plain(inner: tauri::State<'r, T>) -> Self {
        Self {
            inner,
            _claim: None,
        }
    }
}

impl<T: Send + Sync + 'static> std::ops::Deref for State<'_, T> {
    type Target = T;

    fn deref(&self) -> &T {
        self.inner.inner()
    }
}

/// The batch id an invoke carries, if any.
fn batch_id<R: Runtime>(command: &CommandItem<'_, R>) -> Option<u64> {
    command
        .message
        .headers()
        .get(AGENT_BATCH_HEADER)?
        .to_str()
        .ok()?
        .parse()
        .ok()
}

impl<'r, 'de: 'r, R: Runtime> CommandArg<'de, R> for State<'r, AppState> {
    fn from_command(command: CommandItem<'de, R>) -> Result<Self, InvokeError> {
        let batch = batch_id(&command);
        let inner = <tauri::State<'r, AppState> as CommandArg<'de, R>>::from_command(command)?;
        let claim = batch.and_then(|id| inner.inner().vault.claim(id));
        Ok(Self {
            inner,
            _claim: claim,
        })
    }
}
