//! E2: a command registered with `generate_handler!` called through
//! `Webview::on_message` from a thread that is not the main one, with the
//! argument JSON the frontend sends, on the mock runtime.

use std::sync::mpsc;
use std::time::Duration;

use kopek_usecases::service::Session;
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponse};
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};
use tauri::webview::InvokeRequest;
use tauri::{App, Manager, Runtime, Webview, WebviewWindow};

use crate::commands::AppState;

/// The URL the window's own calls carry on Linux and macOS; a non-local one
/// goes through the ACL as a remote origin.
const LOCAL_URL: &str = "tauri://localhost";

/// What the socket thread would do: one call through the window's entry,
/// the answer handed back over a channel instead of to JavaScript.
fn call<R: Runtime>(
    webview: &Webview<R>,
    invoke_key: &str,
    url: &str,
    command: &str,
    args: Value,
) -> Result<Value, Value> {
    let (sender, receiver) = mpsc::sync_channel(1);
    webview.clone().on_message(
        InvokeRequest {
            cmd: command.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: url.parse().expect("a url"),
            body: InvokeBody::Json(args),
            headers: Default::default(),
            invoke_key: invoke_key.into(),
        },
        Box::new(move |_webview, _command, response, _callback, _error| {
            let _ = sender.send(response);
        }),
    );
    match receiver
        .recv_timeout(Duration::from_secs(10))
        .expect("an answer within 10 s")
    {
        InvokeResponse::Ok(body) => Ok(body.deserialize::<Value>().expect("json body")),
        InvokeResponse::Err(error) => Err(error.0),
    }
}

/// The app on the mock runtime with three real commands, an open vault in
/// `dir` (no password: no KDF in a test), and one window.
fn app_with_vault(dir: &std::path::Path) -> (App<MockRuntime>, WebviewWindow<MockRuntime>) {
    let state = AppState::new();
    let vault = Session::create_with(dir.join("spike.wallet"), None).expect("vault");
    *state.vault.lock().expect("lock") = Some(vault);
    let app = mock_builder()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            crate::commands::contacts::list_contacts,
            crate::commands::contacts::create_contact,
            crate::commands::contacts::delete_contact,
        ])
        .build(mock_context(noop_assets()))
        .expect("mock app");
    let window = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .expect("window");
    (app, window)
}

#[test]
fn a_read_and_a_write_go_through_on_message_from_another_thread() {
    let dir = tempfile::tempdir().expect("temp dir");
    let (app, window) = app_with_vault(dir.path());
    let key = app.invoke_key().to_owned();
    let webview: Webview<MockRuntime> = window.as_ref().clone();
    let main_thread = std::thread::current().id();

    let socket_side = std::thread::spawn(move || {
        assert_ne!(std::thread::current().id(), main_thread);
        // The body the frontend sends: `call('create_contact', { input: {...} })`.
        let created = call(
            &webview,
            &key,
            LOCAL_URL,
            "create_contact",
            json!({ "input": { "name": "Shop", "kind": "company", "note": "", "accounts": [] } }),
        )
        .expect("created");
        let listed = call(&webview, &key, LOCAL_URL, "list_contacts", json!({})).expect("listed");
        (created, listed)
    });
    let (created, listed) = socket_side.join().expect("socket thread");

    assert_eq!(created["name"], "Shop");
    assert_eq!(created["kind"], "company");
    let ids: Vec<&Value> = listed
        .as_array()
        .expect("a list")
        .iter()
        .map(|contact| &contact["id"])
        .collect();
    assert_eq!(ids, [&created["id"]]);
    // The write landed in the same `AppState` the window's calls use.
    let state = app.state::<AppState>();
    let guard = state.vault.lock().expect("lock");
    assert_eq!(guard.as_ref().expect("open").doc.contacts.len(), 1);
}

#[test]
fn errors_keep_the_code_and_message_shape_of_the_window() {
    let dir = tempfile::tempdir().expect("temp dir");
    let (app, window) = app_with_vault(dir.path());
    let key = app.invoke_key().to_owned();
    let webview: &Webview<MockRuntime> = window.as_ref();

    let missing = call(
        webview,
        &key,
        LOCAL_URL,
        "delete_contact",
        json!({ "id": "nope" }),
    )
    .expect_err("no such contact");
    let text = missing.as_str().expect("a string");
    println!("domain error: {text}");
    assert!(
        text.split_once(": ")
            .is_some_and(|(code, _)| !code.is_empty() && code == code.to_uppercase())
    );

    // Bad arguments and an unknown command are Tauri's plain text, no code.
    let bad_args = call(
        webview,
        &key,
        LOCAL_URL,
        "create_contact",
        json!({ "inputs": {} }),
    )
    .expect_err("bad args");
    println!("bad args: {bad_args}");
    let unknown = call(webview, &key, LOCAL_URL, "export_vault", json!({})).expect_err("unknown");
    assert_eq!(unknown, json!("Command export_vault not found"));

    // A remote origin is refused by the ACL before any command runs.
    let remote = call(
        webview,
        &key,
        "https://example.invalid",
        "list_contacts",
        json!({}),
    )
    .expect_err("remote refused");
    println!("remote: {remote}");

    // A locked vault answers like the window would see it.
    app.state::<AppState>().drop_session();
    let locked = call(webview, &key, LOCAL_URL, "list_contacts", json!({})).expect_err("locked");
    println!("locked: {locked}");
    assert!(
        locked
            .as_str()
            .expect("a string")
            .starts_with("REQUIRES_UNLOCK: ")
    );
}

#[test]
fn a_wrong_invoke_key_gets_no_answer_at_all() {
    let dir = tempfile::tempdir().expect("temp dir");
    let (_app, window) = app_with_vault(dir.path());
    let webview: &Webview<MockRuntime> = window.as_ref();
    let (sender, receiver) = mpsc::sync_channel::<()>(1);
    webview.clone().on_message(
        InvokeRequest {
            cmd: "list_contacts".into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: LOCAL_URL.parse().expect("url"),
            body: InvokeBody::Json(json!({})),
            headers: Default::default(),
            invoke_key: "wrong".into(),
        },
        Box::new(move |_webview, _command, _response, _callback, _error| {
            let _ = sender.send(());
        }),
    );
    // The responder is dropped unanswered: a caller must time out or see the
    // channel close, never block forever.
    assert!(receiver.recv_timeout(Duration::from_secs(2)).is_err());
}
