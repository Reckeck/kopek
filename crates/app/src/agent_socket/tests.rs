//! The whole path on the mock runtime: a client on the socket, the fake
//! pairing, the table, the gate and real commands through `on_message`.

use std::io::{self, Read, Write};
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use kopek_usecases::service::Session;
use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};
use tauri::{App, Listener, Manager, Webview, WebviewWindow};

use super::dispatch::{CallSlot, Dispatcher};
use super::gate::VaultIdentity;
use super::protocol::{CallError, read_frame, write_frame};
use super::seams::{Admission, AgentAuth, AgentId, AgentRights, Challenge, NoBatch, RefuseAll};
use super::server::{AgentServer, ServerConfig};
use crate::agent_access::Command;
use crate::commands::AppState;

#[path = "approval_tests.rs"]
mod approval;
#[path = "cli_e2e_tests.rs"]
mod cli_e2e;
#[path = "cli_use/mod.rs"]
mod cli_use;
#[path = "journal_tests.rs"]
mod journal;

/// Stands in for `create_transaction_from_template`, an enriching write (it takes the Wry `AppHandle` and so
/// cannot run on the mock runtime): answers whether the background
/// enrichment could start at the moment the command runs.
fn with_stand_in(
    generated: impl Fn(tauri::ipc::Invoke<MockRuntime>) -> bool + Send + Sync + 'static,
) -> impl Fn(tauri::ipc::Invoke<MockRuntime>) -> bool + Send + Sync + 'static {
    move |invoke| {
        if invoke.message.command() == "create_transaction_from_template" {
            invoke.resolver.resolve(crate::agent_socket::may_enrich());
            return true;
        }
        generated(invoke)
    }
}

struct AcceptAll;
impl AgentAuth for AcceptAll {
    fn authenticate(&self, hello: &Value, _challenge: &Challenge) -> Result<Admission, CallError> {
        Ok(Admission::Agent(AgentId(
            hello["agent"].as_str().unwrap_or("agent").into(),
        )))
    }
}

struct AllRights;
impl AgentRights for AllRights {
    fn allows(&self, _agent: &AgentId, _command: &Command) -> bool {
        true
    }
}

struct Fixture {
    dir: tempfile::TempDir,
    app: App<MockRuntime>,
    _window: WebviewWindow<MockRuntime>,
    dispatcher: Arc<Dispatcher<MockRuntime>>,
    socket: std::path::PathBuf,
}

fn identity(vault: &Session) -> VaultIdentity {
    VaultIdentity {
        id: vault.doc.id.clone(),
        path: vault.path.clone(),
    }
}

fn fixture() -> Fixture {
    let dir = tempfile::tempdir().expect("temp dir");
    let vault = Session::create_with(dir.path().join("agent.wallet"), None).expect("vault");
    fixture_for(
        dir,
        vault,
        with_stand_in(tauri::generate_handler![
            crate::commands::contacts::list_contacts,
            crate::commands::contacts::create_contact,
            crate::commands::contacts::delete_contact,
        ]),
    )
}

/// The app on the mock runtime with `vault` open and `handler` as its commands.
fn fixture_for(
    dir: tempfile::TempDir,
    vault: Session,
    handler: impl Fn(tauri::ipc::Invoke<MockRuntime>) -> bool + Send + Sync + 'static,
) -> Fixture {
    let state = AppState::new();
    state.agent_gate.open(identity(&vault));
    *state.vault.lock().expect("lock") = Some(vault);
    let app = mock_builder()
        .manage(state)
        .invoke_handler(handler)
        .build(mock_context(noop_assets()))
        .expect("mock app");
    let window = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .expect("window");
    let webview: Webview<MockRuntime> = window.as_ref().clone();
    let dispatcher = Arc::new(Dispatcher {
        webview,
        invoke_key: app.invoke_key().to_owned(),
        gate: Arc::clone(&app.state::<AppState>().agent_gate),
        rights: Arc::new(AllRights),
        batch: Arc::new(super::seams::VaultBatch {
            app: app.handle().clone(),
            writes: Default::default(),
        }),
        call_timeout: Duration::from_secs(10),
        approvals: Arc::clone(&app.state::<AppState>().agent_approvals),
        ask_timeout: Duration::from_secs(10),
    });
    let socket_dir = dir.path().join("kopek-dev");
    super::place::prepare_dir(&socket_dir).expect("socket dir");
    let socket = super::place::socket_path(&socket_dir, std::process::id());
    Fixture {
        dir,
        app,
        _window: window,
        dispatcher,
        socket,
    }
}

