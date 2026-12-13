//! The owner's agent settings (spec `vault-cli`, E4, E5, E11): the switch,
//! «Подключить агента» (a two-minute window, one request at a time), the
//! code confirmation, rights per area, «Спрашивать каждое изменение»,
//! rename, revoke and the journal. These are the owner's own: their rows in
//! the agent table are closed. Every change of the switch, the agents or
//! the window re-syncs the agent socket's listener.

use std::sync::Mutex;
use std::time::Instant;

use chrono::{DateTime, Utc};
use kopek_model::PairedAgent;
use kopek_usecases::ipc_contract::events::AgentChangedPayload;
use kopek_usecases::ipc_contract::{
    AgentApprovalRequest, AgentJournalEntryView, AgentJournalKind, AgentPairingRequestView,
    AgentPairingView, AgentUndoView, AgentView, AgentsView, AnswerAgentApprovalInput,
    RenameAgentInput, SetAgentAskInput, SetAgentRightsInput,
};
use kopek_usecases::model::vault::VaultDoc;
use kopek_usecases::service::Session;
use kopek_usecases::usecases::agent;
use kopek_usecases::usecases::agent::pairing::{
    self, JournalKind, PAIRING_WINDOW, PairingRefusal, PairingWindow,
};
use tauri::{AppHandle, Manager, Runtime};

use crate::commands::{AppState, require_vault};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;
use crate::ipc::events::{AgentChanged, AppEvent};

/// «Подключить агента» of this instance, in memory only.
#[derive(Default)]
pub struct AgentPairing(Mutex<Option<PairingWindow>>);

fn with_window<R: Runtime, T>(
    app: &AppHandle<R>,
    body: impl FnOnce(&mut Option<PairingWindow>) -> T,
) -> T {
    if app.try_state::<AgentPairing>().is_none() {
        app.manage(AgentPairing::default());
    }
    let state = app.state::<AgentPairing>();
    let mut slot = state
        .0
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    body(&mut slot)
}

/// Whether «Подключить агента» is open now (the listener runs for it).
#[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
pub fn pairing_open<R: Runtime>(app: &AppHandle<R>) -> bool {
    with_window(app, |slot| {
        slot.as_ref()
            .is_some_and(|window| window.is_open(Instant::now()))
    })
}

/// Open «Подключить агента» now (a new window replaces an old one).
pub(crate) fn open_window<R: Runtime>(app: &AppHandle<R>, now: Instant) -> AgentPairingView {
    with_window(app, |slot| {
        let window = slot.insert(PairingWindow::open(now));
        pairing_view(window, now).unwrap_or_default()
    })
}

/// The owner's confirmation of the waiting request, taken out of the window.
pub(crate) fn take_confirmed<R: Runtime>(
    app: &AppHandle<R>,
    code: &str,
) -> Result<pairing::PairingRequest, PairingRefusal> {
    with_window(app, |slot| {
        let window = slot.as_mut().ok_or(PairingRefusal::NothingPending)?;
        let request = window.confirm(code, Instant::now())?;
        *slot = None;
        Ok(request)
    })
}

/// The request waiting in «Подключить агента», if any.
#[cfg(test)]
pub(crate) fn pending_request<R: Runtime>(app: &AppHandle<R>) -> Option<pairing::PairingRequest> {
    with_window(app, |slot| {
        slot.as_ref()
            .and_then(|window| window.pending(Instant::now()).cloned())
    })
}

/// An agent's `pair` hello: the code to print and the seconds left.
#[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
pub fn offer_pairing<R: Runtime>(
    app: &AppHandle<R>,
    name: &str,
    public_key: &str,
    process: pairing::Requester,
) -> Result<(String, u32), PairingRefusal> {
    with_window(app, |slot| {
        let now = Instant::now();
        let window = slot.as_mut().ok_or(PairingRefusal::Closed)?;
        let code = window.offer(name, public_key, process, now)?;
        Ok((code, secs(window.remaining(now))))
    })
}

