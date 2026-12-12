//! One agent call: the table, the rights, the gate, then the command through
//! the window's own entry (`Webview::on_message`, spec E2) and back.
//!
//! The table check is the only authorization (Tauri's ACL lets every local
//! custom command pass), so it runs first and refuses unknown names,
//! `plugin:*`, closed rows and rows the agent has no right to, before
//! anything runs. The server sets the invoke key and the local URL itself.
//! A write goes through [`AgentBatch`]; after it the window is told
//! (`agent-changed`). The gate ticket (and the enrichment pause) live until
//! the command has answered, also when the agent stopped waiting.

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc;
use std::time::Duration;

use kopek_usecases::ipc_contract::events::AgentChangedPayload;
use serde_json::Value;
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponse};
use tauri::webview::InvokeRequest;
use tauri::{Manager, Runtime, Webview};

use crate::agent_access::{Access, Area, Command};
use crate::ipc::events::{AgentChanged, AppEvent};

use super::enrichment::EnrichmentPause;
use super::gate::{AgentGate, Binding, CallTicket};
use super::protocol::CallError;
use super::seams::{AgentBatch, AgentId, AgentRights, ChangePreview, Decision, ask_owner};

/// The URL the window's own calls carry on Linux and macOS.
const LOCAL_URL: &str = "tauri://localhost";

/// How long a call may take before the agent gets `AGENT_TIMEOUT`.
pub const CALL_TIMEOUT: Duration = Duration::from_secs(60);

/// Everything a call needs, shared by the connections of one server.
pub struct Dispatcher<R: Runtime> {
    pub webview: Webview<R>,
    pub invoke_key: String,
    pub gate: Arc<AgentGate>,
    pub rights: Arc<dyn AgentRights>,
    pub batch: Arc<dyn AgentBatch>,
    pub call_timeout: Duration,
}

/// The call of one connection that may still run (after a time-out the
/// command goes on): a connection has at most one call in flight.
#[derive(Default)]
pub struct CallSlot(std::sync::Weak<InFlight>);

impl CallSlot {
    /// A slot whose call still runs while the returned value lives (tests).
    #[cfg(test)]
    pub fn running(ticket: CallTicket) -> (Self, Arc<dyn std::any::Any>) {
        let in_flight = Arc::new(InFlight {
            _ticket: ticket,
            _pause: None,
        });
        (Self(Arc::downgrade(&in_flight)), in_flight)
    }
}

/// What a call holds until its command answers.
struct InFlight {
    _ticket: CallTicket,
    _pause: Option<EnrichmentPause>,
}

/// The row of `name` an agent may call, or why not.
pub fn allowed(
    rights: &dyn AgentRights,
    agent: &AgentId,
    name: &str,
) -> Result<&'static Command, CallError> {
    if name.starts_with("plugin:") {
        return Err(CallError::new(
            "AGENT_CLOSED",
            "plugin commands are not open to agents",
        ));
    }
    let command = crate::agent_access::find(name)
        .ok_or_else(|| CallError::new("UNKNOWN_COMMAND", format!("no command `{name}`")))?;
    if let Some(reason) = command.closed {
        return Err(CallError::new(
            "AGENT_CLOSED",
            format!("`{name}` is never open to agents: {reason}"),
        ));
    }
    if !rights.allows(agent, command) {
        return Err(CallError::new(
            "AGENT_FORBIDDEN",
            format!("the agent has no right for `{name}`"),
        ));
    }
    Ok(command)
}

/// `Operations` → `operations`, `DevicesSync` → `devices_sync`.
pub fn area_name(area: Area) -> String {
    let mut name = String::new();
    for (index, symbol) in format!("{area:?}").chars().enumerate() {
        if symbol.is_ascii_uppercase() && index > 0 {
            name.push('_');
        }
        name.push(symbol.to_ascii_lowercase());
    }
    name
}

/// Tauri's answer as the agent sees it: `"CODE: message"` errors keep their
/// code; Tauri's own plain text becomes `BAD_ARGS` or `UNKNOWN`.
pub fn map_error(error: Value) -> CallError {
    let Value::String(text) = error else {
        return CallError::new("UNKNOWN", error.to_string());
    };
    if let Some((code, message)) = text.split_once(": ")
        && !code.is_empty()
        && code
            .chars()
            .all(|symbol| symbol.is_ascii_uppercase() || symbol.is_ascii_digit() || symbol == '_')
    {
        return CallError::new(code, message);
    }
    if text.starts_with("invalid args") || text.contains("missing required key") {
        return CallError::new("BAD_ARGS", text);
    }
    CallError::new("UNKNOWN", text)
}

/// The invoke headers of a call in agent batch `batch`.
pub fn batch_headers(batch: Option<u64>) -> tauri::http::HeaderMap {
    let mut headers = tauri::http::HeaderMap::new();
    if let Some(id) = batch {
        headers.insert(
            crate::vault_mutex::AGENT_BATCH_HEADER,
            tauri::http::HeaderValue::from(id),
        );
    }
    headers
}

static NEXT_CALLBACK: AtomicU32 = AtomicU32::new(1);