fn config() -> ServerConfig {
    ServerConfig {
        read_timeout: Duration::from_secs(5),
        ..ServerConfig::default()
    }
}

impl Fixture {
    fn serve(&self, auth: Arc<dyn AgentAuth>, config: ServerConfig) -> AgentServer {
        AgentServer::start(&self.socket, Arc::clone(&self.dispatcher), auth, config)
            .expect("server")
    }
}

struct Client(UnixStream);

impl Client {
    fn connect(path: &Path) -> Self {
        let stream = UnixStream::connect(path).expect("connect");
        stream
            .set_read_timeout(Some(Duration::from_secs(15)))
            .unwrap();
        Self(stream)
    }

    fn send(&mut self, value: &Value) {
        write_frame(&mut self.0, &serde_json::to_vec(value).unwrap()).unwrap();
    }

    fn receive(&mut self) -> io::Result<Value> {
        match read_frame(&mut self.0, u32::MAX) {
            Ok(body) => Ok(serde_json::from_slice(&body).unwrap()),
            Err(_) => Err(io::ErrorKind::UnexpectedEof.into()),
        }
    }

    /// The challenge, then the hello; a refusal of the challenge is the answer.
    fn hello(path: &Path) -> (Self, Value) {
        let mut client = Self::connect(path);
        let challenge = client.receive().expect("challenge");
        if challenge.get("error").is_some() {
            return (client, challenge);
        }
        client.send(&json!({ "op": "hello", "agent": "helper" }));
        let welcome = client.receive().expect("welcome");
        (client, welcome)
    }

    fn call(&mut self, id: u64, command: &str, args: Value) -> Value {
        self.send(&json!({ "id": id, "command": command, "args": args }));
        let answer = self.receive().expect("answer");
        assert_eq!(answer["id"], json!(id));
        answer
    }
}

fn contact_input(name: &str) -> Value {
    json!({ "input": { "name": name, "kind": "company", "note": "", "accounts": [] } })
}

#[test]
fn a_read_and_a_write_round_trip_through_the_socket() {
    let fixture = fixture();
    let changed = Arc::new(Mutex::new(vec![]));
    let seen = Arc::clone(&changed);
    fixture.app.listen("agent-changed", move |event| {
        seen.lock().unwrap().push(event.payload().to_owned());
    });
    let _server = fixture.serve(Arc::new(AcceptAll), config());

    let (mut client, welcome) = Client::hello(&fixture.socket);
    let vault_id = fixture
        .app
        .state::<AppState>()
        .agent_gate
        .open_vault()
        .unwrap()
        .id;
    assert_eq!(
        welcome["ok"],
        json!({ "agent": "helper", "vault": vault_id })
    );

    let created = client.call(1, "create_contact", contact_input("Shop"));
    assert_eq!(created["ok"]["name"], "Shop", "{created}");
    let listed = client.call(2, "list_contacts", json!({}));
    assert_eq!(listed["ok"][0]["id"], created["ok"]["id"]);

    // The write landed in the window's state and the window was told.
    let state = fixture.app.state::<AppState>();
    assert_eq!(
        state
            .vault
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .doc
            .contacts
            .len(),
        1
    );
    let events = changed.lock().unwrap();
    assert_eq!(events.len(), 1, "one write, one event: {events:?}");
    let payload: Value = serde_json::from_str(&events[0]).unwrap();
    assert_eq!(
        payload,
        json!({
            "command": "create_contact",
            "area": "contacts",
            "changed": 1,
            "added": 1,
            "updated": 0,
            "removed": 0
        }),
        "the event carries the batch's counts"
    );
}

