//! The batch around real commands called the way the socket will call them
//! (`Webview::on_message` from another thread, mock runtime), and the guard
//! that a command changes only the collections its row declares.

use std::sync::mpsc;
use std::time::Duration;

use kopek_model::{ChangeResult, VaultDoc};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::agent::{Collection, changed_fields, journal};
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponse};
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};
use tauri::webview::InvokeRequest;
use tauri::{App, Manager, Webview, WebviewWindow};

use super::{AgentWrites, COMMANDS, find, run_as_agent};
use crate::commands::AppState;
use crate::ipc::IpcError;

/// Fail when `command` changed a field of the document its row does not declare.
pub(crate) fn assert_touches(command: &str, before: &VaultDoc, after: &VaultDoc) {
    let row = find(command).expect("a row");
    let changed = changed_fields(before, after).expect("diff");
    for field in &changed {
        let collection = Collection::from_field(field)
            .unwrap_or_else(|| panic!("{command} changed {field}, which no row can declare"));
        assert!(
            row.touches.contains(&collection),
            "{command} changed {field}; add {collection:?} to its row's touches"
        );
    }
}

fn app_with_vault(dir: &std::path::Path) -> (App<MockRuntime>, WebviewWindow<MockRuntime>) {
    let state = AppState::new();
    let vault = Session::create_with(dir.join("agent.wallet"), None).expect("vault");
    *state.vault.lock().expect("lock") = Some(vault);
    let app = mock_builder()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            crate::commands::contacts::create_contact,
            crate::commands::contacts::delete_contact,
            crate::commands::stores::create_store,
            crate::commands::stores::archive_store,
            crate::commands::categories::archive_category,
            crate::commands::portfolio::set_manual_price,
            crate::commands::planning::delete_budget,
        ])
        .build(mock_context(noop_assets()))
        .expect("mock app");
    let window = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .expect("window");
    (app, window)
}

/// One call through the window's entry, as the socket thread makes it, in
/// agent batch `batch` (its header) when given.
fn invoke(
    webview: &Webview<MockRuntime>,
    key: &str,
    command: &str,
    args: Value,
    batch: Option<u64>,
) -> Result<Value, IpcError> {
    let (sender, receiver) = mpsc::sync_channel(1);
    let mut headers = tauri::http::HeaderMap::new();
    if let Some(id) = batch {
        headers.insert(
            crate::vault_mutex::AGENT_BATCH_HEADER,
            tauri::http::HeaderValue::from(id),
        );
    }
    webview.clone().on_message(
        InvokeRequest {
            cmd: command.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "tauri://localhost".parse().expect("a url"),
            body: InvokeBody::Json(args),
            headers,
            invoke_key: key.into(),
        },
        Box::new(move |_webview, _command, response, _callback, _error| {
            let _ = sender.send(response);
        }),
    );
    match receiver
        .recv_timeout(Duration::from_secs(10))
        .expect("an answer")
    {
        InvokeResponse::Ok(body) => Ok(body.deserialize::<Value>().expect("json")),
        InvokeResponse::Err(error) => Err(IpcError::from(error.0.as_str().unwrap_or("UNKNOWN: ?"))),
    }
}

struct Harness {
    app: App<MockRuntime>,
    window: WebviewWindow<MockRuntime>,
    writes: AgentWrites,
    _dir: tempfile::TempDir,
}

impl Harness {
    fn new() -> Self {
        let dir = tempfile::tempdir().expect("dir");
        let (app, window) = app_with_vault(dir.path());
        Self {
            app,
            window,
            writes: AgentWrites::default(),
            _dir: dir,
        }
    }

    fn doc(&self) -> VaultDoc {
        let state = self.app.state::<AppState>();
        let guard = state.vault.lock().expect("lock");
        guard.as_ref().expect("open").doc.clone()
    }