fn secs(duration: std::time::Duration) -> u32 {
    u32::try_from(duration.as_secs()).unwrap_or(u32::MAX)
}

fn pairing_view(window: &PairingWindow, now: Instant) -> Option<AgentPairingView> {
    window.is_open(now).then(|| AgentPairingView {
        expires_in_secs: secs(window.remaining(now)),
        request: window.pending(now).map(|request| AgentPairingRequestView {
            name: request.name.clone(),
            code: request.code.clone(),
            pid: request.process.pid,
            exe: request.process.exe.clone(),
        }),
    })
}

fn view(agent: &PairedAgent) -> AgentView {
    AgentView {
        id: agent.id.clone(),
        name: agent.name.clone(),
        created_at: agent.created_at.clone(),
        last_seen: agent.last_seen.clone(),
        rights: agent.rights,
        ask_every_change: agent.ask_every_change,
        revoked_at: agent.revoked_at.clone(),
    }
}

/// Run `body` over the open vault with this device's id.
fn on_vault<T>(
    app: &AppHandle,
    body: impl FnOnce(&mut Session, &str) -> kopek_base::Result<T>,
) -> Result<T, IpcError> {
    let device_id = crate::commands::app_settings::device_id(app);
    let state = app.state::<AppState>();
    let mut guard = require_vault(&state).map_err(IpcError::from)?;
    let vault = guard
        .as_mut()
        .ok_or_else(|| IpcError::from(kopek_base::Error::RequiresUnlock))?;
    body(vault, &device_id).map_err(IpcError::from)
}

/// Settings › Security › «Агенты»: the switch, this device's agents, the window.
#[tauri::command]
pub async fn list_agents(app: AppHandle) -> Result<AgentsView, IpcError> {
    let (enabled, agents) = on_vault(&app, |vault, device_id| {
        Ok((
            pairing::access_enabled(&vault.doc),
            pairing::agents_on(&vault.doc, device_id)
                .into_iter()
                .map(view)
                .collect(),
        ))
    })?;
    let now = Instant::now();
    let pairing = with_window(&app, |slot| {
        slot.as_ref().and_then(|window| pairing_view(window, now))
    });
    Ok(AgentsView {
        enabled,
        agents,
        pairing,
    })
}

/// Turn agent access on or off; the listener follows.
#[tauri::command]
pub async fn set_agent_access(app: AppHandle, enabled: bool) -> Result<(), IpcError> {
    crate::commands::sandbox::refuse_app(&app, "agent access")?;
    on_vault(&app, |vault, _| pairing::set_access_enabled(vault, enabled))?;
    if !enabled {
        with_window(&app, Option::take);
    }
    crate::agent_socket::sync_listener(&app);
    Ok(())
}

/// Open «Подключить агента» for two minutes (a new window replaces an old
/// one and its request). Needs agent access switched on.
#[tauri::command]
pub async fn start_agent_pairing(app: AppHandle) -> Result<AgentPairingView, IpcError> {
    crate::commands::sandbox::refuse_app(&app, "pairing an agent")?;
    let enabled = on_vault(&app, |vault, _| Ok(pairing::access_enabled(&vault.doc)))?;
    if !enabled {
        return Err(IpcError::from(
            "AGENT_ACCESS_OFF: turn agent access on first",
        ));
    }
    let opened = open_window(&app, Instant::now());
    crate::agent_socket::sync_listener(&app);
    // Stop the listener again when the window closes with no agent paired.
    let later = app.clone();
    let _ = std::thread::Builder::new()
        .name("agent-pairing-window".into())
        .spawn(move || {
            std::thread::sleep(PAIRING_WINDOW + std::time::Duration::from_secs(1));
            crate::agent_socket::sync_listener(&later);
        });
    Ok(opened)
}

