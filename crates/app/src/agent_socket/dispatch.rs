//! One agent call: the table, the rights, the gate, then the command through
//! the window's own entry (`Webview::on_message`, spec E2) and back.
//!
//! The table check is the only authorization (Tauri's ACL lets every local
//! custom command pass), so it runs first and refuses unknown names,
//! `plugin:*`, closed rows and rows the agent has no right to, before
//! anything runs. The server sets the invoke key and the local URL itself.
//! A write goes through [`AgentBatch`]; after it the window is told
//! (`agent-changed`). A read and a call refused by the table or the rights
//! go to the journal (E11) with their result code, never their arguments. The gate ticket (and the enrichment pause) live until
//! the command has answered, also when the agent stopped waiting.

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc;
use std::time::Duration;

use kopek_usecases::ipc_contract::events::{
    AgentApprovalClosedPayload, AgentApprovalOutcome, AgentChangedPayload,
};
use serde_json::Value;
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponse};
use tauri::webview::InvokeRequest;
use tauri::{Manager, Runtime, Webview};

use crate::agent_access::{Access, Area, Command};
use crate::ipc::events::{AgentApprovalClosed, AgentApprovalRequested, AgentChanged, AppEvent};

use super::enrichment::EnrichmentPause;
use super::gate::{AgentGate, Binding, CallTicket};
use super::protocol::CallError;
use super::seams::{
    AgentBatch, AgentId, AgentRights, AskReason, BatchCheck, BatchReport, BatchRun, CallJournal,
};
use crate::agent_access::{AgentApprovals, Answer};
use kopek_usecases::ipc_contract::{AgentApprovalRecord, AgentApprovalRequest};
use kopek_usecases::usecases::agent::{Change, describe};

/// The URL the window's own calls carry on Linux and macOS.
const LOCAL_URL: &str = "tauri://localhost";

pub use super::gate::CALL_TIMEOUT;

/// Everything a call needs, shared by the connections of one server.
pub struct Dispatcher<R: Runtime> {
    pub webview: Webview<R>,
    pub invoke_key: String,
    pub gate: Arc<AgentGate>,
    pub rights: Arc<dyn AgentRights>,
    pub batch: Arc<dyn AgentBatch>,
    pub call_timeout: Duration,
    /// The owner's «Разрешить» (E7): the app's waiting requests.
    pub approvals: Arc<AgentApprovals>,
    /// How long a change waits for the owner (two minutes in the app).
    pub ask_timeout: Duration,
}

/// The call of one connection that may still run (after a time-out the
/// command goes on): a connection has at most one call in flight. With the
/// connection's stream, a change waiting for the owner ends when the agent
/// hangs up.
#[derive(Default)]
pub struct CallSlot {
    call: std::sync::Weak<InFlight>,
    peer: Option<std::os::unix::net::UnixStream>,
}

impl CallSlot {
    /// The slot of the connection on `peer` (a clone of its stream).
    pub fn watching(peer: Option<std::os::unix::net::UnixStream>) -> Self {
        Self {
            call: std::sync::Weak::new(),
            peer,
        }
    }

    /// Whether the connection is known to be closed.
    fn hung_up(&self) -> bool {
        self.peer.as_ref().is_some_and(super::peer::hung_up)
    }

