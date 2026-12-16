//! IPC command layer — thin translation between the `kopek-usecases` services and
//! the frontend. See `docs/ipc.md` for the full contract.

pub mod agents;
pub mod analytics;
pub mod app_settings;
pub mod attachments;
pub mod auth;
pub mod bank_push;
pub mod bank_rules;
pub mod bybit_pass;
pub mod calc;
pub mod cashback;
pub mod categories;
pub mod contacts;
pub mod conversion;
pub mod cryptotrack;
pub mod documents;
pub mod enrichment;
pub mod exchange;
pub mod expected;
pub mod losses;
pub mod mobile;
pub mod notifications;
pub mod pair_qr;
pub mod planning;
pub mod portfolio;
pub mod pricing;
pub mod products;
pub mod rates;
pub mod sandbox;
pub mod security;
pub mod settings;
pub mod shared_events;
pub mod sources;
pub mod stores;
pub mod sync;
pub mod taxes;
pub mod templates;
pub mod themes;
pub mod transactions;
pub mod transactions_bulk;
pub mod transfer;
pub mod updates;
pub mod vault_backups;
pub mod vault_link;
pub mod vault_recents;
pub mod window;
pub mod workflows;

mod call_state;
pub use call_state::State;

use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::AtomicBool;

use kopek_base::error::Error;
use kopek_cryptotrack::tokens::known;
use kopek_net::PricingService;
use kopek_usecases::service::Session;

use crate::ipc::IpcError;
use crate::ipc::opener::Opener;

/// Global application state managed by Tauri.
pub struct AppState {
    /// The open vault; an agent batch holds it for its whole call (`vault_mutex`).
    pub vault: crate::vault_mutex::VaultMutex,
    pub pricing: PricingService,
    pub vault_path: Mutex<PathBuf>,
    /// Notices told while the vault is locked (see `notify_store`).
    pub notify: Mutex<crate::notify_store::NotifyMemory>,
    /// The open vault is the sandbox (see `commands::sandbox`).
    pub sandbox: AtomicBool,
    /// The only way to open a link or a file in the system.
    pub opener: Opener,
    /// The pending fingerprint confirmation (`biometric_confirm`), spent by one send.
    pub confirmations: Mutex<crate::biometric::Confirmations>,
    /// Agent calls pass it; lock, close and swap shut it first (spec vault-cli E9′).
    pub agent_gate: std::sync::Arc<crate::agent_socket::AgentGate>,
    /// Agents' changes waiting for the owner (E7); dropped when the gate shuts.
    pub agent_approvals: std::sync::Arc<crate::agent_access::AgentApprovals>,
}

impl AppState {
    pub fn new() -> Self {
        let agent_gate = std::sync::Arc::<crate::agent_socket::AgentGate>::default();
        let agent_approvals = std::sync::Arc::<crate::agent_access::AgentApprovals>::default();
        let dropped = std::sync::Arc::clone(&agent_approvals);
        agent_gate.on_shut(move || dropped.drop_all());
        Self {
            vault: crate::vault_mutex::VaultMutex::new(None),
            pricing: PricingService::default().with_known_tokens(known::is_known),
            vault_path: Mutex::new(PathBuf::new()),
            notify: Mutex::new(crate::notify_store::NotifyMemory::default()),
            sandbox: AtomicBool::new(false),
            opener: Opener::system(),
            confirmations: Mutex::new(crate::biometric::Confirmations::default()),
            agent_gate,
            agent_approvals,
        }
    }
}

impl AppState {
    /// Drop the open vault; a pending fingerprint confirmation goes with it.
    pub fn drop_session(&self) {
        if let Ok(mut guard) = self.vault.lock() {
            *guard = None;
        }
        self.clear_confirmations();
    }

    pub fn clear_confirmations(&self) {
        if let Ok(mut confirmations) = self.confirmations.lock() {
            confirmations.clear();
        }
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

/// Grab a locked vault; returns an error if the app is locked.
pub fn lock_vault<'a>(
    state: &'a AppState,
) -> Result<std::sync::MutexGuard<'a, Option<Session>>, Error> {
    state
        .vault
        .lock()
        .map_err(|_| Error::Crypto("lock poisoned".into()))
}

pub fn require_vault(
    state: &AppState,
) -> Result<std::sync::MutexGuard<'_, Option<Session>>, Error> {
    let guard = lock_vault(state)?;
    if guard.is_none() {
        return Err(Error::RequiresUnlock);
    }
    Ok(guard)
}

/// The open session inside the vault slot, or `RequiresUnlock` when it is empty.
pub(crate) trait VaultSlot {
    fn vault(&self) -> Result<&Session, Error>;
    fn vault_mut(&mut self) -> Result<&mut Session, Error>;
}

impl VaultSlot for Option<Session> {
    fn vault(&self) -> Result<&Session, Error> {
        self.as_ref().ok_or(Error::RequiresUnlock)
    }

    fn vault_mut(&mut self) -> Result<&mut Session, Error> {
        self.as_mut().ok_or(Error::RequiresUnlock)
    }
}

/// Run `read` against the open vault. `E` is `IpcError`, or `String` for a
/// command not yet converted (the shim goes with T24).
pub(crate) fn with_vault<T, E: From<IpcError>>(
    state: &AppState,
    read: impl FnOnce(&Session) -> kopek_base::Result<T>,
) -> Result<T, E> {
    let guard = require_vault(state).map_err(IpcError::from)?;
    Ok(read(guard.vault().map_err(IpcError::from)?).map_err(IpcError::from)?)
}

/// Run `write` against the open vault; `E` as in `with_vault`.
pub(crate) fn with_vault_mut<T, E: From<IpcError>>(
    state: &AppState,
    write: impl FnOnce(&mut Session) -> kopek_base::Result<T>,
) -> Result<T, E> {
    let mut guard = require_vault(state).map_err(IpcError::from)?;
    Ok(write(guard.vault_mut().map_err(IpcError::from)?).map_err(IpcError::from)?)
}

#[cfg(test)]
mod confirmation_lock_tests {
    use kopek_usecases::ipc_contract::security::BiometricPurpose;

    use super::*;

    #[test]
    fn a_fingerprint_confirmation_does_not_survive_the_lock() {
        let state = AppState::new();
        let purpose = BiometricPurpose::VaultTransfer;
        let token = state
            .confirmations
            .lock()
            .unwrap()
            .issue(purpose, "vault-a", 100)
            .token;
        state.drop_session();
        let spent = state
            .confirmations
            .lock()
            .unwrap()
            .consume(&token, purpose, "vault-a", 101);
        assert!(spent.is_err());
    }
}