#[test]
fn errors_keep_codes_and_bad_requests_keep_the_connection() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(AcceptAll), config());
    let (mut client, _) = Client::hello(&fixture.socket);
    let code = |answer: &Value| answer["error"]["code"].as_str().unwrap().to_owned();

    assert_eq!(
        code(&client.call(1, "no_such_command", json!({}))),
        "UNKNOWN_COMMAND"
    );
    assert_eq!(
        code(&client.call(2, "plugin:fs|read_file", json!({}))),
        "AGENT_CLOSED"
    );
    assert_eq!(
        code(&client.call(3, "change_password", json!({}))),
        "AGENT_CLOSED"
    );
    assert_eq!(
        code(&client.call(4, "create_contact", json!({ "inputs": {} }))),
        "BAD_ARGS"
    );
    // In the table but not registered in this app: Tauri's "not found".
    assert_eq!(code(&client.call(5, "list_stores", json!({}))), "UNKNOWN");
    // A broken request answers and the connection goes on.
    client.send(&json!({ "id": 6, "command": 7 }));
    assert_eq!(code(&client.receive().unwrap()), "BAD_REQUEST");
    let listed = client.call(7, "list_contacts", json!({}));
    assert_eq!(listed["ok"], json!([]));
    // Nothing above wrote anything.
    let state = fixture.app.state::<AppState>();
    assert!(
        state
            .vault
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .doc
            .contacts
            .is_empty()
    );
}

/// Reads in Contacts only: what `{"op":"commands"}` lists.
struct ContactsReader;
impl AgentRights for ContactsReader {
    fn allows(&self, _agent: &AgentId, command: &Command) -> bool {
        command.area == crate::agent_access::Area::Contacts
            && command.access == crate::agent_access::Access::Read
    }
}

#[test]
fn the_commands_op_lists_what_the_agent_may_call_now() {
    let fixture = fixture();
    let dispatcher = Arc::new(Dispatcher {
        rights: Arc::new(ContactsReader),
        webview: fixture.dispatcher.webview.clone(),
        invoke_key: fixture.dispatcher.invoke_key.clone(),
        gate: Arc::clone(&fixture.dispatcher.gate),
        batch: Arc::clone(&fixture.dispatcher.batch),
        call_timeout: fixture.dispatcher.call_timeout,
        approvals: Arc::clone(&fixture.dispatcher.approvals),
        ask_timeout: fixture.dispatcher.ask_timeout,
    });
    let _server = AgentServer::start(&fixture.socket, dispatcher, Arc::new(AcceptAll), config())
        .expect("server");
    let (mut client, _) = Client::hello(&fixture.socket);
    client.send(&json!({ "id": 1, "op": "commands" }));
    let answer = client.receive().unwrap();
    assert_eq!(answer["id"], json!(1));
    let listed = answer["ok"]["commands"].as_array().expect("commands");
    let names: Vec<&str> = listed
        .iter()
        .filter_map(|row| row["name"].as_str())
        .collect();
    assert!(names.contains(&"list_contacts"), "{names:?}");
    assert!(!names.contains(&"create_contact"), "no write right");
    assert!(!names.contains(&"change_password"), "closed rows never");
    let row = listed
        .iter()
        .find(|row| row["name"] == "list_contacts")
        .unwrap();
    assert_eq!(row["area"], "contacts");
    assert_eq!(row["access"], "read");
    assert_eq!(
        answer["ok"]["areas"],
        json!({ "read": ["contacts"], "write": [] })
    );
    // An unknown op is a bad request and the connection goes on.
    client.send(&json!({ "id": 2, "op": "dance" }));
    assert_eq!(client.receive().unwrap()["error"]["code"], "BAD_REQUEST");
    let listed = client.call(3, "list_contacts", json!({}));
    assert_eq!(listed["ok"], json!([]));
}

#[test]
fn an_unpaired_agent_is_refused_at_the_hello() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(RefuseAll), config());
    let (mut client, welcome) = Client::hello(&fixture.socket);
    assert_eq!(welcome["error"]["code"], "AGENT_UNKNOWN");
    assert!(client.receive().is_err(), "the connection is closed");
}

#[test]
fn another_os_user_is_dropped_without_an_answer() {
    let fixture = fixture();
    let _server = fixture.serve(
        Arc::new(AcceptAll),
        ServerConfig {
            peer_uid: |_stream| Ok(super::peer::own_uid().wrapping_add(1)),
            ..config()
        },
    );
    let mut client = Client::connect(&fixture.socket);
    assert!(client.receive().is_err());
}

#[test]
fn a_frame_over_the_limit_closes_the_connection() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(AcceptAll), config());
    let (mut client, _) = Client::hello(&fixture.socket);
    client.0.write_all(&u32::MAX.to_be_bytes()).unwrap();
    let answer = client.receive().unwrap();
    assert_eq!(answer["error"]["code"], "BAD_REQUEST");
    assert!(client.receive().is_err());
}

