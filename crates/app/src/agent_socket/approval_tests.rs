//! Asking the owner before an agent's change (E7) on the mock runtime: the
//! preview on a copy, the question, the answer, the time-out, the lock, and
//! the check that what runs is what the owner allowed. Invented data only.

use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use kopek_model::{AgentRights as StoredRights, PairedAgent, VaultDoc};
use kopek_usecases::usecases::agent::Change;
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponse};
use tauri::test::MockRuntime;
use tauri::webview::InvokeRequest;
use tauri::{Listener, Manager, Webview};

use super::super::dispatch::{CallSlot, Dispatcher};
use super::super::protocol::CallError;
use super::super::rights::ask_reason;
use super::super::seams::{AgentId, AgentRights, AskReason, BatchCheck, BatchRun};
use super::super::server::AgentServer;
use super::{Fixture, contact_input, fixture};
use crate::agent_access::Command;
use crate::commands::AppState;

/// Every right; asks as the real rule does, for an agent with or without
/// «Спрашивать каждое изменение».
struct Asking {
    every_change: bool,
}

impl AgentRights for Asking {
    fn allows(&self, _agent: &AgentId, _command: &Command) -> bool {
        true
    }

    fn asks(&self, _agent: &AgentId, command: &Command) -> Option<AskReason> {
        let agent = PairedAgent {
            id: "helper".into(),
            name: "Invented helper".into(),
            public_key: "00".repeat(32),
            device_id: "device-a".into(),
            created_at: "2026-12-12T10:00:00Z".into(),
            last_seen: None,
            rights: StoredRights::default(),
            ask_every_change: self.every_change,
            revoked_at: None,
        };
        ask_reason(&agent, command)
    }

    fn name(&self, _agent: &AgentId) -> String {
        "Invented helper".into()
    }
}

fn dispatcher(
    fixture: &Fixture,
    every_change: bool,
    ask: Duration,
) -> Arc<Dispatcher<MockRuntime>> {
    Arc::new(Dispatcher {
        webview: fixture.dispatcher.webview.clone(),
        invoke_key: fixture.dispatcher.invoke_key.clone(),
        gate: Arc::clone(&fixture.dispatcher.gate),
        rights: Arc::new(Asking { every_change }),
        batch: Arc::clone(&fixture.dispatcher.batch),
        call_timeout: Duration::from_secs(10),
        approvals: Arc::clone(&fixture.dispatcher.approvals),
        ask_timeout: ask,
    })
}

fn agent() -> AgentId {
    AgentId("helper".into())
}

fn call(
    dispatcher: &Dispatcher<MockRuntime>,
    command: &str,
    args: Value,
) -> Result<Value, CallError> {
    let binding = dispatcher.gate.bind().expect("bound");
    dispatcher.dispatch(&agent(), &binding, &mut CallSlot::default(), command, args)
}

fn doc(fixture: &Fixture) -> VaultDoc {
    let state = fixture.app.state::<AppState>();
    let guard = state.vault.lock().expect("lock");
    guard.as_ref().expect("open").doc.clone()
}

fn file(fixture: &Fixture) -> Vec<u8> {
    std::fs::read(fixture.dir.path().join("agent.wallet")).expect("vault file")
}

/// A contact made by the agent with no question; its id.
fn seeded(fixture: &Fixture, name: &str) -> String {
    let plain = dispatcher(fixture, false, Duration::from_secs(1));
    let created = call(&plain, "create_contact", contact_input(name)).expect("created");
    created["id"].as_str().expect("id").to_owned()
}

/// The `agent-approval-requested` payloads, as they come.
fn questions(fixture: &Fixture) -> mpsc::Receiver<Value> {
    let (sender, receiver) = mpsc::channel();
    let sender = Mutex::new(sender);
    fixture
        .app
        .listen("agent-approval-requested", move |event| {
            let payload = serde_json::from_str(event.payload()).expect("json");
            let _ = sender.lock().expect("sender").send(payload);
        });
    receiver
}

