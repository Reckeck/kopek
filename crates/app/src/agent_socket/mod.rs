//! The agent socket (spec `vault-cli`, E2, E3, E9′): a local Unix socket on
//! which a paired agent calls the app's commands while a vault is open.
//!
//! - [`gate`]: lock, close and swap shut the gate before the flush; a
//!   connection is bound to the vault generation it was opened on.
//! - `place`, `peer`: where the socket lives, its modes, the own-user check.
//! - `protocol`: length-prefixed JSON frames and their limits.
//! - `dispatch`: the table check, the call through `Webview::on_message`.
//! - `server`: the listener and its connections.
//! - `seams`: pairing and rights (stubbed closed until T5) and the batch
//!   (`VaultBatch`, the agent hold of `crate::vault_mutex`).
//!
//! Unix desktop only for now; the gate and the enrichment switch exist on
//! every platform because the lock path and the commands use them.

mod enrichment;
pub mod gate;

#[cfg(all(unix, desktop))]
mod dispatch;
#[cfg(all(unix, desktop))]
mod peer;
#[cfg(all(unix, desktop))]
mod place;
#[cfg(all(unix, desktop))]
mod protocol;
#[cfg(all(unix, desktop))]
mod seams;
#[cfg(all(unix, desktop))]
mod server;
#[cfg(all(test, unix, desktop))]
mod tests;

pub use enrichment::may_enrich;
pub use gate::{AgentGate, VaultIdentity};

#[cfg(all(unix, desktop))]
pub use listener::sync_listener;

/// Without the Unix socket there is nothing to start.
#[cfg(not(all(unix, desktop)))]
pub fn sync_listener(_app: &tauri::AppHandle) {}

#[cfg(all(unix, desktop))]
mod listener {
    use std::sync::{Arc, Mutex};

    use tauri::{AppHandle, Manager};

    use super::dispatch::{CALL_TIMEOUT, Dispatcher};
    use super::place::{SocketEnv, pid_alive, prepare_dir, remove_stale, socket_dir, socket_path};
    use super::seams::{NoRights, RefuseAll, VaultBatch, agent_access_enabled, any_agent_paired};
    use super::server::{AgentServer, ServerConfig};
    use crate::commands::AppState;

    /// The running listener of this instance, if any.
    #[derive(Default)]
    struct Running(Mutex<Option<AgentServer>>);

    /// Start the listener when the owner turned agent access on and an agent
    /// is paired; stop it otherwise. Called at startup and after either changes.
    pub fn sync_listener(app: &AppHandle) {
        if app.try_state::<Running>().is_none() {
            app.manage(Running::default());
        }
        let running = app.state::<Running>();
        let mut slot = running
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let wanted = agent_access_enabled() && any_agent_paired();
        if !wanted {
            if let Some(server) = slot.take() {
                server.stop();
            }
            return;
        }
        if slot.is_some() {
            return;
        }
        match start(app) {
            Ok(server) => *slot = Some(server),
            Err(error) => eprintln!("agent socket: not started: {error}"),
        }
    }

    fn start(app: &AppHandle) -> std::io::Result<AgentServer> {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| std::io::Error::other("no main webview"))?;
        let webview: tauri::Webview = window.as_ref().clone();
        let env = SocketEnv::current(app.path().app_cache_dir().ok());
        let dir = socket_dir(&env).ok_or_else(|| std::io::Error::other("no socket directory"))?;
        prepare_dir(&dir)?;
        let pid = std::process::id();
        remove_stale(&dir, pid, pid_alive);
        let dispatcher = Arc::new(Dispatcher {
            webview,
            invoke_key: app.invoke_key().to_owned(),
            gate: Arc::clone(&app.state::<AppState>().agent_gate),
            rights: Arc::new(NoRights),
            batch: Arc::new(VaultBatch {
                app: app.clone(),
                writes: crate::agent_access::AgentWrites::default(),
            }),
            call_timeout: CALL_TIMEOUT,
        });
        AgentServer::start(
            &socket_path(&dir, pid),
            dispatcher,
            Arc::new(RefuseAll),
            ServerConfig::default(),
        )
    }
}