/// The call is over before its answer is sent: an agent that asks the next thing at once must
/// not be told that the last one still runs.
#[test]
fn the_next_call_right_after_an_answer_is_never_busy() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(AcceptAll), config());
    let (mut client, _) = Client::hello(&fixture.socket);
    for id in 1..=3000 {
        let answer = client.call(id, "list_contacts", json!({}));
        assert_eq!(answer["ok"], json!([]), "call {id}: {answer}");
    }
}

#[test]
fn a_fifth_connection_is_turned_away() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(AcceptAll), config());
    let clients: Vec<_> = (0..4).map(|_| Client::hello(&fixture.socket).0).collect();
    let mut fifth = Client::connect(&fixture.socket);
    let busy = fifth.receive().unwrap();
    assert_eq!(busy["error"]["code"], "AGENT_BUSY");
    assert!(fifth.receive().is_err());
    drop(clients);
}

#[test]
fn a_lock_drops_the_connections_and_a_swap_refuses_the_old_binding() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(AcceptAll), config());
    let (mut client, _) = Client::hello(&fixture.socket);
    let gate = Arc::clone(&fixture.dispatcher.gate);
    let old = gate.bind().unwrap();

    gate.shut();
    fixture.app.state::<AppState>().drop_session();
    // Dropped at once: the read ends instead of waiting for a frame.
    let mut byte = [0u8; 1];
    assert!(matches!(client.0.read(&mut byte), Ok(0) | Err(_)));
    // A new connection while locked is told so.
    let (_locked, welcome) = Client::hello(&fixture.socket);
    assert_eq!(welcome["error"]["code"], "REQUIRES_UNLOCK");

    // Another vault opens: the old binding never reaches it.
    let other = Session::create_with(fixture.dir.path().join("other.wallet"), None).unwrap();
    gate.open(identity(&other));
    *fixture.app.state::<AppState>().vault.lock().unwrap() = Some(other);
    let agent = AgentId("helper".into());
    let refused = fixture
        .dispatcher
        .dispatch(
            &agent,
            &old,
            &mut CallSlot::default(),
            "list_contacts",
            json!({}),
        )
        .unwrap_err();
    assert_eq!(refused.code, "AGENT_VAULT_CHANGED");
    let (mut fresh, welcome) = Client::hello(&fixture.socket);
    assert!(welcome["ok"].is_object());
    assert_eq!(fresh.call(1, "list_contacts", json!({}))["ok"], json!([]));
}

#[test]
fn an_agent_enriching_write_starts_no_enrichment() {
    let fixture = fixture();
    let _server = fixture.serve(Arc::new(AcceptAll), config());
    let (mut client, _) = Client::hello(&fixture.socket);
    let before = super::enrichment::skipped();
    let answer = client.call(1, "create_transaction_from_template", json!({}));
    assert_eq!(
        answer["ok"],
        json!(false),
        "enrichment was off during the call"
    );
    assert!(super::enrichment::skipped() > before);
}

#[test]
fn an_unanswered_call_times_out_and_releases_the_gate() {
    let fixture = fixture();
    let dispatcher = Dispatcher {
        webview: fixture.dispatcher.webview.clone(),
        invoke_key: "wrong".into(),
        gate: Arc::clone(&fixture.dispatcher.gate),
        rights: Arc::new(AllRights),
        batch: Arc::new(NoBatch),
        call_timeout: Duration::from_secs(2),
        approvals: Arc::clone(&fixture.dispatcher.approvals),
        ask_timeout: Duration::from_secs(2),
    };
    let binding = dispatcher.gate.bind().unwrap();
    let agent = AgentId("helper".into());
    let mut slot = CallSlot::default();
    let refused = dispatcher
        .dispatch(&agent, &binding, &mut slot, "list_contacts", json!({}))
        .unwrap_err();
    assert!(
        ["AGENT_TIMEOUT", "UNKNOWN"].contains(&refused.code.as_str()),
        "{refused:?}"
    );
    // The ticket went with the dropped responder: the lock does not hang.
    let gate = Arc::clone(&dispatcher.gate);
    let shut = std::thread::spawn(move || gate.shut());
    std::thread::sleep(Duration::from_millis(500));
    assert!(shut.is_finished());
}

#[test]
fn stopping_the_server_removes_its_socket() {
    let fixture = fixture();
    let server = fixture.serve(Arc::new(AcceptAll), config());
    assert!(fixture.socket.exists());
    server.stop();
    assert!(!fixture.socket.exists());
    assert!(UnixStream::connect(&fixture.socket).is_err());
}