/// Ask on another thread; the handle gives the agent's answer.
fn asking(
    dispatcher: &Arc<Dispatcher<MockRuntime>>,
    command: &'static str,
    args: Value,
) -> std::thread::JoinHandle<Result<Value, CallError>> {
    let dispatcher = Arc::clone(dispatcher);
    std::thread::spawn(move || call(&dispatcher, command, args))
}

/// The `agent-approval-closed` payloads, as they come.
fn closings(fixture: &Fixture) -> mpsc::Receiver<Value> {
    let (sender, receiver) = mpsc::channel();
    let sender = Mutex::new(sender);
    fixture.app.listen("agent-approval-closed", move |event| {
        let payload = serde_json::from_str(event.payload()).expect("json");
        let _ = sender.lock().expect("sender").send(payload);
    });
    receiver
}

fn closed(receiver: &mpsc::Receiver<Value>) -> Value {
    receiver
        .recv_timeout(Duration::from_secs(10))
        .expect("the request is closed")
}

fn question(receiver: &mpsc::Receiver<Value>) -> Value {
    receiver
        .recv_timeout(Duration::from_secs(10))
        .expect("the owner is asked")
}

fn answer(fixture: &Fixture, id: &Value, allow: bool) {
    let approvals = &fixture.app.state::<AppState>().agent_approvals;
    assert!(approvals.answer(id.as_str().expect("id"), allow));
}

/// One call through the window's entry in agent batch `batch`.
fn invoke(
    fixture: &Fixture,
    command: &str,
    args: Value,
    batch: Option<u64>,
) -> Result<Value, CallError> {
    let webview: &Webview<MockRuntime> = &fixture.dispatcher.webview;
    let (sender, receiver) = mpsc::sync_channel(1);
    webview.clone().on_message(
        InvokeRequest {
            cmd: command.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "tauri://localhost".parse().expect("a url"),
            body: InvokeBody::Json(args),
            headers: super::super::dispatch::batch_headers(batch),
            invoke_key: fixture.dispatcher.invoke_key.clone(),
        },
        Box::new(move |_webview, _command, response, _callback, _error| {
            let _ = sender.send(response);
        }),
    );
    match receiver
        .recv_timeout(Duration::from_secs(10))
        .expect("answer")
    {
        InvokeResponse::Ok(body) => Ok(body.deserialize::<Value>().expect("json")),
        InvokeResponse::Err(error) => Err(super::super::dispatch::map_error(error.0)),
    }
}

struct NoWake;

impl kopek_usecases::service::SaveHook for NoWake {
    fn dirty(&self) {}
}

/// Saves wait for a writer, as in the app (`vault_writer`): a command only
/// marks the vault dirty, the flush stamps for sync later.
fn write_behind(fixture: &Fixture) {
    let state = fixture.app.state::<AppState>();
    let mut guard = state.vault.lock().expect("lock");
    let vault = guard.as_mut().expect("open");
    vault.persist_now().expect("flushed");
    vault.set_write_behind(Some(Arc::new(NoWake)));
}

/// The writer's flush, then the document: what sync would see.
fn flushed(fixture: &Fixture) -> VaultDoc {
    let state = fixture.app.state::<AppState>();
    let mut guard = state.vault.lock().expect("lock");
    let vault = guard.as_mut().expect("open");
    vault.flush_pending().expect("flushed");
    vault.doc.clone()
}

fn row(name: &str) -> &'static Command {
    crate::agent_access::find(name).expect("row")
}

#[test]
fn agent_preview_leaves_the_vault_byte_equal_with_no_history_entry() {
    let fixture = fixture();
    let id = seeded(&fixture, "Invented Shop");
    let (before, bytes) = (doc(&fixture), file(&fixture));
    let preview = fixture
        .dispatcher
        .batch
        .preview(&agent(), row("delete_contact"), &mut |batch| {
            invoke(&fixture, "delete_contact", json!({ "id": id }), batch)
        })
        .expect("previewed");
    assert_eq!(preview.counts.removed, 1, "the copy lost the contact");
    assert!(doc(&fixture) == before, "the open vault is as before");
    assert_eq!(file(&fixture), bytes, "the file is not written");
    assert_eq!(
        doc(&fixture).agent_changes.len(),
        1,
        "only the seeding entry"
    );
}