    /// Run `command` as agent `agent-1` and check its row's touches.
    fn agent(
        &self,
        command: &str,
        args: Value,
    ) -> Result<
        (
            Value,
            Option<kopek_usecases::usecases::agent::ChangeSummary>,
        ),
        IpcError,
    > {
        let before = self.doc();
        let state = self.app.state::<AppState>();
        let webview: &Webview<MockRuntime> = self.window.as_ref();
        let key = self.app.invoke_key().to_owned();
        let row = find(command).expect("row");
        let outcome = run_as_agent(state.inner(), &self.writes, "agent-1", row, |batch| {
            invoke(webview, &key, command, args, batch)
        });
        assert_touches(command, &before, &self.doc());
        outcome
    }
}

#[test]
fn every_open_write_row_declares_what_it_touches() {
    let caches_only = ["ensure_fx", "get_supported_currencies", "refresh_all"];
    for row in COMMANDS {
        if row.closed.is_none() && row.access == super::Access::Write {
            assert!(
                !row.touches.is_empty() || caches_only.contains(&row.name),
                "{}: no touches",
                row.name
            );
        } else {
            assert!(
                row.touches.is_empty(),
                "{}: a read or closed row with touches",
                row.name
            );
        }
    }
}

#[test]
fn an_agent_write_through_the_window_entry_is_one_journaled_batch() {
    let harness = Harness::new();
    let (created, summary) = harness
        .agent(
            "create_contact",
            json!({ "input": { "name": "Invented Shop", "kind": "company", "note": "", "accounts": [] } }),
        )
        .expect("created");
    let summary = summary.expect("a write has a summary");
    assert_eq!(summary.result, ChangeResult::Applied);
    assert_eq!(summary.counts.added, 1);
    let id = created["id"].as_str().expect("id");
    let doc = harness.doc();
    let mark = kopek_usecases::usecases::agent::changed_by_agent(&doc, Collection::Contacts, id)
        .expect("marked");
    assert_eq!(mark.agent, "agent-1");
    assert_eq!(journal(&doc)[0].command, "create_contact");
}

#[test]
fn a_failing_command_keeps_its_error_and_is_journaled_as_rolled_back() {
    let harness = Harness::new();
    let error = harness
        .agent("delete_contact", json!({ "id": "nope" }))
        .expect_err("no such contact");
    assert!(!error.code().is_empty());
    assert_eq!(journal(&harness.doc())[0].result, ChangeResult::RolledBack);
    harness
        .agent("delete_budget", json!({ "id": "nope" }))
        .expect_err("no such budget");
}

#[test]
fn accounts_create_and_bulk_archive_stay_inside_their_row() {
    let harness = Harness::new();
    let (store, _) = harness
        .agent(
            "create_store",
            json!({ "input": { "name": "Invented Bank", "kind": "bank", "color": "#123456", "note": "" } }),
        )
        .expect("created");
    let (_, summary) = harness
        .agent(
            "archive_store",
            json!({ "id": store["id"], "archived": true }),
        )
        .expect("archived");
    assert!(summary.expect("summary").counts.changed >= 1);
}

#[test]
fn deleting_a_contact_is_one_removed_record() {
    let harness = Harness::new();
    let (created, _) = harness
        .agent(
            "create_contact",
            json!({ "input": { "name": "Invented", "kind": "person", "note": "", "accounts": [] } }),
        )
        .expect("created");
    let (_, summary) = harness
        .agent("delete_contact", json!({ "id": created["id"] }))
        .expect("deleted");
    assert_eq!(summary.expect("summary").counts.removed, 1);
}

#[test]
fn archiving_a_category_stays_inside_its_row_and_a_refused_price_rolls_back() {
    let harness = Harness::new();
    if let Some(category) = harness
        .doc()
        .categories
        .first()
        .map(|category| category.key.clone())
    {
        harness
            .agent(
                "archive_category",
                json!({ "key": category, "archived": true }),
            )
            .expect("archived");
    }
    harness
        .agent(
            "set_manual_price",
            json!({ "input": { "asset_key": "property:invented-flat", "unit_price": "100000", "currency": "USD" } }),
        )
        .expect_err("a hand-set price needs a property wallet");
    assert_eq!(journal(&harness.doc())[0].result, ChangeResult::RolledBack);
}

