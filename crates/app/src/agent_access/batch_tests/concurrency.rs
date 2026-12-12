//! The batch against the owner, a stale batch id and a vault swap.

use std::sync::mpsc;
use std::time::Duration;

use kopek_model::VaultDoc;
use kopek_usecases::service::Session;
use kopek_usecases::usecases::agent::Collection;
use serde_json::json;
use tauri::test::MockRuntime;
use tauri::{Manager, Webview};

use super::super::{find, run_as_agent};
use super::{Harness, invoke};
use crate::commands::AppState;

/// The owner writes to the same collection while the agent's command runs:
/// the owner waits for the hold, so the batch holds the agent's record only
/// and the owner's record is not marked as the agent's.
#[test]
fn an_owner_write_during_an_agent_call_waits_and_stays_out_of_the_batch() {
    let harness = Harness::new();
    let webview: &Webview<MockRuntime> = harness.window.as_ref();
    let key = harness.app.invoke_key().to_owned();
    let state = harness.app.state::<AppState>();
    let row = find("create_contact").expect("row");
    let (owner_done, owner_result) = mpsc::channel();
    let outcome = std::thread::scope(|scope| {
        run_as_agent(state.inner(), &harness.writes, "agent-1", row, |batch| {
            let owner_webview = webview.clone();
            let owner_key = key.clone();
            let owner_done = owner_done.clone();
            scope.spawn(move || {
                let created = invoke(
                    &owner_webview,
                    &owner_key,
                    "create_contact",
                    json!({ "input": { "name": "Owner Invented", "kind": "person", "note": "", "accounts": [] } }),
                    None,
                );
                let _ = owner_done.send(created);
            });
            std::thread::sleep(Duration::from_millis(200));
            assert!(
                owner_result.try_recv().is_err(),
                "the owner's write waits while the agent holds the vault"
            );
            invoke(
                webview,
                &key,
                "create_contact",
                json!({ "input": { "name": "Agent Invented", "kind": "company", "note": "", "accounts": [] } }),
                batch,
            )
        })
    });
    let (_, summary) = outcome.expect("the agent's write");
    let summary = summary.expect("a summary");
    assert_eq!(
        summary.counts.added, 1,
        "only the agent's record is in the batch"
    );
    let owner = owner_result
        .recv_timeout(Duration::from_secs(10))
        .expect("the owner got in after the hold")
        .expect("the owner's write");
    let doc = harness.doc();
    assert_eq!(doc.contacts.len(), 2);
    let owner_id = owner["id"].as_str().expect("id");
    assert!(
        kopek_usecases::usecases::agent::changed_by_agent(&doc, Collection::Contacts, owner_id)
            .is_none(),
        "the owner's record is not the agent's"
    );
}

/// An invoke whose header names another batch claims nothing: it waits like
/// the owner (here: it would time out), so a stale or guessed id gains nothing.
#[test]
fn a_wrong_batch_id_claims_nothing() {
    let harness = Harness::new();
    let state = harness.app.state::<AppState>();
    let _hold = state.vault.hold_for_agent(u64::MAX);
    assert!(state.vault.claim(u64::MAX - 1).is_none());
    assert!(matches!(
        state.vault.try_lock(),
        Err(std::sync::TryLockError::WouldBlock)
    ));
}

/// Through the gate a swap waits for the agent's call (`AgentGate::shut`),
/// so `run_as_agent` never finds another vault at its diff, and no agent
/// write reaches the vault opened after the connection.
#[test]
fn through_the_gate_a_batch_never_sees_another_vault() {
    use crate::agent_socket::VaultIdentity;

    let harness = Harness::new();
    let state = harness.app.state::<AppState>();
    let gate = std::sync::Arc::clone(&state.agent_gate);
    let identity = |doc: &VaultDoc| VaultIdentity {
        id: doc.id.clone(),
        path: "/vaults/invented.wallet".into(),
    };
    gate.open(identity(&harness.doc()));
    let binding = gate.bind().expect("bound");
    let webview: &Webview<MockRuntime> = harness.window.as_ref();
    let key = harness.app.invoke_key().to_owned();
    let row = find("create_contact").expect("row");
    let second_dir = tempfile::tempdir().expect("dir");
    let (written, refused) = std::thread::scope(|scope| {
        let agent = scope.spawn(|| {
            let (mut written, mut refused) = (0, 0);
            for round in 0..40 {
                let Ok(_ticket) = gate.enter(&binding) else {
                    refused += 1;
                    continue;
                };
                let outcome = run_as_agent(state.inner(), &harness.writes, "agent-1", row, |batch| {
                    std::thread::sleep(Duration::from_millis(5));
                    invoke(
                        webview,
                        &key,
                        "create_contact",
                        json!({ "input": { "name": format!("Invented {round}"), "kind": "person", "note": "", "accounts": [] } }),
                        batch,
                    )
                });
                let error = outcome.err().map(|error| error.code().to_string());
                assert_eq!(error, None, "round {round}: the batch saw another vault");
                written += 1;
            }
            (written, refused)
        });
        std::thread::sleep(Duration::from_millis(60));
        gate.shut();
        let second = Session::create_with(second_dir.path().join("second.wallet"), None)
            .expect("second vault");
        let second_identity = identity(&second.doc);
        *state.vault.lock().expect("lock") = Some(second);
        gate.open(second_identity);
        agent.join().expect("agent")
    });
    assert!(
        written > 0 && refused > 0,
        "{written} written, {refused} refused"
    );
    assert!(
        harness.doc().contacts.is_empty(),
        "no agent write reached the vault opened after the connection"
    );
}