impl<R: Runtime> Dispatcher<R> {
    /// Run one call of `agent` on the vault of `binding`.
    pub fn dispatch(
        &self,
        agent: &AgentId,
        binding: &Binding,
        slot: &mut CallSlot,
        name: &str,
        args: Value,
    ) -> Result<Value, CallError> {
        if slot.0.strong_count() > 0 {
            return Err(CallError::new(
                "AGENT_BUSY",
                "the previous call of this connection is still running",
            ));
        }
        let command = allowed(self.rights.as_ref(), agent, name)?;
        if command.access == Access::Write
            && let Some(reason) = self.rights.asks(agent, command)
        {
            let preview = ChangePreview {
                agent: agent.clone(),
                command: command.name,
                reason,
                size: None,
            };
            if ask_owner(&preview) == Decision::Refuse {
                return Err(CallError::new(
                    "AGENT_REFUSED",
                    format!("the owner did not allow `{name}`"),
                ));
            }
        }
        let ticket = self
            .gate
            .enter(binding)
            .map_err(|refusal| CallError::new(refusal.code(), refusal.message()))?;
        let in_flight = Arc::new(InFlight {
            _ticket: ticket,
            _pause: command.flags.enriches.then(EnrichmentPause::start),
        });
        slot.0 = Arc::downgrade(&in_flight);
        match command.access {
            Access::Read => self.invoke(command.name, args, None, in_flight),
            Access::Write => {
                let mut args = Some(args);
                let (result, report) = self.batch.run(agent, command, &mut |batch| {
                    let args = args.take().ok_or_else(|| {
                        CallError::new("UNKNOWN", "a batch ran the command twice")
                    })?;
                    self.invoke(command.name, args, batch, Arc::clone(&in_flight))
                });
                if result.is_ok() {
                    let payload = AgentChangedPayload {
                        command: command.name.into(),
                        area: area_name(command.area),
                        changed: report.total(),
                        added: report.added,
                        updated: report.updated,
                        removed: report.removed,
                    };
                    let _ = AgentChanged::emit(self.webview.app_handle(), &payload);
                }
                result
            }
        }
    }

    /// The command through the window's entry; the answer over a channel.
    /// `batch`: the agent batch the command claims (its invoke header).
    fn invoke(
        &self,
        name: &str,
        args: Value,
        batch: Option<u64>,
        in_flight: Arc<InFlight>,
    ) -> Result<Value, CallError> {
        let (sender, receiver) = mpsc::sync_channel(1);
        let callback = NEXT_CALLBACK.fetch_add(2, Ordering::Relaxed);
        let url = LOCAL_URL
            .parse()
            .map_err(|_| CallError::new("UNKNOWN", "local url"))?;
        self.webview.clone().on_message(
            InvokeRequest {
                cmd: name.into(),
                callback: CallbackFn(callback),
                error: CallbackFn(callback.wrapping_add(1)),
                url,
                body: InvokeBody::Json(args),
                headers: batch_headers(batch),
                invoke_key: self.invoke_key.clone(),
            },
            Box::new(move |_webview, _command, response, _callback, _error| {
                let _ = sender.send(response);
                drop(in_flight);
            }),
        );
        match receiver.recv_timeout(self.call_timeout) {
            Ok(InvokeResponse::Ok(body)) => body
                .deserialize::<Value>()
                .map_err(|error| CallError::new("UNKNOWN", format!("answer: {error}"))),
            Ok(InvokeResponse::Err(error)) => Err(map_error(error.0)),
            Err(mpsc::RecvTimeoutError::Timeout) => Err(CallError::new(
                "AGENT_TIMEOUT",
                "the command did not answer in time",
            )),
            Err(mpsc::RecvTimeoutError::Disconnected) => Err(CallError::new(
                "UNKNOWN",
                "the command was dropped without an answer",
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::agent_socket::seams::NoRights;

    struct AllRights;
    impl AgentRights for AllRights {
        fn allows(&self, _agent: &AgentId, _command: &Command) -> bool {
            true
        }
    }

    fn agent() -> AgentId {
        AgentId("test".into())
    }

    #[test]
    fn unknown_plugin_and_closed_commands_are_refused_before_anything_runs() {
        let code = |name: &str| allowed(&AllRights, &agent(), name).unwrap_err().code;
        assert_eq!(code("export_vault_now_please"), "UNKNOWN_COMMAND");
        assert_eq!(code("plugin:dialog|open"), "AGENT_CLOSED");
        assert_eq!(code("change_password"), "AGENT_CLOSED");
        assert_eq!(code("autolock_activity"), "AGENT_CLOSED", "C6");
        assert_eq!(code("lock_vault_cmd"), "AGENT_CLOSED");
        assert!(allowed(&AllRights, &agent(), "list_contacts").is_ok());
    }

    #[test]
    fn a_row_the_agent_has_no_right_for_is_refused() {
        let refused = allowed(&NoRights, &agent(), "list_contacts").unwrap_err();
        assert_eq!(refused.code, "AGENT_FORBIDDEN");
    }

    #[test]
    fn errors_keep_their_code_and_tauri_text_is_mapped() {
        assert_eq!(
            map_error(json!("NOT_FOUND: no contact nope")),
            CallError::new("NOT_FOUND", "no contact nope")
        );
        assert_eq!(
            map_error(json!(
                "invalid args `input` for command `create_contact`: missing field `name`"
            ))
            .code,
            "BAD_ARGS"
        );
        assert_eq!(
            map_error(json!("command create_contact missing required key input")).code,
            "BAD_ARGS"
        );
        assert_eq!(map_error(json!("Command x not found")).code, "UNKNOWN");
        assert_eq!(map_error(json!("Lower: case")).code, "UNKNOWN");
        assert_eq!(map_error(json!({ "a": 1 })).code, "UNKNOWN");
    }

    #[test]
    fn area_names_are_snake_case() {
        assert_eq!(area_name(Area::Operations), "operations");
        assert_eq!(area_name(Area::DevicesSync), "devices_sync");
        assert_eq!(area_name(Area::VaultLifecycle), "vault_lifecycle");
    }
}
