//! The client's everyday commands (`month`, `accounts`, `add`, …) against this
//! crate's real agent socket server and the real app commands, on the sandbox's
//! demo vault (spec `vault-cli-use`, F9). The client is a library with an
//! injectable `Env`, so `kopek_cli::execute` runs in this process: nothing is
//! built, nothing is ignored, and the tests run with the rest. Invented data
//! only; the client's `Env` names temp directories alone. The one test of the
//! built binary stays in `cli_e2e_tests`.

use std::sync::Arc;
use std::time::{Duration, Instant};

use kopek_model::{AccessLevel, AgentRights as StoredRights};
use kopek_usecases::ipc_contract::TransactionInput;
use kopek_usecases::sandbox::SandboxDir;
use kopek_usecases::usecases::agent::pairing;
use kopek_usecases::usecases::money::{rates, transactions};
use serde_json::{Value, json};
use tauri::Manager;

use super::super::auth::VaultAuth;
use super::super::dispatch::Dispatcher;
use super::super::rights::VaultRights;
use super::super::server::AgentServer;
use kopek_cli::error::CliError;
use kopek_cli::place::{Channel, Env};

use super::cli_e2e::DEVICE;
use super::{Fixture, config, fixture_for};
use crate::commands::{AppState, State, with_vault_mut};
use crate::ipc::IpcError;

/// `add_transaction` without the background enrichment, which needs the
/// real (Wry) app handle that the mock runtime cannot give.
#[tauri::command]
async fn add_transaction(
    input: TransactionInput,
    state: State<'_, AppState>,
) -> Result<kopek_model::Transaction, IpcError> {
    let mut input = input;
    with_vault_mut::<_, IpcError>(&state, |vault| {
        rates::resolve_input_price(vault, &mut input)?;
        let rules = transactions::CreationRules {
            no_period_rule: input.common().no_period_rule,
            ..transactions::CreationRules::default()
        };
        transactions::add_transaction_ruled(
            vault,
            input.to_transaction(),
            input.property_id().as_deref(),
            &rules,
        )
    })
}

/// The zone the commands cut days in when the settings name none.
fn zone() -> String {
    iana_time_zone::get_timezone().unwrap_or_else(|_| "UTC".into())
}

/// Stand-ins for the commands that take the Wry `AppHandle` only to read the
/// zone (`current_zone`) and so cannot run on the mock runtime: the same
/// argument names, the same core calls, the OS zone. Tauri's command macro
/// cannot define a second command of one name in the crate, so they are matched
/// by name and read their arguments from the invoke body.
/// `stand_in_arguments_match_the_commands` keeps the argument names equal to
/// the real commands'.
mod stand_in {
    use kopek_base::calendar::now_secs;
    use kopek_planning::flows::Basis;
    use kopek_planning::upcoming as upcoming_reads;
    use kopek_reports::overview::{self, ReportFilter, ReportKind};
    use kopek_reports::{insights, month_flow};
    use kopek_usecases::ipc_contract::PersonalInflationInput;
    use kopek_usecases::usecases::household::{ledger, month_balance};
    use kopek_usecases::usecases::money::products;
    use kopek_usecases::usecases::planning::budget;
    use serde::de::DeserializeOwned;
    use serde_json::{Value, json};

    use super::zone;
    use crate::commands::{AppState, State, with_vault};
    use crate::ipc::IpcError;

    /// (command, the argument names its real handler takes besides `app` and `state`).
    pub(super) const COMMANDS: &[(&str, &[&str])] = &[
        ("get_report", &["kind", "filter"]),
        ("get_report_overview", &["filter"]),
        ("get_month_balance", &["filter"]),
        ("get_month_flow", &["month", "basis"]),
        ("get_budget_status", &["basis"]),
        ("get_month_pace", &["basis"]),
        ("get_month_summary", &["month", "basis"]),
        ("get_upcoming", &["days"]),
        ("get_personal_inflation", &["input"]),
        (
            "list_transactions_page",
            &["filter", "offset", "limit", "purchases"],
        ),
    ];