/// Close «Подключить агента» without pairing.
#[tauri::command]
pub async fn cancel_agent_pairing(app: AppHandle) -> Result<(), IpcError> {
    with_window(&app, Option::take);
    crate::agent_socket::sync_listener(&app);
    Ok(())
}

/// The owner confirms the waiting request with the code the agent printed:
/// the agent is stored with no rights, and the window closes.
#[tauri::command]
pub async fn confirm_agent_pairing(app: AppHandle, code: String) -> Result<AgentView, IpcError> {
    crate::commands::sandbox::refuse_app(&app, "pairing an agent")?;
    let request = take_confirmed(&app, &code)
        .map_err(|refusal| IpcError::from(format!("{}: {}", refusal.code(), refusal.message())))?;
    let agent = on_vault(&app, |vault, device_id| {
        pairing::add_agent(vault, device_id, &request, Utc::now())
    })?;
    crate::agent_socket::sync_listener(&app);
    Ok(view(&agent))
}

/// «Отклонить запрос»: drop the waiting request named by its code; the
/// window stays open for the next one, so a squatter never blocks pairing.
#[tauri::command]
pub async fn reject_agent_pairing(app: AppHandle, code: String) -> Result<(), IpcError> {
    with_window(&app, |slot| {
        let window = slot.as_mut().ok_or(PairingRefusal::NothingPending)?;
        window.reject(&code, Instant::now())
    })
    .map_err(|refusal| IpcError::from(format!("{}: {}", refusal.code(), refusal.message())))
}

/// Set the agent's rights per area.
#[tauri::command]
pub async fn set_agent_rights(
    app: AppHandle,
    input: SetAgentRightsInput,
) -> Result<AgentView, IpcError> {
    on_vault(&app, |vault, device_id| {
        pairing::set_rights(vault, device_id, &input.id, input.rights)
    })
    .map(|agent| view(&agent))
}

/// «Спрашивать каждое изменение».
#[tauri::command]
pub async fn set_agent_ask_every_change(
    app: AppHandle,
    input: SetAgentAskInput,
) -> Result<AgentView, IpcError> {
    on_vault(&app, |vault, device_id| {
        pairing::set_ask_every_change(vault, device_id, &input.id, input.ask_every_change)
    })
    .map(|agent| view(&agent))
}

/// Give the agent another name.
#[tauri::command]
pub async fn rename_agent(app: AppHandle, input: RenameAgentInput) -> Result<AgentView, IpcError> {
    on_vault(&app, |vault, device_id| {
        pairing::rename_agent(vault, device_id, &input.id, &input.name)
    })
    .map(|agent| view(&agent))
}

/// Revoke the agent: it never connects again; the listener stops with the last one.
#[tauri::command]
pub async fn revoke_agent(app: AppHandle, id: String) -> Result<AgentView, IpcError> {
    let agent = on_vault(&app, |vault, device_id| {
        pairing::revoke_agent(vault, device_id, &id, Utc::now())
    })?;
    crate::agent_socket::sync_listener(&app);
    Ok(view(&agent))
}

/// The journal of agents' changes, reads and refused calls, newest first
/// (E11): no record values, no arguments.
#[tauri::command]
pub async fn get_agent_journal(app: AppHandle) -> Result<Vec<AgentJournalEntryView>, IpcError> {
    on_vault(&app, |vault, _| Ok(journal_view(&vault.doc)))
}

/// The owner's journal as the window reads it; an undoable change carries its id.
pub(crate) fn journal_view(doc: &VaultDoc) -> Vec<AgentJournalEntryView> {
    pairing::owner_journal(doc)
        .into_iter()
        .map(|entry| AgentJournalEntryView {
            change_id: entry.undoable_change().map(str::to_owned),
            kind: match entry.kind {
                JournalKind::Change => AgentJournalKind::Change,
                JournalKind::Read => AgentJournalKind::Read,
                JournalKind::Refused => AgentJournalKind::Refused,
            },
            at: entry.at,
            last_at: entry.last_at,
            count: entry.count,
            agent_id: entry.agent_id,
            agent_name: entry.agent_name,
            command: entry.command,
            area: entry.area,
            also_reads: entry.also_reads,
            added: entry.counts.added,
            changed: entry.counts.changed,
            removed: entry.counts.removed,
            result: entry.result,
            undone: entry.undone,
        })
        .collect()
}