#[test]
fn a_connection_has_one_call_in_flight() {
    let fixture = fixture();
    let gate = Arc::clone(&fixture.dispatcher.gate);
    let binding = gate.bind().unwrap();
    let (mut slot, still_running) = CallSlot::running(gate.enter(&binding).unwrap());
    let agent = AgentId("helper".into());
    let busy = fixture
        .dispatcher
        .dispatch(&agent, &binding, &mut slot, "list_contacts", json!({}))
        .unwrap_err();
    assert_eq!(busy.code, "AGENT_BUSY");
    drop(still_running);
    let listed = fixture
        .dispatcher
        .dispatch(&agent, &binding, &mut slot, "list_contacts", json!({}))
        .unwrap();
    assert_eq!(listed, json!([]));
}

mod pairing_through_the_socket {
    use std::time::Instant;

    use kopek_usecases::usecases::agent::pairing;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    use super::*;
    use crate::agent_socket::auth::{VaultAuth, hex, signed_message};

    const DEVICE: &str = "device-a";

    fn first_frame(client: &mut Client) -> Value {
        client.receive().expect("challenge")
    }

    fn challenge_of(frame: &Value) -> Challenge {
        let text = frame["ok"]["challenge"].as_str().expect("challenge hex");
        let mut nonce = [0u8; 32];
        for (index, byte) in nonce.iter_mut().enumerate() {
            *byte = u8::from_str_radix(&text[index * 2..index * 2 + 2], 16).unwrap();
        }
        Challenge {
            nonce,
            vault_id: frame["ok"]["vault"].as_str().unwrap().into(),
            socket_path: frame["ok"]["socket"].as_str().unwrap().into(),
            peer: pairing::Requester::default(),
        }
    }

    fn pair_request(path: &Path, key: &Ed25519KeyPair) -> Value {
        let mut client = Client::connect(path);
        first_frame(&mut client);
        client.send(&json!({
            "op": "pair",
            "name": "helper",
            "public_key": hex(key.public_key().as_ref()),
        }));
        client.receive().expect("pair answer")
    }

    fn signed_hello(path: &Path, key: &Ed25519KeyPair, agent: &str) -> (Value, Value) {
        let mut client = Client::connect(path);
        let frame = first_frame(&mut client);
        let signature = key.sign(&signed_message(&challenge_of(&frame)));
        let hello = json!({ "op": "hello", "agent": agent, "signature": hex(signature.as_ref()) });
        client.send(&hello);
        (hello, client.receive().expect("welcome"))
    }

    #[test]
    fn agent_pairs_in_the_window_then_proves_its_key_and_a_replay_fails() {
        let fixture = fixture();
        let auth = Arc::new(VaultAuth {
            app: fixture.app.handle().clone(),
            device_id: DEVICE.into(),
        });
        let _server = fixture.serve(auth, config());
        let key = Ed25519KeyPair::from_seed_unchecked(&[3; 32]).unwrap();

        // Outside «Подключить агента» a pair hello is refused.
        let refused = pair_request(&fixture.socket, &key);
        assert_eq!(
            refused["error"]["code"], "AGENT_PAIRING_CLOSED",
            "{refused}"
        );

        crate::commands::agents::open_window(fixture.app.handle(), Instant::now());
        let answer = pair_request(&fixture.socket, &key);
        let code = answer["ok"]["pairing"]["code"]
            .as_str()
            .expect("code")
            .to_owned();
        assert!(answer["ok"]["pairing"]["expires_in"].as_u64().unwrap() > 0);
        let waiting = crate::commands::agents::pending_request(fixture.app.handle()).unwrap();
        assert_eq!(
            waiting.process.pid,
            Some(std::process::id()),
            "the requester's pid from SO_PEERCRED"
        );
        let own_exe = std::env::current_exe().unwrap();
        assert_eq!(
            waiting.process.exe,
            own_exe.file_name().unwrap().to_string_lossy(),
            "the requester's executable"
        );
        // A second request while one waits is refused.
        let other = Ed25519KeyPair::from_seed_unchecked(&[4; 32]).unwrap();
        assert_eq!(
            pair_request(&fixture.socket, &other)["error"]["code"],
            "AGENT_PAIRING_BUSY"
        );
        // Not paired yet: the hello is refused.
        let (_, early) = signed_hello(&fixture.socket, &key, "agent-x");
        assert_eq!(early["error"]["code"], "AGENT_UNKNOWN");

        let request =
            crate::commands::agents::take_confirmed(fixture.app.handle(), &code).expect("confirm");
        let agent = {
            let state = fixture.app.state::<AppState>();
            let mut guard = state.vault.lock().unwrap();
            pairing::add_agent(
                guard.as_mut().unwrap(),
                DEVICE,
                &request,
                chrono::Utc::now(),
            )
            .unwrap()
        };

        let (hello, welcome) = signed_hello(&fixture.socket, &key, &agent.id);
        assert_eq!(welcome["ok"]["agent"], json!(agent.id), "{welcome}");
        // The same signed hello on a new connection (a new challenge) fails.
        let mut replay = Client::connect(&fixture.socket);
        first_frame(&mut replay);
        replay.send(&hello);
        assert_eq!(replay.receive().unwrap()["error"]["code"], "AGENT_UNKNOWN");
        // Another key under the agent's id fails.
        let (_, stolen) = signed_hello(&fixture.socket, &other, &agent.id);
        assert_eq!(stolen["error"]["code"], "AGENT_UNKNOWN");

        // Revoked: refused.
        {
            let state = fixture.app.state::<AppState>();
            let mut guard = state.vault.lock().unwrap();
            pairing::revoke_agent(
                guard.as_mut().unwrap(),
                DEVICE,
                &agent.id,
                chrono::Utc::now(),
            )
            .unwrap();
        }
        let (_, revoked) = signed_hello(&fixture.socket, &key, &agent.id);
        assert_eq!(revoked["error"]["code"], "AGENT_UNKNOWN");
    }