    fn arg<T: DeserializeOwned + Default>(args: &Value, name: &str) -> Result<T, IpcError> {
        match args.get(name) {
            None | Some(Value::Null) => Ok(T::default()),
            Some(value) => serde_json::from_value(value.clone())
                .map_err(|error| IpcError::from(format!("INVALID_INPUT: {name}: {error}"))),
        }
    }

    fn reply<T: serde::Serialize>(value: T) -> Result<Value, IpcError> {
        Ok(json!(value))
    }

    pub(super) fn run(
        command: &str,
        state: &State<'_, AppState>,
        args: &Value,
    ) -> Option<Result<Value, IpcError>> {
        let zone = zone();
        let basis: Option<Basis> = arg(args, "basis").ok().flatten();
        Some(match command {
            "get_report" => (|| {
                let kind: ReportKind = serde_json::from_value(args["kind"].clone())
                    .map_err(|error| IpcError::from(format!("INVALID_INPUT: kind: {error}")))?;
                let filter: ReportFilter = arg(args, "filter")?;
                with_vault(state, |vault| {
                    overview::report(&vault.books(), kind, &filter, now_secs(), &zone)
                })
                .and_then(reply)
            })(),
            "get_report_overview" => (|| {
                let filter: ReportFilter = arg(args, "filter")?;
                with_vault(state, |vault| {
                    insights::report_overview(&vault.books(), &filter, now_secs(), &zone)
                })
                .and_then(reply)
            })(),
            "get_month_balance" => (|| {
                let filter: ReportFilter = arg(args, "filter")?;
                with_vault(state, |vault| {
                    month_balance::month_balance(vault, &filter, now_secs(), &zone)
                })
                .and_then(reply)
            })(),
            "get_month_flow" => (|| {
                let month: String = arg(args, "month")?;
                with_vault(state, |vault| {
                    month_flow::month_flow(
                        &vault.books(),
                        &month,
                        basis.unwrap_or(Basis::Period),
                        now_secs(),
                        &zone,
                    )
                })
                .and_then(reply)
            })(),
            "get_month_pace" => with_vault(state, |vault| {
                Ok(kopek_reports::dashboard_tiles::month_pace_by(
                    &vault.books(),
                    basis.unwrap_or(Basis::Period),
                    now_secs(),
                    &zone,
                ))
            })
            .and_then(reply),
            "get_month_summary" => (|| {
                let month: Option<String> = arg(args, "month")?;
                let month = month.unwrap_or_else(|| {
                    kopek_base::calendar::month_key(
                        kopek_base::calendar::Calendar::new(&zone).date_of(now_secs()),
                    )
                });
                with_vault(state, |vault| {
                    budget::month_summary_with_basis(&vault.books(), &month, &zone, basis)
                })
                .and_then(reply)
            })(),
            "get_budget_status" => with_vault(state, |vault| {
                Ok(budget::budget_status_by(
                    &vault.books(),
                    now_secs(),
                    &zone,
                    basis,
                ))
            })
            .and_then(reply),
            "get_upcoming" => (|| {
                let days: Option<u32> = arg(args, "days")?;
                with_vault(state, |vault| {
                    Ok(upcoming_reads::upcoming(
                        &vault.books(),
                        days.unwrap_or(30).min(366),
                        now_secs(),
                        &zone,
                    ))
                })
                .and_then(reply)
            })(),
            "get_personal_inflation" => (|| {
                let input: PersonalInflationInput = serde_json::from_value(args["input"].clone())
                    .map_err(|error| {
                    IpcError::from(format!("INVALID_INPUT: input: {error}"))
                })?;
                with_vault(state, |vault| {
                    products::personal_inflation(vault, &input, &zone)
                })
                .and_then(reply)
            })(),
            "list_transactions_page" => (|| {
                let filter: Option<kopek_money::ledger::TxFilter> = arg(args, "filter")?;
                let offset: u32 = arg(args, "offset")?;
                let limit: Option<u32> = arg(args, "limit")?;
                let purchases: Option<bool> = arg(args, "purchases")?;
                with_vault(state, |vault| {
                    ledger::journal_page(
                        vault,
                        &filter.unwrap_or_default(),
                        offset,
                        limit,
                        purchases.unwrap_or(false),
                        &zone,
                    )
                })
                .and_then(reply)
            })(),
            _ => return None,
        })
    }
}

