//! Pairing an agent and the owner's agent settings. Invented data only.

use std::time::{Duration, Instant};

use chrono::{DateTime, TimeZone, Utc};
use kopek_model::{
    AccessLevel, AgentArea, AgentChange, AgentRights, ChangeAuthor, ChangeCounts, ChangeResult,
};

use super::pairing::*;
use crate::service::Session;

const KEY: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_KEY: &str = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";
const DEVICE: &str = "device-a";

fn vault(dir: &tempfile::TempDir) -> Session {
    Session::create_with(dir.path().join("agents.wallet"), None).expect("vault")
}

fn now() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 12, 12, 10, 0, 0).unwrap()
}

fn request(key: &str) -> PairingRequest {
    PairingRequest {
        name: "helper".into(),
        public_key: key.into(),
        code: "000000".into(),
    }
}

#[test]
fn a_pair_request_outside_the_window_is_refused() {
    let start = Instant::now();
    let mut window = PairingWindow::open(start);
    let late = start + PAIRING_WINDOW + Duration::from_secs(1);
    assert_eq!(
        window.offer("helper", KEY, late),
        Err(PairingRefusal::Closed)
    );
    assert!(window.pending(late).is_none());
}

#[test]
fn a_request_in_the_window_gets_six_digits_and_waits_for_the_owner() {
    let start = Instant::now();
    let mut window = PairingWindow::open(start);
    let code = window.offer("  helper ", KEY, start).unwrap();
    assert!(code.len() == 6 && code.bytes().all(|byte| byte.is_ascii_digit()));
    let pending = window.pending(start).unwrap();
    assert_eq!(pending.name, "helper");
    assert_eq!(pending.code, code);
    let confirmed = window.confirm(&code, start).unwrap();
    assert_eq!(confirmed.public_key, KEY);
    assert!(window.pending(start).is_none());
}

#[test]
fn a_second_pending_request_is_refused() {
    let start = Instant::now();
    let mut window = PairingWindow::open(start);
    window.offer("helper", KEY, start).unwrap();
    assert_eq!(
        window.offer("intruder", OTHER_KEY, start),
        Err(PairingRefusal::Busy)
    );
    assert_eq!(window.pending(start).unwrap().public_key, KEY);
}

#[test]
fn a_wrong_code_spends_an_attempt_and_the_last_drops_the_request() {
    let start = Instant::now();
    let mut window = PairingWindow::open(start);
    let code = window.offer("helper", KEY, start).unwrap();
    let wrong = if code == "111111" { "222222" } else { "111111" };
    assert_eq!(
        window.confirm(wrong, start),
        Err(PairingRefusal::WrongCode { attempts_left: 2 })
    );
    assert_eq!(
        window.confirm(wrong, start),
        Err(PairingRefusal::WrongCode { attempts_left: 1 })
    );
    assert_eq!(
        window.confirm(wrong, start),
        Err(PairingRefusal::WrongCode { attempts_left: 0 })
    );
    assert_eq!(
        window.confirm(&code, start),
        Err(PairingRefusal::NothingPending)
    );
}

#[test]
fn a_confirmation_after_the_window_closed_is_refused() {
    let start = Instant::now();
    let mut window = PairingWindow::open(start);
    let code = window.offer("helper", KEY, start).unwrap();
    let late = start + PAIRING_WINDOW;
    assert_eq!(window.confirm(&code, late), Err(PairingRefusal::Closed));
}

#[test]
fn bad_names_and_keys_are_refused() {
    let start = Instant::now();
    let mut window = PairingWindow::open(start);
    let refused = Err(PairingRefusal::Invalid);
    assert_eq!(window.offer("", KEY, start), refused);
    assert_eq!(window.offer("a\u{7}b", KEY, start), refused);
    assert_eq!(window.offer(&"n".repeat(65), KEY, start), refused);
    assert_eq!(window.offer("helper", "abcd", start), refused);
    assert_eq!(window.offer("helper", &"zz".repeat(32), start), refused);
    assert!(window.pending(start).is_none());
}