    fn refusals_of_hello(fixture: &Fixture) -> Vec<kopek_model::AgentCallLine> {
        let state = fixture.app.state::<AppState>();
        let guard = state.vault.lock().unwrap();
        guard
            .as_ref()
            .unwrap()
            .doc
            .agent_calls
            .iter()
            .filter(|line| line.command == "hello")
            .cloned()
            .collect()
    }

    #[test]
    fn failed_hellos_are_journaled_as_an_unknown_agent_folded_and_keyed_safely() {
        let fixture = fixture();
        let auth = Arc::new(VaultAuth {
            app: fixture.app.handle().clone(),
            device_id: DEVICE.into(),
        });
        let _server = fixture.serve(auth, config());
        let key = Ed25519KeyPair::from_seed_unchecked(&[3; 32]).unwrap();
        let thief = Ed25519KeyPair::from_seed_unchecked(&[5; 32]).unwrap();
        let agent = {
            let state = fixture.app.state::<AppState>();
            let mut guard = state.vault.lock().unwrap();
            let request = pairing::PairingRequest {
                name: "helper".into(),
                public_key: hex(key.public_key().as_ref()),
                code: "000000".into(),
                process: pairing::Requester::default(),
            };
            pairing::add_agent(
                guard.as_mut().unwrap(),
                DEVICE,
                &request,
                chrono::Utc::now(),
            )
            .unwrap()
        };
        // A wrong key under a paired agent's id, three times: one folded line.
        for _ in 0..3 {
            let (_, refused) = signed_hello(&fixture.socket, &thief, &agent.id);
            assert_eq!(refused["error"]["code"], "AGENT_UNKNOWN");
        }
        // An id nobody has: never stored as given.
        let (_, refused) = signed_hello(&fixture.socket, &thief, "agent-\u{202E}evil");
        assert_eq!(refused["error"]["code"], "AGENT_UNKNOWN");
        // An unknown key: a short fingerprint of it.
        let mut client = Client::connect(&fixture.socket);
        let frame = first_frame(&mut client);
        let signature = thief.sign(&signed_message(&challenge_of(&frame)));
        client.send(&json!({
            "op": "hello",
            "public_key": hex(thief.public_key().as_ref()),
            "signature": hex(signature.as_ref()),
        }));
        assert_eq!(client.receive().unwrap()["error"]["code"], "AGENT_UNKNOWN");

        let lines = refusals_of_hello(&fixture);
        assert!(
            lines
                .iter()
                .all(|line| line.kind == kopek_model::CallKind::Refused
                    && line.code == "AGENT_UNKNOWN"
                    && line.area == "Security")
        );
        let of_agent = lines
            .iter()
            .find(|line| line.agent == agent.id)
            .expect("by id");
        assert_eq!(of_agent.count, 3, "folded");
        assert!(
            lines.iter().any(|line| line.agent == "unknown"),
            "{lines:?}"
        );
        let fingerprint = format!("key:{}", &hex(thief.public_key().as_ref())[..16]);
        assert!(
            lines.iter().any(|line| line.agent == fingerprint),
            "{lines:?}"
        );
        assert!(lines.iter().all(|line| !line.agent.contains("evil")));
        assert_eq!(lines.len(), 3);
    }
}