#[test]
fn agent_small_change_applies_without_asking() {
    let fixture = fixture();
    let asked = questions(&fixture);
    let plain = dispatcher(&fixture, false, Duration::from_secs(1));
    call(&plain, "create_contact", contact_input("Invented Cafe")).expect("applied");
    assert_eq!(doc(&fixture).contacts.len(), 1);
    assert_eq!(doc(&fixture).agent_changes.len(), 1, "journaled");
    assert!(asked.try_recv().is_err(), "no question");
}

#[test]
fn agent_delete_asks_and_allow_applies_and_journals() {
    let fixture = fixture();
    let id = seeded(&fixture, "Invented Shop");
    let asked = questions(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(10));
    let waiting = asking(&careful, "delete_contact", json!({ "id": id }));
    let request = question(&asked);
    assert_eq!(request["reason"], "delete");
    assert_eq!(request["agent_name"], "Invented helper");
    assert_eq!(request["removed"], 1);
    assert_eq!(
        request["records"],
        json!([{ "collection": "contacts", "id": id, "title": "Invented Shop", "kind": "removed" }])
    );
    assert_eq!(
        doc(&fixture).contacts.len(),
        1,
        "nothing changes while it waits"
    );
    let listed = fixture.app.state::<AppState>().agent_approvals.list();
    assert_eq!(listed.len(), 1);
    answer(&fixture, &request["id"], true);
    waiting.join().expect("thread").expect("applied");
    let after = doc(&fixture);
    assert!(after.contacts.is_empty());
    assert_eq!(
        after.agent_changes.len(),
        2,
        "the allowed change is journaled"
    );
    assert!(
        fixture
            .app
            .state::<AppState>()
            .agent_approvals
            .list()
            .is_empty()
    );
}

#[test]
fn agent_refused_or_unanswered_change_leaves_nothing() {
    let fixture = fixture();
    let id = seeded(&fixture, "Invented Shop");
    let before = doc(&fixture);
    let asked = questions(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(10));
    let waiting = asking(&careful, "delete_contact", json!({ "id": id }));
    answer(&fixture, &question(&asked)["id"], false);
    let refused = waiting.join().expect("thread").unwrap_err();
    assert_eq!(refused.code, "AGENT_REFUSED");
    assert!(
        without_calls(doc(&fixture)) == before,
        "refused: nothing changed but the journal"
    );
    let journal = doc(&fixture).agent_calls;
    assert_eq!(journal.len(), 1, "the refusal is journaled");
    assert_eq!(journal[0].code, "AGENT_REFUSED");

    let impatient = dispatcher(&fixture, false, Duration::from_millis(200));
    let timed_out = call(&impatient, "delete_contact", json!({ "id": id })).unwrap_err();
    assert_eq!(timed_out.code, "AGENT_REFUSED");
    assert!(timed_out.message.contains("no answer"), "{timed_out:?}");
    assert!(
        without_calls(doc(&fixture)) == before,
        "timed out: nothing changed but the journal"
    );
    assert_eq!(
        doc(&fixture).agent_calls[0].count,
        2,
        "the second refusal folds into the first line"
    );
}

fn without_calls(mut doc: VaultDoc) -> VaultDoc {
    doc.agent_calls.clear();
    doc
}

#[test]
fn agent_every_change_asks_for_a_plain_write() {
    let fixture = fixture();
    let asked = questions(&fixture);
    let careful = dispatcher(&fixture, true, Duration::from_secs(10));
    let waiting = asking(&careful, "create_contact", contact_input("Invented Bakery"));
    let request = question(&asked);
    assert_eq!(request["reason"], "every_change");
    assert_eq!(request["added"], 1);
    assert_eq!(request["records"][0]["title"], "Invented Bakery");
    assert!(
        doc(&fixture).contacts.is_empty(),
        "the preview kept nothing"
    );
    answer(&fixture, &request["id"], true);
    waiting.join().expect("thread").expect("applied");
    assert_eq!(
        doc(&fixture).contacts.len(),
        1,
        "added once, on the real run"
    );
}