/// «Отменить» in the journal: the agent's change goes back record by record
/// (a record changed since is left), even when the agent is revoked since.
/// The window re-reads through `agent-changed`.
#[tauri::command]
pub async fn undo_agent_change(
    app: AppHandle,
    change_id: String,
) -> Result<AgentUndoView, IpcError> {
    let (undone, area) = undo_change(&app.state::<AppState>(), &change_id, Utc::now())?;
    let payload = AgentChangedPayload {
        command: "undo".into(),
        area,
        changed: undone.restored,
        added: 0,
        updated: undone.restored,
        removed: 0,
    };
    let _ = AgentChanged::emit(&app, &payload);
    Ok(undone)
}

/// The body of [`undo_agent_change`] under the vault: what was undone and the
/// change's area (snake_case), or the refusal's code.
pub(crate) fn undo_change(
    state: &AppState,
    change_id: &str,
    now: DateTime<Utc>,
) -> Result<(AgentUndoView, String), IpcError> {
    let mut guard = require_vault(state).map_err(IpcError::from)?;
    let vault = guard
        .as_mut()
        .ok_or_else(|| IpcError::from(kopek_base::Error::RequiresUnlock))?;
    if let Some(refusal) = agent::undo_refusal(&vault.doc, change_id) {
        return Err(IpcError::from(format!(
            "{}: {}",
            refusal.code(),
            refusal.message()
        )));
    }
    let area = vault
        .doc
        .agent_changes
        .iter()
        .find(|entry| entry.id == change_id)
        .map(|entry| snake_case(&entry.area))
        .unwrap_or_default();
    let report = agent::undo(vault, change_id, now).map_err(IpcError::from)?;
    let count = |value: usize| u32::try_from(value).unwrap_or(u32::MAX);
    Ok((
        AgentUndoView {
            restored: count(report.restored),
            left: count(report.left.len()),
        },
        area,
    ))
}

/// `DevicesSync` → `devices_sync`, the area as `agent-changed` names it.
fn snake_case(name: &str) -> String {
    let mut out = String::new();
    for (index, symbol) in name.chars().enumerate() {
        if symbol.is_ascii_uppercase() && index > 0 {
            out.push('_');
        }
        out.push(symbol.to_ascii_lowercase());
    }
    out
}

/// The agents' changes waiting for «Разрешить» (E7), oldest first.
#[tauri::command]
pub async fn list_agent_approvals(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<AgentApprovalRequest>, IpcError> {
    Ok(state.agent_approvals.list())
}

/// The owner's answer to a waiting change: allowed, the change runs again and
/// is kept only when it matches what was shown; refused, nothing changes.
#[tauri::command]
pub async fn answer_agent_approval(
    state: tauri::State<'_, AppState>,
    input: AnswerAgentApprovalInput,
) -> Result<(), IpcError> {
    if state.agent_approvals.answer(&input.id, input.allow) {
        Ok(())
    } else {
        Err(IpcError::from(
            "NOT_FOUND: the request is no longer waiting",
        ))
    }
}

ipc_commands!(agents_commands, AGENTS_NAMES, commands::agents: [list_agent_approvals, answer_agent_approval, list_agents, set_agent_access, start_agent_pairing, cancel_agent_pairing, confirm_agent_pairing, reject_agent_pairing, set_agent_rights, set_agent_ask_every_change, rename_agent, revoke_agent, get_agent_journal, undo_agent_change]);

#[cfg(test)]
#[path = "agents_tests.rs"]
mod tests;