    /// A slot whose call still runs while the returned value lives (tests).
    #[cfg(test)]
    pub fn running(ticket: CallTicket) -> (Self, Arc<dyn std::any::Any>) {
        let in_flight = Arc::new(InFlight {
            _ticket: ticket,
            _pause: None,
        });
        let slot = Self {
            call: Arc::downgrade(&in_flight),
            peer: None,
        };
        (slot, in_flight)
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

/// Whether the agent may have the answer `args` widen `command` to (`widened_by`): an
/// argument that adds another area's data needs the rights of the command that answers it.
pub fn allowed_with(
    rights: &dyn AgentRights,
    agent: &AgentId,
    command: &Command,
    args: &Value,
) -> Result<(), CallError> {
    for (argument, same_as) in command.widened_by {
        let set = !matches!(
            args.get(*argument),
            None | Some(Value::Null | Value::Bool(false))
        );
        if set && allowed(rights, agent, same_as).is_err() {
            return Err(CallError::new(
                "AGENT_FORBIDDEN",
                format!(
                    "`{}` with `{argument}` also answers what `{same_as}` does, and the agent has no right for it",
                    command.name
                ),
            ));
        }
    }
    Ok(())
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

fn changed_since(name: &str) -> CallError {
    CallError::new(
        "AGENT_CHANGED_SINCE",
        format!("`{name}` would now change something else than the owner allowed; put back"),
    )
}

/// The question about `preview`: names and kinds of the records, no values.
/// How an allowed request ends, by its run: `allowed` only when the change
/// ran; any other error (time-out, locked, bad input) is `failed`.
fn rerun_outcome(rerun: &Result<Value, CallError>) -> AgentApprovalOutcome {
    match rerun {
        Ok(_) => AgentApprovalOutcome::Allowed,
        Err(error) if error.code == "AGENT_CHANGED_SINCE" => AgentApprovalOutcome::ChangedSince,
        Err(error) if error.code == "AGENT_FORBIDDEN" => AgentApprovalOutcome::Refused,
        Err(_) => AgentApprovalOutcome::Failed,
    }
}

pub fn approval_request(
    agent: &AgentId,
    agent_name: &str,
    command: &Command,
    reason: AskReason,
    preview: &Change,
    timeout: Duration,
) -> AgentApprovalRequest {
    let records: Vec<AgentApprovalRecord> = describe(preview, crate::agent_access::LISTED_RECORDS)
        .into_iter()
        .map(|record| AgentApprovalRecord {
            collection: record.collection,
            id: record.id,
            title: record.title,
            kind: record.kind.name().into(),
        })
        .collect();
    let more = preview.records.len().saturating_sub(records.len());
    AgentApprovalRequest {
        id: uuid::Uuid::new_v4().to_string(),
        agent_id: agent.0.clone(),
        agent_name: agent_name.into(),
        command: command.name.into(),
        area: area_name(command.area),
        reason: reason.name().into(),
        added: preview.counts.added,
        changed: preview.counts.changed,
        removed: preview.counts.removed,
        records,
        more: u32::try_from(more).unwrap_or(u32::MAX),
        expires_in_secs: u32::try_from(timeout.as_secs()).unwrap_or(u32::MAX),
    }
}

/// Codes of a call refused by the table, the rights or the owner (no
/// answer counts as a refusal; a change unlike the one allowed is put
/// back): journaled as refused, so the owner sees every attempt.
const REFUSED_CODES: &[&str] = &[
    "AGENT_FORBIDDEN",
    "AGENT_CLOSED",
    "AGENT_REFUSED",
    "AGENT_CHANGED_SINCE",
];
/// Codes of a call that never reached this vault, or did not run: not
/// journaled (the vault is locked or another one, or the connection's
/// previous call still runs).
const UNJOURNALED_CODES: &[&str] = &["REQUIRES_UNLOCK", "AGENT_VAULT_CHANGED", "AGENT_BUSY"];

/// The journal line of a finished call of `name`, if it gets one: a read
/// that ran, or any call of a known row refused by the table or the
/// rights. A write that ran is journaled by its batch; an unknown name or
/// a `plugin:*` has no row and is not journaled (nothing of the agent's
/// own text is stored).
pub fn journal_line<'call>(
    name: &str,
    result: &'call Result<Value, CallError>,
) -> Option<CallJournal<'call>> {
    let row = crate::agent_access::find(name)?;
    let code = match result {
        Ok(_) => "ok",
        Err(error) => error.code.as_str(),
    };
    let kind = if REFUSED_CODES.contains(&code) {
        kopek_model::CallKind::Refused
    } else if UNJOURNALED_CODES.contains(&code) || row.access != Access::Read {
        return None;
    } else {
        kopek_model::CallKind::Read
    };
    Some(CallJournal { kind, row, code })
}

static NEXT_CALLBACK: AtomicU32 = AtomicU32::new(1);

impl<R: Runtime> Dispatcher<R> {
    /// Run one call of `agent` on the vault of `binding`, then journal it
    /// when it was a read or was refused (see [`journal_line`]).
    pub fn dispatch(
        &self,
        agent: &AgentId,
        binding: &Binding,
        slot: &mut CallSlot,
        name: &str,
        args: Value,
    ) -> Result<Value, CallError> {
        let result = self.run(agent, binding, slot, name, args);
        if let Some(line) = journal_line(name, &result) {
            self.batch.journal(agent, &binding.vault.id, &line);
        }
        result
    }