#[test]
fn agent_has_one_pending_request_at_a_time() {
    let fixture = fixture();
    let first = seeded(&fixture, "Invented One");
    let second = seeded(&fixture, "Invented Two");
    let asked = questions(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(10));
    let waiting = asking(&careful, "delete_contact", json!({ "id": first }));
    let request = question(&asked);
    let busy = call(&careful, "delete_contact", json!({ "id": second })).unwrap_err();
    assert_eq!(busy.code, "AGENT_BUSY");
    answer(&fixture, &request["id"], false);
    assert_eq!(
        waiting.join().expect("thread").unwrap_err().code,
        "AGENT_REFUSED"
    );
    assert_eq!(doc(&fixture).contacts.len(), 2);
}

#[test]
fn agent_lock_drops_the_pending_request() {
    let fixture = fixture();
    let id = seeded(&fixture, "Invented Shop");
    let asked = questions(&fixture);
    let ended = closings(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(30));
    let waiting = asking(&careful, "delete_contact", json!({ "id": id }));
    let request = question(&asked);
    fixture.app.state::<AppState>().agent_gate.shut();
    assert_eq!(
        closed(&ended),
        json!({ "id": request["id"], "outcome": "locked" })
    );
    let dropped = waiting.join().expect("thread").unwrap_err();
    assert_eq!(dropped.code, "AGENT_REFUSED");
    assert!(dropped.message.contains("locked"), "{dropped:?}");
    assert_eq!(doc(&fixture).contacts.len(), 1);
    assert!(
        fixture
            .app
            .state::<AppState>()
            .agent_approvals
            .list()
            .is_empty()
    );
}

#[test]
fn agent_change_unlike_the_allowed_preview_is_put_back() {
    let fixture = fixture();
    write_behind(&fixture);
    let before = flushed(&fixture);
    let run = fixture.dispatcher.batch.run(
        &agent(),
        row("create_contact"),
        &BatchCheck::Same(Change::default()),
        &mut |batch| {
            invoke(
                &fixture,
                "create_contact",
                contact_input("Invented Other"),
                batch,
            )
        },
    );
    assert!(matches!(run, BatchRun::ChangedSince), "{run:?}");
    assert!(
        flushed(&fixture) == before,
        "put back, no history entry, nothing stamped for sync"
    );
}

#[test]
fn agent_change_over_the_size_limit_is_put_back_to_ask() {
    let fixture = fixture();
    write_behind(&fixture);
    let before = flushed(&fixture);
    let state = fixture.app.state::<AppState>();
    let writes = crate::agent_access::AgentWrites::default();
    let ran = crate::agent_access::run_checked(
        state.inner(),
        &writes,
        "helper",
        row("create_contact"),
        crate::agent_access::Check::Size(0),
        |batch| {
            invoke(
                &fixture,
                "create_contact",
                contact_input("Invented Big"),
                batch,
            )
            .map_err(|error| {
                crate::ipc::IpcError::from(format!("{}: {}", error.code, error.message).as_str())
            })
        },
    )
    .expect("ran");
    let crate::agent_access::Ran::Ask(change) = ran else {
        panic!("asks: {ran:?}");
    };
    assert_eq!(change.counts.added, 1);
    assert!(
        flushed(&fixture) == before,
        "put back, no history entry, nothing stamped for sync"
    );
}

#[test]
fn agent_question_carries_no_amounts() {
    let fixture = fixture();
    let id = seeded(&fixture, "Invented Shop");
    let asked = questions(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(10));
    let waiting = asking(&careful, "delete_contact", json!({ "id": id }));
    let request = question(&asked);
    answer(&fixture, &request["id"], false);
    let _ = waiting.join();
    let fields: Vec<&String> = request.as_object().expect("object").keys().collect();
    let expected = [
        "added",
        "agent_id",
        "agent_name",
        "area",
        "changed",
        "command",
        "expires_in_secs",
        "id",
        "more",
        "reason",
        "records",
        "removed",
    ];
    assert_eq!(fields, expected, "no value of the record travels");
    for record in request["records"].as_array().expect("records") {
        let keys: Vec<&String> = record.as_object().expect("record").keys().collect();
        assert_eq!(keys, ["collection", "id", "kind", "title"]);
    }
}