#[test]
fn a_confirmed_agent_is_stored_with_no_rights_and_bound_to_this_device() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    let agent = add_agent(&mut vault, DEVICE, &request(KEY), now()).unwrap();
    assert_eq!(agent.rights, AgentRights::default());
    assert_eq!(agent.device_id, DEVICE);
    assert!(any_agent_paired(&vault.doc, DEVICE));
    assert!(active_agent(&vault.doc, DEVICE, &agent.id).is_some());
    // A copy of the vault on another device ignores it.
    assert!(!any_agent_paired(&vault.doc, "device-b"));
    assert!(active_agent(&vault.doc, "device-b", &agent.id).is_none());
    assert!(agents_on(&vault.doc, "device-b").is_empty());
    let duplicate = add_agent(&mut vault, DEVICE, &request(KEY), now()).unwrap_err();
    assert_eq!(duplicate.code(), "ALREADY_EXISTS");
}

#[test]
fn the_owner_sets_rights_asks_renames_and_revokes() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    let agent = add_agent(&mut vault, DEVICE, &request(KEY), now()).unwrap();
    let mut rights = AgentRights::default();
    rights.set(AgentArea::Operations, AccessLevel::ReadWrite);
    let updated = set_rights(&mut vault, DEVICE, &agent.id, rights).unwrap();
    assert_eq!(
        updated.rights.level(AgentArea::Operations),
        AccessLevel::ReadWrite
    );
    assert!(
        set_ask_every_change(&mut vault, DEVICE, &agent.id, true)
            .unwrap()
            .ask_every_change
    );
    assert_eq!(
        rename_agent(&mut vault, DEVICE, &agent.id, " analyst ")
            .unwrap()
            .name,
        "analyst"
    );
    assert_eq!(
        rename_agent(&mut vault, DEVICE, &agent.id, "")
            .unwrap_err()
            .code(),
        "INVALID_INPUT"
    );
    // Another device cannot change it.
    assert_eq!(
        set_rights(&mut vault, "device-b", &agent.id, rights)
            .unwrap_err()
            .code(),
        "NOT_FOUND"
    );
    let revoked = revoke_agent(&mut vault, DEVICE, &agent.id, now()).unwrap();
    assert!(revoked.revoked_at.is_some());
    assert_eq!(revoked.rights, AgentRights::default());
    assert!(!any_agent_paired(&vault.doc, DEVICE));
    assert!(active_agent(&vault.doc, DEVICE, &agent.id).is_none());
    assert_eq!(
        set_rights(&mut vault, DEVICE, &agent.id, rights)
            .unwrap_err()
            .code(),
        "NOT_FOUND"
    );
    // The same key may pair again after a revoke.
    assert!(add_agent(&mut vault, DEVICE, &request(KEY), now()).is_ok());
}

#[test]
fn access_is_off_until_switched_on() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    assert!(!access_enabled(&vault.doc));
    set_access_enabled(&mut vault, true).unwrap();
    assert!(access_enabled(&vault.doc));
    set_access_enabled(&mut vault, false).unwrap();
    assert!(!access_enabled(&vault.doc));
}

#[test]
fn agents_and_the_switch_survive_a_reopen() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("agents.wallet");
    let id = {
        let mut vault = Session::create_with(path.clone(), None).unwrap();
        set_access_enabled(&mut vault, true).unwrap();
        let agent = add_agent(&mut vault, DEVICE, &request(KEY), now()).unwrap();
        vault.persist_now().unwrap();
        agent.id
    };
    let vault = Session::open(path, "").unwrap();
    assert!(access_enabled(&vault.doc));
    assert!(active_agent(&vault.doc, DEVICE, &id).is_some());
}

#[test]
fn the_owner_journal_names_the_agent_and_carries_no_values() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    let agent = add_agent(&mut vault, DEVICE, &request(KEY), now()).unwrap();
    vault.doc.agent_changes.push(AgentChange {
        id: "achange-1".into(),
        author: ChangeAuthor::Agent(agent.id.clone()),
        command: "update_contact".into(),
        area: "Contacts".into(),
        at: "2026-12-12T10:00:00Z".into(),
        result: ChangeResult::Applied,
        counts: ChangeCounts {
            added: 0,
            changed: 1,
            removed: 0,
        },
        records: vec![kopek_model::RecordChange {
            collection: "contacts".into(),
            id: "contact-1".into(),
            before: Some(r#"{"name":"secret before"}"#.into()),
            after: Some(r#"{"name":"secret after"}"#.into()),
        }],
        undoes: None,
        undone_by: None,
    });
    let entries = owner_journal(&vault.doc);
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].agent_name.as_deref(), Some("helper"));
    assert_eq!(entries[0].command, "update_contact");
    assert_eq!(entries[0].counts.changed, 1);
    assert!(!format!("{entries:?}").contains("secret"));
}