/// The generated handler, with the stand-ins in front of it.
fn with_stand_ins(
    generated: impl Fn(tauri::ipc::Invoke<tauri::test::MockRuntime>) -> bool + Send + Sync + 'static,
) -> impl Fn(tauri::ipc::Invoke<tauri::test::MockRuntime>) -> bool + Send + Sync + 'static {
    move |invoke| {
        let command = invoke.message.command().to_owned();
        if !stand_in::COMMANDS.iter().any(|(name, _)| *name == command) {
            return generated(invoke);
        }
        let args = match invoke.message.payload() {
            tauri::ipc::InvokeBody::Json(value) => value.clone(),
            tauri::ipc::InvokeBody::Raw(_) => json!({}),
        };
        let webview = invoke.message.webview();
        let state = crate::commands::State::plain(webview.state::<AppState>());
        let result = stand_in::run(&command, &state, &args).expect("a stand-in");
        invoke
            .resolver
            .respond(result.map_err(tauri::ipc::InvokeError::from));
        true
    }
}

/// A running demo app, a paired client and the server between them.
/// The client, run in this process against the temp directories of one demo.
pub(super) struct Client {
    env: Env,
}

impl Client {
    fn new(root: &std::path::Path) -> Self {
        Self {
            env: Env {
                runtime_dir: Some(root.to_path_buf()),
                config_home: Some(root.join("config")),
                cache_home: Some(root.join("cache")),
                home: Some(root.join("home")),
                lang: Some("en_US.UTF-8".into()),
            },
        }
    }

    pub(super) fn run(&self, args: &[&str]) -> Result<Value, CliError> {
        let mut all = vec!["--timeout", "20"];
        all.extend_from_slice(args);
        let parsed = kopek_cli::parse_args(&all)?;
        kopek_cli::execute(&parsed, Channel::Dev, &self.env)
    }

    /// The command's JSON, the call having succeeded.
    pub(super) fn ok(&self, args: &[&str]) -> Value {
        self.run(args)
            .unwrap_or_else(|error| panic!("{args:?}: {}", error.to_json()))
    }

    /// The command on its own thread, for one that waits for the owner.
    fn spawn(&self, args: &[&str]) -> std::thread::JoinHandle<Result<Value, CliError>> {
        let own = Self {
            env: self.env.clone(),
        };
        let args: Vec<String> = args.iter().map(|arg| (*arg).to_owned()).collect();
        std::thread::spawn(move || {
            let borrowed: Vec<&str> = args.iter().map(String::as_str).collect();
            own.run(&borrowed)
        })
    }
}

pub(super) struct Demo {
    /// First, so the server stops before the app it serves goes away.
    _server: AgentServer,
    pub(super) fixture: Fixture,
    pub(super) cli: Client,
    pub(super) agent: String,
}

impl Demo {
    pub(super) fn set_rights(&self, rights: StoredRights) {
        let state = self.fixture.app.state::<AppState>();
        let mut guard = state.vault.lock().unwrap();
        pairing::set_rights(guard.as_mut().unwrap(), DEVICE, &self.agent, rights).unwrap();
    }

    /// Read in every area the month and the lists touch, write in operations and accounts.
    pub(super) fn all_rights() -> StoredRights {
        StoredRights {
            operations: AccessLevel::ReadWrite,
            accounts: AccessLevel::ReadWrite,
            planning: AccessLevel::Read,
            automations: AccessLevel::Read,
            contacts: AccessLevel::Read,
            reports: AccessLevel::Read,
            ..StoredRights::default()
        }
    }
}

pub(super) fn demo_today() -> chrono::NaiveDate {
    kopek_base::calendar::Calendar::new(&zone()).date_of(kopek_base::calendar::now_secs())
}