/// Words in a handler's body that reach the vault outside the agent hold: a
/// spawned task or thread, the state found again by type, the main thread,
/// a runtime blocked on, the writer flushed and waited for.
const OUTSIDE_THE_HOLD: &[&str] = &[
    "spawn",
    ".state::<",
    "try_state",
    "run_on_main_thread",
    "block_on",
    "flush_now",
];

/// Each command handler under `src/commands`: its name, whether `#[ipc(` is
/// on it, and its text (signature and body up to the closing `}` at the
/// start of a line).
fn handlers() -> std::collections::BTreeMap<String, (bool, String)> {
    fn collect(dir: &std::path::Path, files: &mut Vec<std::path::PathBuf>) {
        for entry in std::fs::read_dir(dir).expect("read a directory") {
            let path = entry.expect("an entry").path();
            if path.is_dir() {
                collect(&path, files);
            } else if path.extension().is_some_and(|extension| extension == "rs") {
                files.push(path);
            }
        }
    }
    let mut files = Vec::new();
    collect(
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/commands"),
        &mut files,
    );
    let mut handlers = std::collections::BTreeMap::new();
    for file in files {
        let source = std::fs::read_to_string(&file).expect("read a command file");
        let mut current: Option<(String, bool, String)> = None;
        let mut previous = "";
        for line in source.lines() {
            let declared = line
                .strip_prefix("pub async fn ")
                .or_else(|| line.strip_prefix("pub fn "));
            if let Some(rest) = declared {
                let name = rest.split('(').next().unwrap_or_default().to_string();
                current = Some((name, previous.starts_with("#[ipc("), String::new()));
            }
            if let Some((_, _, text)) = current.as_mut() {
                text.push_str(line);
                text.push('\n');
            }
            if line.starts_with('}')
                && let Some((name, ipc, text)) = current.take()
            {
                handlers.insert(name, (ipc, text));
            }
            previous = line;
        }
    }
    handlers
}

/// Whether `name`'s handler runs its vault work inside the agent hold, or why not.
fn outside_the_hold(
    handlers: &std::collections::BTreeMap<String, (bool, String)>,
    name: &str,
) -> Option<String> {
    let Some((ipc, text)) = handlers.get(name) else {
        return Some("no handler found under src/commands".into());
    };
    if !ipc && !text.contains("State<'_, AppState>") {
        return Some("takes no `State<'_, AppState>` (the claim is made there)".into());
    }
    OUTSIDE_THE_HOLD
        .iter()
        .find(|word| text.contains(*word))
        .map(|word| format!("its body has `{word}`"))
}

/// The agent hold covers a command only when the command's own task claims
/// it (`crate::commands::State`, or `#[ipc]` whose `ipc::run` carries the
/// claim into its blocking step). An open write row whose handler reaches the
/// vault another way would wait for the hold, or write outside the batch:
/// such rows are closed with "writes outside the agent batch path".
#[test]
fn every_open_write_row_runs_inside_the_agent_hold() {
    let handlers = handlers();
    let mut outside = Vec::new();
    for row in COMMANDS {
        if row.access == super::Access::Write
            && row.closed.is_none()
            && let Some(why) = outside_the_hold(&handlers, row.name)
        {
            outside.push(format!("{}: {why}", row.name));
        }
    }
    assert!(
        outside.is_empty(),
        "open write rows outside the agent hold (close them with \
         \"writes outside the agent batch path\" or route them through State): {outside:#?}"
    );
}

#[test]
fn the_hold_guard_reads_handlers_right() {
    let handlers = handlers();
    assert_eq!(outside_the_hold(&handlers, "create_contact"), None);
    assert_eq!(outside_the_hold(&handlers, "save_workflow"), None, "#[ipc]");
    assert!(outside_the_hold(&handlers, "no_such_command").is_some());
    let spawning = handlers
        .keys()
        .find(|name| outside_the_hold(&handlers, name).is_some_and(|why| why.contains("spawn")))
        .cloned();
    assert!(
        spawning.is_some(),
        "at least one handler spawns: the scan sees bodies"
    );
}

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
