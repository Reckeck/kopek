//! The journal of agents' reads and refused calls (E11, owner 2026-12-13)
//! through the real dispatcher on the mock runtime. Invented data only.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use kopek_model::{CallKind, VaultDoc};
use serde_json::{Value, json};
use tauri::Manager;
use tauri::test::MockRuntime;

use super::super::dispatch::{CallSlot, Dispatcher};
use super::super::protocol::CallError;
use super::super::seams::{AgentId, AgentRights, NoRights};
use super::{AllRights, Fixture, contact_input, fixture};
use crate::commands::AppState;

const MARKER: &str = "INVENTED-MARKER-7f3a";

fn dispatcher(fixture: &Fixture, rights: Arc<dyn AgentRights>) -> Dispatcher<MockRuntime> {
    Dispatcher {
        webview: fixture.dispatcher.webview.clone(),
        invoke_key: fixture.dispatcher.invoke_key.clone(),
        gate: Arc::clone(&fixture.dispatcher.gate),
        rights,
        batch: Arc::clone(&fixture.dispatcher.batch),
        call_timeout: Duration::from_secs(10),
        approvals: Arc::clone(&fixture.dispatcher.approvals),
        ask_timeout: Duration::from_secs(1),
    }
}

fn call(
    dispatcher: &Dispatcher<MockRuntime>,
    command: &str,
    args: Value,
) -> Result<Value, CallError> {
    let binding = dispatcher.gate.bind().expect("bound");
    dispatcher.dispatch(
        &AgentId("helper".into()),
        &binding,
        &mut CallSlot::default(),
        command,
        args,
    )
}

fn doc(fixture: &Fixture) -> VaultDoc {
    let state = fixture.app.state::<AppState>();
    let guard = state.vault.lock().expect("lock");
    guard.as_ref().expect("open").doc.clone()
}

#[test]
fn agent_read_is_journaled_without_its_arguments() {
    let fixture = fixture();
    let reader = dispatcher(&fixture, Arc::new(AllRights));
    call(
        &reader,
        "list_contacts",
        json!({ "filter": MARKER, "query": MARKER }),
    )
    .expect("read");
    let doc = doc(&fixture);
    assert_eq!(doc.agent_calls.len(), 1);
    let line = &doc.agent_calls[0];
    assert_eq!(line.kind, CallKind::Read);
    assert_eq!(line.agent, "helper");
    assert_eq!(line.command, "list_contacts");
    assert_eq!(line.area, "Contacts");
    assert_eq!(line.code, "ok");
    assert!(doc.agent_changes.is_empty(), "no undo entry");
    let stored = serde_json::to_string(&doc).expect("json");
    assert!(!stored.contains(MARKER), "no argument value is stored");

    call(&reader, "list_contacts", json!({})).expect("read again");
    assert_eq!(
        doc_lines(&fixture),
        vec![("list_contacts".into(), 2)],
        "folded"
    );
}

fn doc_lines(fixture: &Fixture) -> Vec<(String, u32)> {
    doc(fixture)
        .agent_calls
        .iter()
        .map(|line| (line.command.clone(), line.count))
        .collect()
}

#[test]
fn agent_refused_reads_and_writes_are_journaled_with_their_code() {
    let fixture = fixture();
    let nobody = dispatcher(&fixture, Arc::new(NoRights));
    let read = call(&nobody, "list_contacts", json!({})).unwrap_err();
    let write = call(&nobody, "create_contact", contact_input(MARKER)).unwrap_err();
    assert_eq!(
        (read.code.as_str(), write.code.as_str()),
        ("AGENT_FORBIDDEN", "AGENT_FORBIDDEN")
    );
    let closed = call(&nobody, "change_password", json!({})).unwrap_err();
    assert_eq!(closed.code, "AGENT_CLOSED");
    let doc = doc(&fixture);
    let lines: Vec<(&str, CallKind, &str)> = doc
        .agent_calls
        .iter()
        .map(|line| (line.command.as_str(), line.kind, line.code.as_str()))
        .collect();
    assert_eq!(
        lines,
        vec![
            ("list_contacts", CallKind::Refused, "AGENT_FORBIDDEN"),
            ("create_contact", CallKind::Refused, "AGENT_FORBIDDEN"),
            ("change_password", CallKind::Refused, "AGENT_CLOSED"),
        ]
    );
    assert!(doc.contacts.is_empty() && doc.agent_changes.is_empty());
    assert!(!serde_json::to_string(&doc).expect("json").contains(MARKER));
}

#[test]
fn agent_read_on_a_locked_vault_is_not_journaled() {
    let fixture = fixture();
    let reader = dispatcher(&fixture, Arc::new(AllRights));
    let state = fixture.app.state::<AppState>();
    let vault = state.vault.lock().expect("lock").take().expect("open");
    let refused = call(&reader, "list_contacts", json!({})).unwrap_err();
    assert_eq!(refused.code, "REQUIRES_UNLOCK");
    *state.vault.lock().expect("lock") = Some(vault);
    assert!(doc(&fixture).agent_calls.is_empty());
}

#[derive(Default)]
struct Wakes(AtomicUsize);

impl kopek_usecases::service::SaveHook for Wakes {
    fn dirty(&self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

#[test]
fn agent_read_line_waits_for_the_next_save_and_stamps_nothing_for_sync() {
    let fixture = fixture();
    let wakes = Arc::new(Wakes::default());
    let sync = {
        let state = fixture.app.state::<AppState>();
        let mut guard = state.vault.lock().expect("lock");
        let vault = guard.as_mut().expect("open");
        vault.persist_now().expect("flushed");
        vault.set_write_behind(Some(wakes.clone()));
        vault.doc.sync.clone()
    };
    let file = std::fs::read(fixture.dir.path().join("agent.wallet")).expect("file");
    let reader = dispatcher(&fixture, Arc::new(AllRights));
    for _ in 0..5 {
        call(&reader, "list_contacts", json!({})).expect("read");
    }
    assert_eq!(
        wakes.0.load(Ordering::SeqCst),
        0,
        "the writer is not woken per read"
    );
    assert_eq!(
        std::fs::read(fixture.dir.path().join("agent.wallet")).expect("file"),
        file,
        "no disk write per read"
    );
    let state = fixture.app.state::<AppState>();
    let mut guard = state.vault.lock().expect("lock");
    let vault = guard.as_mut().expect("open");
    assert!(vault.has_unsaved_changes());
    vault.flush_pending().expect("flushed");
    assert!(vault.doc.sync == sync, "local: no sync stamp");
    assert_eq!(vault.doc.agent_calls.len(), 1);
    assert_eq!(vault.doc.agent_calls[0].count, 5);
}
