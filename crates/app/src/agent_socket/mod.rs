//! The agent socket (spec `vault-cli`, E2, E3, E9′): a local Unix socket on
//! which a paired agent calls the app's commands while a vault is open.
//!
//! - [`gate`]: lock, close and swap shut the gate before the flush; a
//!   connection is bound to the vault generation it was opened on.
//! - `place`, `peer`: where the socket lives, its modes, the own-user check.
//! - `protocol`: length-prefixed JSON frames and their limits.
//! - `dispatch`: the table check, the call through `Webview::on_message`.
//! - `server`: the listener and its connections.
//! - `auth`: the challenge, a pair request, an agent's Ed25519 proof (T5).
//! - `rights`: the agent's rights per area against a row, what asks the owner.
//! - `seams`: the traits, the batch and the preview (`VaultBatch`, the agent
//!   hold of `crate::vault_mutex`); the owner's question waits in
//!   `crate::agent_access::AgentApprovals`.
//!
//! Unix desktop only for now; the gate and the enrichment switch exist on
//! every platform because the lock path and the commands use them.

mod enrichment;
pub mod gate;

#[cfg(all(unix, desktop))]
mod auth;
#[cfg(all(unix, desktop))]
mod dispatch;
#[cfg(all(unix, desktop))]
mod peer;
#[cfg(all(unix, desktop))]
mod place;
#[cfg(all(unix, desktop))]
mod protocol;
#[cfg(all(unix, desktop))]
mod rights;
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

/// Whether the listener runs: the owner turned access on and either an agent
/// is paired on this device or «Подключить агента» is open.
#[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
pub fn listener_wanted(enabled: bool, paired: bool, pairing_open: bool) -> bool {
    enabled && (paired || pairing_open)
}

#[cfg(test)]
mod wanted_tests {
    use super::listener_wanted;

    #[test]
    fn agent_listener_runs_only_when_switched_on_with_an_agent_or_a_pairing() {
        assert!(!listener_wanted(false, true, true), "off stops it");
        assert!(!listener_wanted(true, false, false), "nothing to serve");
        assert!(listener_wanted(true, true, false));
        assert!(
            listener_wanted(true, false, true),
            "the first pairing needs the socket"
        );
    }
}

#[cfg(all(unix, desktop))]
mod listener {
    use std::sync::{Arc, Mutex};

    use tauri::{AppHandle, Manager};

    use super::auth::VaultAuth;
    use super::dispatch::{CALL_TIMEOUT, Dispatcher};
    use super::place::{
        SocketEnv, instance_alive, prepare_dir, remove_stale, socket_dir, socket_number,
        socket_path,
    };
    use super::rights::VaultRights;
    use super::seams::{VaultBatch, agent_access_enabled, any_agent_paired};
    use super::server::{AgentServer, ServerConfig};
    use crate::commands::AppState;

    /// The running listener of this instance, if any.
    #[derive(Default)]
    struct Running(Mutex<Option<AgentServer>>);

    /// Start the listener when the owner turned agent access on and an agent
    /// is paired; stop it otherwise. Called at startup, after unlock and lock,
    /// and after every owner command that changes the switch, the agents or the pairing window.
    pub fn sync_listener(app: &AppHandle) {
        if app.try_state::<Running>().is_none() {
            app.manage(Running::default());
        }
        let running = app.state::<Running>();
        let mut slot = running
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let device_id = crate::commands::app_settings::device_id(app);
        let wanted = super::listener_wanted(
            agent_access_enabled(app),
            any_agent_paired(app, &device_id),
            crate::commands::agents::pairing_open(app),
        );
        if !wanted {
            if let Some(server) = slot.take() {
                server.stop();
            }
            return;
        }
        if slot.is_some() {
            return;
        }
        match start(app, &device_id) {
            Ok(server) => *slot = Some(server),
            Err(error) => eprintln!("agent socket: not started: {error}"),
        }
    }

    fn start(app: &AppHandle, device_id: &str) -> std::io::Result<AgentServer> {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| std::io::Error::other("no main webview"))?;
        let webview: tauri::Webview = window.as_ref().clone();
        let env = SocketEnv::current(app.path().app_cache_dir().ok());
        let dir = socket_dir(&env).ok_or_else(|| std::io::Error::other("no socket directory"))?;
        prepare_dir(&dir)?;
        let number = socket_number(&env, std::process::id());
        remove_stale(&dir, number, |pid, path| instance_alive(&env, pid, path));
        let dispatcher = Arc::new(Dispatcher {
            webview,
            invoke_key: app.invoke_key().to_owned(),
            gate: Arc::clone(&app.state::<AppState>().agent_gate),
            rights: Arc::new(VaultRights {
                app: app.clone(),
                device_id: device_id.to_owned(),
            }),
            batch: Arc::new(VaultBatch {
                app: app.clone(),
                writes: crate::agent_access::AgentWrites::default(),
            }),
            call_timeout: CALL_TIMEOUT,
            approvals: Arc::clone(&app.state::<AppState>().agent_approvals),
            ask_timeout: crate::agent_access::ASK_TIMEOUT,
        });
        AgentServer::start(
            &socket_path(&dir, number),
            dispatcher,
            Arc::new(VaultAuth {
                app: app.clone(),
                device_id: device_id.to_owned(),
            }),
            ServerConfig::default(),
        )
    }
}