    fn run(
        &self,
        agent: &AgentId,
        binding: &Binding,
        slot: &mut CallSlot,
        name: &str,
        args: Value,
    ) -> Result<Value, CallError> {
        if slot.call.strong_count() > 0 {
            return Err(CallError::new(
                "AGENT_BUSY",
                "the previous call of this connection is still running",
            ));
        }
        let command = allowed(self.rights.as_ref(), agent, name)?;
        allowed_with(self.rights.as_ref(), agent, command, &args)?;
        match command.access {
            Access::Read => {
                let in_flight = self.enter(binding, slot, command)?;
                self.invoke(command.name, args, None, in_flight)
            }
            Access::Write => self.write(agent, binding, slot, command, &args),
        }
    }

    /// The gate ticket (and the enrichment pause) of one run of `command`.
    fn enter(
        &self,
        binding: &Binding,
        slot: &mut CallSlot,
        command: &Command,
    ) -> Result<Arc<InFlight>, CallError> {
        let ticket = self
            .gate
            .enter(binding)
            .map_err(|refusal| CallError::new(refusal.code(), refusal.message()))?;
        let in_flight = Arc::new(InFlight {
            _ticket: ticket,
            _pause: command.flags.enriches.then(EnrichmentPause::start),
        });
        slot.call = Arc::downgrade(&in_flight);
        Ok(in_flight)
    }

    /// A write (E6, E7): a row or an agent that asks runs first as a preview
    /// on a copy; any other runs at once, and is put back to ask when it
    /// changed more than `ASK_ABOVE_RECORDS` records. The question waits with
    /// no gate ticket and no vault hold; on «Разрешить» the command runs
    /// again and is kept only when it changes what the owner saw.
    fn write(
        &self,
        agent: &AgentId,
        binding: &Binding,
        slot: &mut CallSlot,
        command: &'static Command,
        args: &Value,
    ) -> Result<Value, CallError> {
        let (preview, reason) = match self.rights.asks(agent, command) {
            Some(reason) => {
                let in_flight = self.enter(binding, slot, command)?;
                let preview = self.batch.preview(agent, command, &mut |batch| {
                    self.invoke(command.name, args.clone(), batch, Arc::clone(&in_flight))
                })?;
                (preview, reason)
            }
            None => match self.run_write(agent, binding, slot, command, args, &BatchCheck::Size)? {
                Ok(value) => return Ok(value),
                Err(preview) => (preview, AskReason::Size),
            },
        };
        let asked = if preview.is_empty() {
            None
        } else {
            Some(self.ask_owner(agent, slot, command, reason, &preview)?)
        };
        let rerun = allowed(self.rights.as_ref(), agent, command.name).and_then(|_| {
            match self.run_write(
                agent,
                binding,
                slot,
                command,
                args,
                &BatchCheck::Same(preview),
            )? {
                Ok(value) => Ok(value),
                Err(_) => Err(changed_since(command.name)),
            }
        });
        if let Some(request) = asked {
            self.tell_closed(request, rerun_outcome(&rerun));
        }
        rerun
    }

    /// `agent-approval-closed`: the owner's dialog for `request` closes.
    fn tell_closed(&self, request: String, outcome: AgentApprovalOutcome) {
        let payload = AgentApprovalClosedPayload {
            id: request,
            outcome,
        };
        let _ = AgentApprovalClosed::emit(self.webview.app_handle(), &payload);
    }

    /// One run of a write through the batch. `Err` inside: the batch put the
    /// change back (too big to keep unasked, or unlike the preview).
    fn run_write(
        &self,
        agent: &AgentId,
        binding: &Binding,
        slot: &mut CallSlot,
        command: &Command,
        args: &Value,
        check: &BatchCheck,
    ) -> Result<Result<Value, Change>, CallError> {
        let in_flight = self.enter(binding, slot, command)?;
        let ran = self.batch.run(agent, command, check, &mut |batch| {
            self.invoke(command.name, args.clone(), batch, Arc::clone(&in_flight))
        });
        match ran {
            BatchRun::Done(result, report) => {
                if result.is_ok() {
                    self.tell_changed(command, &report);
                }
                result.map(Ok)
            }
            BatchRun::Ask(change) => Ok(Err(change)),
            BatchRun::ChangedSince => Err(changed_since(command.name)),
        }
    }