mod limits {
    use std::time::Instant;

    use super::*;
    use crate::agent_socket::server::HELLO_TIMEOUT;

    fn quick() -> ServerConfig {
        ServerConfig {
            read_timeout: Duration::from_secs(1),
            hello_timeout: Duration::from_millis(700),
            ..config()
        }
    }

    /// Sends `header` then one byte every 200 ms from another thread, for 4 s.
    fn trickle(stream: &UnixStream, header: u32) -> std::thread::JoinHandle<()> {
        let mut writer = stream.try_clone().unwrap();
        writer.write_all(&header.to_be_bytes()).unwrap();
        std::thread::spawn(move || {
            for _ in 0..20 {
                std::thread::sleep(Duration::from_millis(200));
                if writer.write_all(b" ").is_err() {
                    return;
                }
            }
        })
    }

    fn closed_within(client: &mut Client, limit: Duration) {
        let started = Instant::now();
        let mut byte = [0u8; 1];
        loop {
            match client.0.read(&mut byte) {
                Ok(0) | Err(_) => break,
                Ok(_) => {}
            }
        }
        assert!(
            started.elapsed() < limit,
            "closed after {:?}",
            started.elapsed()
        );
    }

    #[test]
    fn the_hello_has_one_deadline_however_slowly_it_trickles() {
        assert!(HELLO_TIMEOUT <= Duration::from_secs(5));
        let fixture = fixture();
        let _server = fixture.serve(Arc::new(AcceptAll), quick());
        let mut client = Client::connect(&fixture.socket);
        client.receive().expect("challenge");
        let writer = trickle(&client.0, 400);
        closed_within(&mut client, Duration::from_millis(2500));
        writer.join().unwrap();
    }

    #[test]
    fn a_frame_after_the_hello_has_one_deadline_not_one_per_read() {
        let fixture = fixture();
        let _server = fixture.serve(Arc::new(AcceptAll), quick());
        let (mut client, welcome) = Client::hello(&fixture.socket);
        assert!(welcome["ok"].is_object());
        let writer = trickle(&client.0, 400);
        closed_within(&mut client, Duration::from_millis(2500));
        writer.join().unwrap();
    }

    #[test]
    fn connections_that_never_say_hello_cannot_take_the_agents_slots() {
        let fixture = fixture();
        let _server = fixture.serve(Arc::new(AcceptAll), quick());
        let hello = || {
            let (client, welcome) = Client::hello(&fixture.socket);
            assert!(welcome["ok"].is_object(), "{welcome}");
            client
        };
        let mut agents = vec![hello(), hello()];
        let mut silent: Vec<Client> = Vec::new();
        for _ in 0..2 {
            let mut client = Client::connect(&fixture.socket);
            client.receive().expect("challenge");
            silent.push(client);
        }
        let mut third = Client::connect(&fixture.socket);
        assert_eq!(
            third.receive().unwrap()["error"]["code"],
            "AGENT_BUSY",
            "no more than two wait for their hello"
        );
        for client in &mut silent {
            closed_within(client, Duration::from_millis(2000));
        }
        std::thread::sleep(Duration::from_millis(100));
        agents.push(hello());
        agents.push(hello());
        let (_fifth, busy) = Client::hello(&fixture.socket);
        assert_eq!(busy["error"]["code"], "AGENT_BUSY", "four agents at most");
        drop(agents);
    }

    #[test]
    fn restarting_the_server_leaves_no_shut_listener_behind() {
        let fixture = fixture();
        let gate = Arc::clone(&fixture.dispatcher.gate);
        let before = gate.shut_listeners();
        for _ in 0..3 {
            let server = fixture.serve(Arc::new(AcceptAll), config());
            assert_eq!(gate.shut_listeners(), before + 1);
            server.stop();
        }
        drop(fixture.serve(Arc::new(AcceptAll), config()));
        assert_eq!(gate.shut_listeners(), before);
    }
}
