//! «Отменить» in the owner's journal through the command's body: the records
//! come back, the line is marked undone, a second undo and an unknown change
//! are refused with their codes. Invented data only.

use chrono::{TimeZone, Utc};
use kopek_model::{Contact, PairedAgent};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::agent::{self, AgentCall, Collection};

use super::{journal_view, undo_change};
use crate::commands::AppState;

const CONTACTS: &[Collection] = &[Collection::Contacts];

fn now() -> chrono::DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 12, 13, 10, 0, 0).unwrap()
}

fn contact(id: &str, name: &str) -> Contact {
    Contact {
        id: id.into(),
        name: name.into(),
        ..Contact::default()
    }
}

/// A vault with two contacts, an agent «Помощник» (revoked when asked) and
/// its applied change renaming one and removing the other.
fn state_with_change(dir: &tempfile::TempDir, revoked: bool) -> (AppState, String) {
    let mut vault = Session::create_with(dir.path().join("agent.wallet"), None).expect("vault");
    vault.doc.contacts = vec![contact("a", "Anna"), contact("b", "Boris")];
    vault.doc.agents.push(PairedAgent {
        id: "agent-1".into(),
        name: "Помощник".into(),
        public_key: "00".repeat(32),
        device_id: "device-1".into(),
        created_at: now().to_rfc3339(),
        last_seen: None,
        rights: kopek_model::AgentRights::default(),
        ask_every_change: false,
        revoked_at: None,
    });
    let call = AgentCall {
        agent: "agent-1",
        command: "update_contact",
        area: "Contacts",
        touches: CONTACTS,
    };
    let snapshot = agent::begin_call(&mut vault, &call);
    vault.doc.contacts[0].name = "Anna by agent".into();
    vault.doc.contacts.remove(1);
    let summary = agent::finish_call(&mut vault, &call, snapshot, false, now()).expect("finish");
    if revoked {
        vault.doc.agents[0].revoked_at = Some(now().to_rfc3339());
    }
    let state = AppState::new();
    *state.vault.lock().expect("lock") = Some(vault);
    (state, summary.change_id.expect("an entry"))
}

fn contacts(state: &AppState) -> Vec<(String, String)> {
    let guard = state.vault.lock().expect("lock");
    let mut names: Vec<_> = guard
        .as_ref()
        .expect("open")
        .doc
        .contacts
        .iter()
        .map(|contact| (contact.id.clone(), contact.name.clone()))
        .collect();
    names.sort();
    names
}

fn journal(state: &AppState) -> Vec<kopek_usecases::ipc_contract::AgentJournalEntryView> {
    let guard = state.vault.lock().expect("lock");
    journal_view(&guard.as_ref().expect("open").doc)
}

fn wire(error: &crate::ipc::IpcError) -> String {
    serde_json::to_value(error)
        .expect("serializes")
        .as_str()
        .expect("a string")
        .to_owned()
}

#[test]
fn undo_restores_the_records_and_marks_the_line_undone() {
    let dir = tempfile::tempdir().expect("dir");
    let (state, change_id) = state_with_change(&dir, false);
    let before = journal(&state);
    assert_eq!(before[0].change_id.as_deref(), Some(change_id.as_str()));

    let (undone, area) = undo_change(&state, &change_id, now()).expect("undo");
    assert_eq!((undone.restored, undone.left), (2, 0));
    assert_eq!(area, "contacts");
    assert_eq!(
        contacts(&state),
        [("a".into(), "Anna".into()), ("b".into(), "Boris".into())]
    );
    let after = journal(&state);
    let line = after
        .iter()
        .find(|line| line.agent_id.as_deref() == Some("agent-1"))
        .expect("the agent's line");
    assert!(line.undone);
    assert_eq!(line.change_id, None, "an undone line offers no undo");
    let owner = after
        .iter()
        .find(|line| line.agent_id.is_none())
        .expect("the owner's undo");
    assert_eq!(owner.command, "undo");
    assert_eq!(
        owner.change_id, None,
        "the owner's undo is not undone again"
    );

    let again = undo_change(&state, &change_id, now()).expect_err("only once");
    assert!(
        wire(&again).starts_with("AGENT_UNDO_ALREADY: "),
        "{}",
        wire(&again)
    );
}

#[test]
fn an_unknown_or_vanished_change_is_refused_with_its_code() {
    let dir = tempfile::tempdir().expect("dir");
    let (state, _) = state_with_change(&dir, false);
    let gone = undo_change(&state, "no-such-change", now()).expect_err("unknown");
    assert!(
        wire(&gone).starts_with("AGENT_UNDO_GONE: "),
        "{}",
        wire(&gone)
    );
}

#[test]
fn a_revoked_agents_change_can_still_be_undone() {
    let dir = tempfile::tempdir().expect("dir");
    let (state, change_id) = state_with_change(&dir, true);
    let (undone, _) = undo_change(&state, &change_id, now()).expect("undo");
    assert_eq!(undone.restored, 2);
    assert_eq!(contacts(&state).len(), 2);
}

#[test]
fn undo_without_an_open_vault_asks_to_unlock() {
    let state = AppState::new();
    let error = undo_change(&state, "any", now()).expect_err("locked");
    assert!(
        wire(&error).starts_with("REQUIRES_UNLOCK"),
        "{}",
        wire(&error)
    );
}