    fn tell_changed(&self, command: &Command, report: &BatchReport) {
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

    /// Put the change up for the owner and wait for the answer: the
    /// request's id when allowed. Any other end is told to the window here
    /// (`agent-approval-closed`); an allowed one after its run.
    fn ask_owner(
        &self,
        agent: &AgentId,
        slot: &CallSlot,
        command: &Command,
        reason: AskReason,
        preview: &Change,
    ) -> Result<String, CallError> {
        let request = approval_request(
            agent,
            &self.rights.name(agent),
            command,
            reason,
            preview,
            self.ask_timeout,
        );
        let id = request.id.clone();
        self.approvals.open(request.clone()).map_err(|_| {
            CallError::new(
                "AGENT_BUSY",
                "this agent already has a change waiting for the owner",
            )
        })?;
        let _ = AgentApprovalRequested::emit(self.webview.app_handle(), &request);
        let refused = |why: &str| {
            CallError::new(
                "AGENT_REFUSED",
                format!("the owner did not allow `{}`: {why}", command.name),
            )
        };
        let answer = self
            .approvals
            .wait_connected(&agent.0, &id, self.ask_timeout, &|| slot.hung_up());
        let (outcome, why) = match answer {
            Answer::Allow => return Ok(id),
            Answer::Refuse => (AgentApprovalOutcome::Refused, "refused"),
            Answer::TimedOut => (AgentApprovalOutcome::Timeout, "no answer in time"),
            Answer::Dropped => (
                AgentApprovalOutcome::Locked,
                "the vault was locked or closed",
            ),
            Answer::Disconnected => (AgentApprovalOutcome::Disconnected, "the agent disconnected"),
        };
        self.tell_closed(id, outcome);
        Err(refused(why))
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
                // Over before it is answered: the agent may ask the next thing at once.
                drop(in_flight);
                let _ = sender.send(response);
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
    fn reads_and_refusals_get_a_journal_line_and_writes_and_unknowns_do_not() {
        let kind = |name: &str, result: Result<Value, CallError>| {
            journal_line(name, &result).map(|line| (line.kind, line.code.to_owned()))
        };
        let refused = |code: &str| Err(CallError::new(code, "no"));
        use kopek_model::CallKind::{Read, Refused};
        assert_eq!(
            kind("list_contacts", Ok(json!([]))),
            Some((Read, "ok".into()))
        );
        assert_eq!(
            kind("list_contacts", refused("NOT_FOUND")),
            Some((Read, "NOT_FOUND".into()))
        );
        assert_eq!(
            kind("create_contact", refused("AGENT_FORBIDDEN")),
            Some((Refused, "AGENT_FORBIDDEN".into()))
        );
        assert_eq!(
            kind("change_password", refused("AGENT_CLOSED")),
            Some((Refused, "AGENT_CLOSED".into()))
        );
        assert_eq!(
            kind("create_contact", Ok(json!({}))),
            None,
            "its batch journals it"
        );
        assert_eq!(
            kind("delete_contact", refused("AGENT_REFUSED")),
            Some((Refused, "AGENT_REFUSED".into())),
            "the owner said no or did not answer"
        );
        assert_eq!(
            kind("delete_contact", refused("AGENT_CHANGED_SINCE")),
            Some((Refused, "AGENT_CHANGED_SINCE".into()))
        );
        assert_eq!(kind("list_contacts", refused("REQUIRES_UNLOCK")), None);
        assert_eq!(kind("list_contacts", refused("AGENT_VAULT_CHANGED")), None);
        assert_eq!(kind("list_contacts", refused("AGENT_BUSY")), None);
        assert_eq!(kind("plugin:dialog|open", refused("AGENT_CLOSED")), None);
        assert_eq!(kind("no_such_command", refused("UNKNOWN_COMMAND")), None);
    }

    #[test]
    fn a_rerun_that_fails_after_allow_ends_failed_not_allowed() {
        assert_eq!(
            rerun_outcome(&Ok(Value::Null)),
            AgentApprovalOutcome::Allowed
        );
        for code in [
            "INVALID_INPUT",
            "AGENT_TIMEOUT",
            "REQUIRES_UNLOCK",
            "UNKNOWN",
        ] {
            assert_eq!(
                rerun_outcome(&Err(CallError::new(code, "invented"))),
                AgentApprovalOutcome::Failed,
                "{code}"
            );
        }
        assert_eq!(
            rerun_outcome(&Err(changed_since("delete_contact"))),
            AgentApprovalOutcome::ChangedSince
        );
        assert_eq!(
            rerun_outcome(&Err(CallError::new("AGENT_FORBIDDEN", "no right"))),
            AgentApprovalOutcome::Refused
        );
    }

    #[test]
    fn area_names_are_snake_case() {
        assert_eq!(area_name(Area::Operations), "operations");
        assert_eq!(area_name(Area::DevicesSync), "devices_sync");
        assert_eq!(area_name(Area::VaultLifecycle), "vault_lifecycle");
    }
}