#[test]
fn agent_approval_closed_tells_how_each_request_ended() {
    let fixture = fixture();
    let first = seeded(&fixture, "Invented One");
    let second = seeded(&fixture, "Invented Two");
    let asked = questions(&fixture);
    let ended = closings(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(10));

    let waiting = asking(&careful, "delete_contact", json!({ "id": first }));
    let request = question(&asked);
    answer(&fixture, &request["id"], false);
    let _ = waiting.join();
    assert_eq!(
        closed(&ended),
        json!({ "id": request["id"], "outcome": "refused" })
    );

    let waiting = asking(&careful, "delete_contact", json!({ "id": first }));
    let request = question(&asked);
    answer(&fixture, &request["id"], true);
    waiting.join().expect("thread").expect("applied");
    assert_eq!(
        closed(&ended),
        json!({ "id": request["id"], "outcome": "allowed" })
    );

    let impatient = dispatcher(&fixture, false, Duration::from_millis(200));
    let _ = call(&impatient, "delete_contact", json!({ "id": second }));
    let request = question(&asked);
    assert_eq!(
        closed(&ended),
        json!({ "id": request["id"], "outcome": "timeout" })
    );
    assert!(ended.try_recv().is_err(), "one closing per request");
}

/// The agent hangs up while its change waits: the request is dropped as
/// refused, the window is told, and a later «Разрешить» applies nothing.
#[test]
fn agent_gone_while_asking_drops_the_request() {
    let fixture = fixture();
    let id = seeded(&fixture, "Invented Shop");
    let asked = questions(&fixture);
    let ended = closings(&fixture);
    let careful = dispatcher(&fixture, false, Duration::from_secs(30));
    let _server = AgentServer::start(
        &fixture.socket,
        careful,
        Arc::new(super::AcceptAll),
        super::config(),
    )
    .expect("server");
    let (mut client, welcome) = super::Client::hello(&fixture.socket);
    assert!(welcome.get("ok").is_some(), "{welcome}");
    client.send(&json!({ "id": 1, "command": "delete_contact", "args": { "id": id } }));
    let request = question(&asked);
    drop(client);
    assert_eq!(
        closed(&ended),
        json!({ "id": request["id"], "outcome": "disconnected" })
    );
    let approvals = &fixture.app.state::<AppState>().agent_approvals;
    assert!(approvals.list().is_empty(), "nothing waits any more");
    assert!(
        !approvals.answer(request["id"].as_str().expect("id"), true),
        "a late «Разрешить» finds nothing"
    );
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(doc(&fixture).contacts.len(), 1, "nothing was applied");
}

/// A command that saved at once inside the hold: putting its change back
/// would leave a second change for sync, so the batch keeps it as applied
/// (in the history, for the owner to undo) and the call fails.
#[test]
fn agent_change_saved_at_once_is_kept_not_put_back() {
    let fixture = fixture();
    write_behind(&fixture);
    let state = fixture.app.state::<AppState>();
    let writes = crate::agent_access::AgentWrites::default();
    let ran = crate::agent_access::run_checked(
        state.inner(),
        &writes,
        "helper",
        row("create_contact"),
        crate::agent_access::Check::Size(0),
        |batch| {
            let created = invoke(
                &fixture,
                "create_contact",
                contact_input("Invented Saved"),
                batch,
            );
            let _claim = state
                .vault
                .claim(batch.expect("a write batch"))
                .expect("the batch's hold");
            let mut guard = state.vault.lock().expect("lock");
            guard.as_mut().expect("open").persist_now().expect("saved");
            created.map_err(|error| {
                crate::ipc::IpcError::from(format!("{}: {}", error.code, error.message).as_str())
            })
        },
    );
    let error = ran.expect_err("the call fails");
    let text = format!("{error:?}");
    assert!(text.contains("saved at once"), "{text}");
    let after = doc(&fixture);
    assert_eq!(after.contacts.len(), 1, "kept, not put back");
    assert_eq!(after.agent_changes.len(), 1, "in the history, to undo");
    assert_eq!(
        after.agent_changes[0].result,
        kopek_model::ChangeResult::Applied
    );
}