pub(super) fn start_demo() -> Demo {
    let dir = tempfile::tempdir().expect("temp dir");
    let sandbox = SandboxDir::in_cache(&dir.path().join("cache"));
    std::fs::create_dir_all(dir.path().join("cache")).unwrap();
    let vault = sandbox.create(demo_today()).expect("demo vault");
    start_with(dir, vault)
}

/// The app with `vault` open, the real agent server, and the client paired as `analyst` (no rights yet).
pub(super) fn start_with(dir: tempfile::TempDir, vault: kopek_usecases::service::Session) -> Demo {
    let fixture = fixture_for(
        dir,
        vault,
        with_stand_ins(tauri::generate_handler![
            add_transaction,
            crate::commands::stores::list_stores,
            crate::commands::stores::get_store_tree,
            crate::commands::portfolio::get_net_worth,
            crate::commands::categories::list_categories,
            crate::commands::transactions_bulk::set_transaction_categories,
            crate::commands::planning::list_budgets,
            crate::commands::planning::list_automations,
            crate::commands::products::list_products,
            crate::commands::products::get_product_detail,
            crate::commands::contacts::list_contacts,
        ]),
    );
    let handle = fixture.app.handle().clone();
    {
        let state = fixture.app.state::<AppState>();
        let mut guard = state.vault.lock().unwrap();
        pairing::set_access_enabled(guard.as_mut().unwrap(), true).unwrap();
    }
    let dispatcher = Arc::new(Dispatcher {
        webview: fixture.dispatcher.webview.clone(),
        invoke_key: fixture.dispatcher.invoke_key.clone(),
        gate: Arc::clone(&fixture.dispatcher.gate),
        rights: Arc::new(VaultRights {
            app: handle.clone(),
            device_id: DEVICE.into(),
        }),
        batch: Arc::clone(&fixture.dispatcher.batch),
        call_timeout: Duration::from_secs(20),
        approvals: Arc::clone(&fixture.dispatcher.approvals),
        ask_timeout: Duration::from_secs(20),
    });
    let server = AgentServer::start(
        &fixture.socket,
        dispatcher,
        Arc::new(VaultAuth {
            app: handle.clone(),
            device_id: DEVICE.into(),
        }),
        config(),
    )
    .expect("server");
    let cli = Client::new(fixture.dir.path());
    crate::commands::agents::open_window(&handle, Instant::now());
    let keys = cli.env.keys_dir().expect("a keys directory");
    let key = kopek_cli::key::AgentKey::generate("analyst").expect("a key");
    kopek_cli::key::save(&keys, &key).expect("the key is saved");
    let offer = kopek_cli::client::Connection::open(&fixture.socket, Duration::from_secs(20))
        .and_then(|connection| connection.pair("analyst", &key))
        .expect("a pairing offer");
    let request = crate::commands::agents::take_confirmed(&handle, &offer.code).expect("confirm");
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
    Demo {
        fixture,
        cli,
        agent: agent.id,
        _server: server,
    }
}

/// Where the demo's `month` answer and its analysis are saved when set.
const SAVE_MONTH_TO: &str = "KOPEK_MONTH_DEMO_OUT";

fn seed_products(demo: &Demo) {
    let state = demo.fixture.app.state::<AppState>();
    let mut guard = state.vault.lock().unwrap();
    let vault = guard.as_mut().unwrap();
    for name in ["Milk 1l", "Milk powder", "Rice 5kg"] {
        kopek_usecases::usecases::money::products::create_product(
            vault,
            kopek_usecases::ipc_contract::ProductDraft {
                name: name.into(),
                unit: None,
                category_id: Some("groceries".into()),
            },
        )
        .unwrap();
    }
}

fn call(demo: &Demo, command: &str, args: Value) -> Value {
    demo.cli.ok(&["call", command, "--args", &args.to_string()])
}

fn failure(demo: &Demo, args: &[&str]) -> (i32, Value) {
    let error = demo
        .cli
        .run(args)
        .expect_err(&format!("{args:?} should fail"));
    (error.exit_code(), error.to_json())
}

mod demo;
mod guards;
mod vault_a;
mod vault_b;
mod vault_c;
mod vault_d;
mod vaults;
