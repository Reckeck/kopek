//! The batch around real commands called the way the socket will call them
//! (`Webview::on_message` from another thread, mock runtime), and the guard
//! that a command changes only the collections its row declares. The files
//! of this folder prove the `touches` of the open write rows, area by area,
//! with invented data.

mod automations;
mod concurrency;
mod crypto;
mod documents;
mod fixtures;
mod hold;
mod operations;
mod planning;
mod products;
mod property;
mod shared;

use std::sync::mpsc;
use std::time::Duration;

use kopek_model::ChangeCounts;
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
            crate::commands::categories::create_category,
            crate::commands::categories::delete_category,
            crate::commands::categories::create_categorization_rule,
            crate::commands::categories::delete_categorization_rule,
            crate::commands::portfolio::set_manual_price,
            crate::commands::planning::create_budget,
            crate::commands::planning::delete_budget,
            crate::commands::planning::create_operation_template,
            crate::commands::planning::delete_operation_template,
            crate::commands::transactions::delete_transaction,
            crate::commands::stores::create_envelope,
            crate::commands::stores::delete_envelope,
            crate::commands::planning::create_reminder,
            crate::commands::planning::delete_reminder,
            crate::commands::planning::create_price_alert,
            crate::commands::planning::delete_price_alert,
            crate::commands::transactions_bulk::delete_transactions,
            crate::commands::transactions_bulk::set_transaction_categories,
            crate::commands::transactions_bulk::set_transaction_dates,
            crate::commands::transactions_bulk::move_transactions,
            crate::commands::planning::delete_automation,
            crate::commands::planning::run_automation,
            crate::commands::planning::create_goal,
            crate::commands::planning::delete_goal,
            crate::commands::calc::calc_scenario_save,
            crate::commands::calc::calc_scenario_delete,
            crate::commands::shared_events::create_shared_event,
            crate::commands::shared_events::add_shared_item,
            crate::commands::shared_events::add_shared_purchase,
            crate::commands::shared_events::settle_shared,
            crate::commands::shared_events::delete_shared_event,
            crate::commands::shared_events::delete_shared_item,
            crate::commands::shared_events::delete_shared_purchase,
            crate::commands::shared_events::delete_shared_settlement,
            crate::commands::shared_events::remove_shared_participant,
            crate::commands::documents::create_document,
            crate::commands::documents::delete_document,
            crate::commands::attachments::add_attachment_link,
            crate::commands::attachments::remove_attachment,
            crate::commands::portfolio::property_valuation_delete,
            crate::commands::planning::create_utility_item,
            crate::commands::planning::add_meter_reading,
            crate::commands::planning::delete_meter_reading,
            crate::commands::planning::delete_utility_item,
            crate::commands::expected::drop_distribution_part,
            crate::commands::planning::relink_rent_payments,
            crate::commands::planning::undo_utility_backdate,
            crate::commands::exchange::discard_pending_imports,
            crate::commands::cryptotrack::accounts::crypto_forget_account,
            crate::commands::cryptotrack::transition::crypto_archive_manual_wallets,
            crate::commands::products::create_product,
            crate::commands::products::update_product,
            crate::commands::products::merge_products,
            crate::commands::products::adopt_product_title,
            crate::commands::products::delete_product,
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

    /// The owner's call: no batch, no hold, any registered command.
    fn owner(&self, command: &str, args: Value) -> Value {
        let webview: &Webview<MockRuntime> = self.window.as_ref();
        let key = self.app.invoke_key().to_owned();
        invoke(webview, &key, command, args, None)
            .unwrap_or_else(|error| panic!("owner's {command}: {error:?}"))
    }

    /// Run `command` as the agent, expect it applied and return its counts.
    fn applied(&self, command: &str, args: Value) -> (Value, ChangeCounts) {
        let (value, summary) = self
            .agent(command, args)
            .unwrap_or_else(|error| panic!("agent's {command}: {error:?}"));
        let summary = summary.expect("a write has a summary");
        assert_eq!(summary.result, ChangeResult::Applied, "{command}");
        (value, summary.counts)
    }

    /// The owner's write straight on the open vault, for records whose
    /// command takes the Wry `AppHandle` and so cannot run on the mock runtime.
    fn seed<T>(&self, write: impl FnOnce(&mut Session) -> kopek_base::Result<T>) -> T {
        let state = self.app.state::<AppState>();
        crate::commands::with_vault_mut::<_, IpcError>(state.inner(), write)
            .unwrap_or_else(|error| panic!("seed: {error:?}"))
    }

    /// Run `command`'s body as the agent's batch: the handler takes the Wry
    /// `AppHandle` (no mock runtime for it), so `write` repeats its vault step
    /// and the batch claims the hold the way the handler's `State` would.
    fn applied_body(
        &self,
        command: &str,
        write: impl FnOnce(&mut Session) -> kopek_base::Result<Value>,
    ) -> (Value, ChangeCounts) {
        let before = self.doc();
        let state = self.app.state::<AppState>();
        let row = find(command).expect("row");
        let outcome = run_as_agent(state.inner(), &self.writes, "agent-1", row, |batch| {
            let _claim = state
                .vault
                .claim(batch.expect("a write batch"))
                .expect("the batch's hold");
            crate::commands::with_vault_mut::<_, IpcError>(state.inner(), write)
        });
        assert_touches(command, &before, &self.doc());
        let (value, summary) =
            outcome.unwrap_or_else(|error| panic!("agent's {command}: {error:?}"));
        let summary = summary.expect("a write has a summary");
        assert_eq!(summary.result, ChangeResult::Applied, "{command}");
        (value, summary.counts)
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
