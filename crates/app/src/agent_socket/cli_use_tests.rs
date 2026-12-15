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
    chrono::Local::now().date_naive()
}

pub(super) fn start_demo() -> Demo {
    let dir = tempfile::tempdir().expect("temp dir");
    let sandbox = SandboxDir::in_cache(&dir.path().join("cache"));
    std::fs::create_dir_all(dir.path().join("cache")).unwrap();
    let vault = sandbox.create(demo_today()).expect("demo vault");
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

#[test]
fn month_matches_the_app_commands_for_every_figure() {
    let demo = start_demo();
    demo.set_rights(Demo::all_rights());
    seed_products(&demo);
    let month = demo_today().format("%Y-%m").to_string();
    let answer = demo.cli.ok(&["month"]);
    if let Some(path) = std::env::var_os(SAVE_MONTH_TO) {
        std::fs::write(path, serde_json::to_string_pretty(&answer).unwrap() + "\n").unwrap();
    }
    assert_eq!(answer["month"], json!(month));
    assert_eq!(answer["relation"], "current");
    assert_eq!(answer["missing"], json!([]), "{answer}");

    let before = answer["previous_month"].as_str().unwrap().to_owned();
    let year_back = (demo_today() - chrono::Months::new(12))
        .format("%Y-%m")
        .to_string();
    let balance = call(
        &demo,
        "get_month_balance",
        json!({ "filter": { "from": year_back, "to": month } }),
    );
    let rows = balance["rows"].as_array().unwrap();
    let row_of = |wanted: &str| rows.iter().find(|row| row["month"] == wanted).unwrap();
    for (field, row) in [
        ("previous_month", row_of(&before)),
        ("this_month", row_of(&month)),
    ] {
        for figure in ["income", "spent", "left"] {
            assert_eq!(
                answer["result"][field][figure], row[figure],
                "{field} {figure}"
            );
        }
    }
    assert_eq!(
        answer["currency"],
        json!(balance["currency"].as_str().unwrap().to_uppercase())
    );
    assert_eq!(
        answer["result"]["average_spent_per_finished_month"],
        balance["average_spent"]
    );
    assert_eq!(answer["result"]["average_window_months"], 12);
    assert_eq!(
        answer["largest"]["income"]["amount"],
        balance["income_mark"]["amount"]
    );
    assert_eq!(
        answer["largest"]["spending"]["amount"],
        balance["spent_mark"]["amount"]
    );
    assert_eq!(
        answer["largest"]["spending"]["category"]["key"],
        balance["spent_mark"]["category"]
    );

    let report = call(
        &demo,
        "get_report",
        json!({ "kind": "categories", "filter": { "from": month, "to": month } }),
    );
    let blocks = report["categories"]["groups"].as_array().unwrap();
    let top_level = |block: &Value, zero: bool| -> Vec<Value> {
        block["rows"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|row| row["parent"].is_null() && (row["total"] == "0") == zero)
            .cloned()
            .collect()
    };
    let shown_groups = answer["categories"]["spending"].as_array().unwrap();
    let mut spending_groups = Vec::new();
    for block in blocks {
        let group = block["group"].as_str().unwrap_or("none");
        match group {
            "fixed" | "daily" => {
                spending_groups.push(group);
                let shown = shown_groups
                    .iter()
                    .find(|shown| shown["group"] == group)
                    .unwrap_or_else(|| panic!("{group} is spending"));
                let expected = top_level(block, false);
                assert_eq!(shown["total"], block["total"], "{group}");
                assert_eq!(
                    shown["rows"].as_array().unwrap().len()
                        + shown["more"].as_u64().unwrap() as usize,
                    expected.len(),
                    "{group}"
                );
                for (row, source) in shown["rows"].as_array().unwrap().iter().zip(&expected) {
                    assert_eq!(row["category"]["key"], source["key"]);
                    assert_eq!(row["total"], source["total"]);
                    assert_eq!(row["share_of_group_pct"], source["share"]);
                    assert!(
                        row.get("change_pct").is_none(),
                        "a running month has no change"
                    );
                }
            }
            "savings" => {
                assert_eq!(answer["categories"]["savings"]["total"], block["total"]);
                let keys: Vec<Value> = top_level(block, false)
                    .iter()
                    .map(|row| row["key"].clone())
                    .collect();
                for shown in shown_groups {
                    for row in shown["rows"].as_array().unwrap() {
                        assert!(
                            !keys.contains(&row["category"]["key"]),
                            "savings is not spending"
                        );
                    }
                }
            }
            _ => {}
        }
    }
    assert_eq!(
        shown_groups.len(),
        spending_groups.len(),
        "only the fixed and daily groups are spending"
    );
    let silent: Vec<(String, Value)> = blocks
        .iter()
        .filter(|block| matches!(block["group"].as_str(), Some("fixed" | "daily")))
        .flat_map(|block| {
            top_level(block, true)
                .into_iter()
                .filter(|row| !row["delta_pct"].is_null())
                .map(|row| {
                    (
                        block["group"].as_str().unwrap().to_owned(),
                        row["key"].clone(),
                    )
                })
                .collect::<Vec<_>>()
        })
        .collect();
    let named = answer["categories"]["no_spending_yet"].as_array().unwrap();
    assert_eq!(named.len(), silent.len());
    for (row, (group, key)) in named.iter().zip(&silent) {
        assert_eq!(row["category"]["key"], *key);
        assert_eq!(row["group"], json!(group));
    }
    let app_top = report["categories"]["top"].as_array().unwrap();
    let biggest = answer["categories"]["biggest"].as_array().unwrap();
    assert_eq!(biggest.len(), app_top.len());
    for (row, source) in biggest.iter().zip(app_top) {
        assert_eq!(row["category"]["key"], source["key"]);
        assert_eq!(row["total"], source["total"]);
    }

    let flow = call(&demo, "get_month_flow", json!({ "month": month }));
    for (group, source) in answer["plan"]["groups"]
        .as_array()
        .unwrap()
        .iter()
        .zip(flow["groups"].as_array().unwrap())
    {
        assert_eq!(group["planned"], source["planned"]);
        assert_eq!(group["actual"], source["actual"]);
    }
    assert_eq!(answer["plan"]["free"], flow["free"]);

    let pace = call(&demo, "get_month_pace", json!({}));
    assert_eq!(answer["pace"]["spent"]["value"], pace["spent"]["value"]);
    assert_eq!(
        answer["pace"]["spent"]["same_day_last_month"],
        pace["spent"]["base"]
    );
    assert_eq!(answer["pace"]["forecast_spent"], pace["forecast_spent"]);

    let statuses = call(&demo, "get_budget_status", json!({}));
    let over: Vec<&Value> = statuses
        .as_array()
        .unwrap()
        .iter()
        .filter(|status| status["remaining"].as_str().unwrap().starts_with('-'))
        .collect();
    assert_eq!(answer["limits_over"].as_array().unwrap().len(), over.len());
    assert_eq!(answer["limits_checked"], statuses.as_array().unwrap().len());

    let overview = call(
        &demo,
        "get_report_overview",
        json!({ "filter": { "to": month } }),
    );
    let codes = |insights: &Value| -> Vec<String> {
        insights
            .as_array()
            .unwrap()
            .iter()
            .map(|fact| fact["code"].as_str().unwrap().to_owned())
            .collect()
    };
    let kept: Vec<String> = codes(&overview["flow"]["insights"])
        .into_iter()
        .filter(|code| !matches!(code.as_str(), "spent_up" | "spent_down" | "saved"))
        .collect();
    assert_eq!(codes(&answer["facts"]), kept);
    assert_eq!(answer["has_data"], overview["flow"]["has_data"]);
    assert_eq!(answer["personal_inflation"]["available"], false);
}

#[test]
fn a_past_an_empty_and_a_future_month_and_a_bad_one() {
    let demo = start_demo();
    demo.set_rights(Demo::all_rights());
    let today = demo_today();
    let past = (today - chrono::Months::new(2)).format("%Y-%m").to_string();
    let answer = demo.cli.ok(&["month", &past]);
    assert_eq!(answer["relation"], "past");
    assert_eq!(answer["has_data"], true, "{answer}");
    assert!(answer.get("pace").is_none());
    assert!(answer["limits_over"].is_null());
    assert_eq!(answer["missing"], json!([]), "{answer}");
    let balance = call(
        &demo,
        "get_month_balance",
        json!({ "filter": { "from": past, "to": past } }),
    );
    assert_eq!(
        answer["result"]["this_month"]["income"],
        balance["rows"][0]["income"]
    );

    let empty = demo.cli.ok(&["month", "2019-05"]);
    assert_eq!(empty["has_data"], false, "{empty}");
    assert_eq!(empty["result"]["this_month"]["income"], "0");
    assert!(
        empty["categories"]["spending"]
            .as_array()
            .unwrap()
            .iter()
            .all(|group| group["rows"] == json!([])),
        "{empty}"
    );

    let future = demo.cli.ok(&["month", "2999-01"]);
    assert_eq!(future["relation"], "future");
    assert_eq!(future["has_data"], false, "{future}");

    for bad in ["2026-13", "december", "12-2026"] {
        let (code, error) = failure(&demo, &["month", bad]);
        assert_eq!(
            (code, error["code"].as_str()),
            (5, Some("BAD_ARGS")),
            "{bad}"
        );
    }
    let (code, error) = failure(&demo, &["operations", "--month", "2026/12"]);
    assert_eq!((code, error["code"].as_str()), (5, Some("BAD_ARGS")));
}

#[test]
fn an_agent_without_rights_in_one_area_still_gets_the_rest_and_is_told_which() {
    let demo = start_demo();
    let rights = StoredRights {
        operations: AccessLevel::Read,
        accounts: AccessLevel::Read,
        planning: AccessLevel::Read,
        reports: AccessLevel::Read,
        ..StoredRights::default()
    };
    demo.set_rights(rights);
    let answer = demo.cli.ok(&["month"]);
    assert!(
        answer["result"]["this_month"]["income"].is_string(),
        "{answer}"
    );
    assert!(answer["limits_over"].is_array());
    let missing = answer["missing"].as_array().unwrap();
    let parts: Vec<&str> = missing
        .iter()
        .filter_map(|entry| entry["part"].as_str())
        .collect();
    assert_eq!(parts, ["categories", "plan"], "{missing:?}");
    for entry in missing {
        assert_eq!(entry["reason"], "no read right");
        assert_eq!(entry["switch_on"], json!(["contacts"]));
    }
    let listing = demo.cli.ok(&["regular"]);
    assert_eq!(
        listing["missing"][0]["switch_on"],
        json!(["automations"]),
        "{listing}"
    );
    assert_eq!(
        listing["missing"][1]["switch_on"],
        json!(["contacts"]),
        "{listing}"
    );

    demo.set_rights(StoredRights::default());
    let (code, error) = failure(&demo, &["accounts"]);
    assert_eq!((code, error["code"].as_str()), (2, Some("AGENT_FORBIDDEN")));
    let all = demo.cli.ok(&["month"]);
    assert_eq!(all["missing"].as_array().unwrap().len(), 8, "{all}");
}

#[test]
fn reading_commands_use_the_names_the_app_has() {
    let demo = start_demo();
    demo.set_rights(Demo::all_rights());
    seed_products(&demo);
    let accounts = demo.cli.ok(&["accounts"]);
    assert!(accounts["count"].as_u64().unwrap() >= 3, "{accounts}");
    let names: Vec<&str> = accounts["accounts"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|account| account["name"].as_str())
        .collect();
    assert!(names.contains(&"Cash"), "{names:?}");
    let tree = call(&demo, "get_store_tree", json!({}));
    let worth = call(&demo, "get_net_worth", json!({}));
    assert_eq!(accounts["net_worth"]["net"], worth["net"]);
    assert_eq!(
        accounts["base_currency"],
        json!(worth["base_currency"].as_str().unwrap().to_uppercase())
    );
    let top = &tree[0];
    let shown = accounts["accounts"]
        .as_array()
        .unwrap()
        .iter()
        .find(|account| account["id"] == top["store"]["id"])
        .expect("the first account");
    assert_eq!(shown["balance"]["own"], top["own_base"]);
    assert_eq!(shown["balance"]["with_sub_accounts"], top["subtree_base"]);
    let everything = demo.cli.ok(&["accounts", "--archived"]);
    assert!(everything["count"].as_u64() >= accounts["count"].as_u64());
    let categories = demo.cli.ok(&["categories"]);
    let groceries = categories["categories"]
        .as_array()
        .unwrap()
        .iter()
        .find(|category| category["key"] == "groceries")
        .unwrap();
    assert_eq!(groceries["name_ru"], "Продукты");

    let month = demo_today().format("%Y-%m").to_string();
    let listed = demo.cli.ok(&[
        "operations",
        "--month",
        &month,
        "--category",
        "продукты",
        "--limit",
        "2",
    ]);
    assert_eq!(listed["shown"], 2, "{listed}");
    let total = listed["total"].as_u64().unwrap();
    let direct = call(
        &demo,
        "list_transactions_page",
        json!({ "filter": { "from": format!("{month}-01"), "to": format!("{month}-31"), "category": "groceries" }, "offset": 0, "limit": 2 }),
    );
    assert_eq!(total, direct["total"].as_u64().unwrap());
    assert_eq!(listed["more"], total > 2);
    for operation in listed["operations"].as_array().unwrap() {
        assert_eq!(operation["kind"], "payment");
        assert_eq!(operation["categories"][0]["key"], "groceries");
        assert!(operation["account"]["name"].is_string());
        assert!(operation["money"]["amount"].is_string());
        assert!(
            operation["date"].as_str().unwrap().starts_with(&month),
            "{operation}"
        );
    }
    let transfers = demo
        .cli
        .ok(&["operations", "--kind", "transfer", "--limit", "3"]);
    for operation in transfers["operations"].as_array().unwrap() {
        assert_eq!(operation["kind"], "transfer");
        assert_eq!(
            operation["categories"],
            json!([]),
            "a transfer is not given a category"
        );
    }
    let (code, error) = failure(&demo, &["operations", "--account", "zzzz-nothing"]);
    assert_eq!((code, error["code"].as_str()), (5, Some("NOT_FOUND")));

    let budget = demo.cli.ok(&["budget"]);
    assert!(budget["limits"].as_array().unwrap().len() >= 3, "{budget}");
    assert!(budget["plan"]["income"].is_string(), "{budget}");
    let regular = demo.cli.ok(&["regular", "--days", "60"]);
    assert!(
        regular["automations"].is_array() && regular["due"].is_array(),
        "{regular}"
    );
    let products = demo.cli.ok(&["products"]);
    assert_eq!(products["total"], 3);
    let (code, error) = failure(&demo, &["products", "milk"]);
    assert_eq!((code, error["code"].as_str()), (5, Some("AMBIGUOUS")));
    assert_eq!(error["candidates"].as_array().unwrap().len(), 2);
    let one = demo.cli.ok(&["products", "rice"]);
    assert_eq!(one["product"]["name"], "Rice 5kg");
}

#[test]
fn writing_through_the_real_server_adds_categorizes_and_refuses_clearly() {
    let demo = start_demo();
    demo.set_rights(Demo::all_rights());
    let dry = demo.cli.ok(&[
        "add",
        "expense",
        "--account",
        "Cash",
        "--amount",
        "4.20",
        "--currency",
        "USD",
        "--category",
        "Groceries",
        "--note",
        "bread",
        "--dry",
    ]);
    assert_eq!(dry["dry"], true);
    let before = demo.cli.ok(&["operations", "--search", "bread"])["total"]
        .as_u64()
        .unwrap();
    assert_eq!(before, 0);

    let added = demo.cli.ok(&[
        "add",
        "expense",
        "--account",
        "cash",
        "--amount",
        "4.20",
        "--currency",
        "USD",
        "--category",
        "продукты",
        "--note",
        "bread",
        "--item",
        "Bread=4.20",
    ]);
    let id = added["added"]["id"]
        .as_str()
        .expect("the new id")
        .to_owned();
    assert_eq!(added["added"]["kind"], "payment");
    assert_eq!(
        added["added"]["money"],
        json!({ "amount": "4.20", "currency": "USD" })
    );
    assert_eq!(added["added"]["categories"][0]["key"], "groceries");
    let found = demo.cli.ok(&["operations", "--search", "bread"]);
    assert_eq!(found["total"], 1, "{found}");
    assert_eq!(found["operations"][0]["id"], json!(id));

    let (code, error) = failure(
        &demo,
        &[
            "add",
            "expense",
            "--account",
            "Cash",
            "--to",
            "Cash",
            "--amount",
            "1",
            "--currency",
            "USD",
        ],
    );
    assert_eq!(
        (code, error["code"].as_str()),
        (5, Some("BAD_ARGS")),
        "{error}"
    );
    let (code, error) = failure(
        &demo,
        &[
            "add",
            "expense",
            "--account",
            "Cash",
            "--amount",
            "1",
            "--currency",
            "UDS",
        ],
    );
    assert_eq!(
        (code, error["code"].as_str()),
        (5, Some("UNKNOWN_CURRENCY")),
        "{error}"
    );
    let (code, error) = failure(
        &demo,
        &[
            "add",
            "expense",
            "--account",
            "Cash",
            "--amount",
            "5",
            "--currency",
            "USD",
            "--item",
            "Milk 1l=2.50*2",
            "--dry",
        ],
    );
    assert_eq!(
        (code, error["code"].as_str()),
        (5, Some("BAD_ARGS")),
        "{error}"
    );
    assert!(error["message"].as_str().unwrap().contains("TOTAL"));
    let lines = demo.cli.ok(&[
        "add",
        "expense",
        "--account",
        "Cash",
        "--amount",
        "9",
        "--currency",
        "USD",
        "--category",
        "Groceries",
        "--note",
        "dairy run",
        "--item",
        "Milk 1l=5.00 for 2",
        "--item",
        "Rice=4.00",
    ]);
    assert_eq!(
        lines["added"]["items"][0],
        json!({ "title": "Milk 1l", "line_total": "5.00", "quantity": "2", "currency": "USD" }),
        "{lines}"
    );
    let saved = demo.cli.ok(&["operations", "--search", "dairy run"]);
    let kept = &saved["operations"][0]["items"];
    assert_eq!(
        kept[0]["line_total"], "5.00",
        "the saved line is the total: {saved}"
    );
    assert_eq!(kept[0]["quantity"], "2");
    assert_eq!(kept[1]["line_total"], "4.00");
    let income = demo.cli.ok(&[
        "add",
        "income",
        "--account",
        "Cash",
        "--amount",
        "10",
        "--currency",
        "USD",
        "--category",
        "Salary",
        "--note",
        "extra",
    ]);
    assert_eq!(income["added"]["kind"], "topup");
    let moved = demo.cli.ok(&[
        "add",
        "transfer",
        "--from",
        "Cash",
        "--to",
        "Основной банк",
        "--amount",
        "5",
        "--currency",
        "USD",
    ]);
    assert_eq!(moved["added"]["kind"], "transfer");
    assert_eq!(moved["added"]["categories"], json!([]));

    let (code, error) = failure(
        &demo,
        &[
            "add",
            "expense",
            "--account",
            "Ca",
            "--amount",
            "1",
            "--currency",
            "USD",
        ],
    );
    assert_eq!(
        (code, error["code"].as_str()),
        (5, Some("NOT_FOUND")),
        "a partial name never picks"
    );
    let (code, error) = failure(
        &demo,
        &[
            "add",
            "expense",
            "--account",
            "Cash",
            "--amount",
            "-5",
            "--currency",
            "USD",
        ],
    );
    assert_eq!((code, error["code"].as_str()), (5, Some("BAD_ARGS")));
    let usd_only = call(&demo, "list_stores", json!({}));
    let bound = usd_only
        .as_array()
        .unwrap()
        .iter()
        .find(|store| store["binding"]["asset"]["symbol"] == "USD");
    if let Some(store) = bound {
        let name = store["name"].as_str().unwrap();
        let (code, error) = failure(
            &demo,
            &[
                "add",
                "expense",
                "--account",
                name,
                "--amount",
                "1",
                "--currency",
                "EUR",
            ],
        );
        assert_eq!(
            (code, error["code"].as_str()),
            (5, Some("CURRENCY_MISMATCH")),
            "{error}"
        );
    }

    let approvals = Arc::clone(&demo.fixture.app.state::<AppState>().agent_approvals);
    let running = demo.cli.spawn(&["categorize", &id, "Taxi"]);
    let deadline = Instant::now() + Duration::from_secs(20);
    let question = loop {
        if let Some(question) = approvals.list().into_iter().next() {
            break question;
        }
        assert!(Instant::now() < deadline, "the owner was never asked");
        std::thread::sleep(Duration::from_millis(20));
    };
    assert_eq!(question.command, "set_transaction_categories");
    assert!(approvals.answer(&question.id, true));
    let done = running
        .join()
        .expect("the client thread")
        .expect("categorize");
    assert_eq!(done["category"]["key"], "taxi", "{done}");
    assert_eq!(done["previous"][0]["key"], "groceries", "{done}");
    let after = demo.cli.ok(&["operations", "--search", "bread"]);
    assert_eq!(after["operations"][0]["categories"][0]["key"], "taxi");
}

/// The areas the client names for a command are the table's: its area and `also_reads`.
#[test]
fn the_clients_area_table_equals_the_access_table() {
    use super::super::dispatch::area_name;
    let source = include_str!("../../../kopek-cli/src/calls.rs");
    let mut checked = 0;
    for line in source.lines() {
        let line = line.trim();
        let Some(rest) = line.strip_prefix("(\"") else {
            continue;
        };
        let Some((name, areas)) = rest.split_once("\", &[") else {
            continue;
        };
        let areas: Vec<&str> = areas
            .split(']')
            .next()
            .unwrap()
            .split(',')
            .map(|area| area.trim().trim_matches('"'))
            .filter(|area| !area.is_empty())
            .collect();
        let row = crate::agent_access::find(name).unwrap_or_else(|| panic!("{name} has no row"));
        assert!(row.closed.is_none(), "{name} is closed");
        let mut wanted = vec![area_name(row.area)];
        wanted.extend(row.also_reads.iter().copied().map(area_name));
        wanted.sort();
        let mut given: Vec<String> = areas.iter().map(|area| (*area).to_owned()).collect();
        given.sort();
        assert_eq!(given, wanted, "{name}");
        checked += 1;
    }
    assert!(checked >= 15, "the table was read: {checked}");
}

/// The stand-ins take the arguments the real commands take.
#[test]
fn stand_in_arguments_match_the_commands() {
    let sources = [
        include_str!("../commands/analytics.rs"),
        include_str!("../commands/planning.rs"),
        include_str!("../commands/products.rs"),
        include_str!("../commands/transactions.rs"),
    ];
    for (command, wanted) in stand_in::COMMANDS {
        let marker = format!("pub async fn {command}(");
        let source = sources
            .iter()
            .find(|source| source.contains(&marker))
            .unwrap_or_else(|| panic!("{command} not found"));
        let signature = source
            .split(&marker)
            .nth(1)
            .unwrap()
            .split(") ->")
            .next()
            .unwrap();
        let real: Vec<&str> = signature
            .lines()
            .filter_map(|argument| argument.split(':').next())
            .map(str::trim)
            .filter(|name| !name.is_empty() && *name != "app" && *name != "state")
            .collect();
        assert_eq!(&real, wanted, "{command}");
    }
}

/// The two real commands the writes use take the arguments the client sends.
#[test]
fn the_write_arguments_are_the_commands() {
    let bulk = include_str!("../commands/transactions_bulk.rs");
    assert!(
        bulk.contains("pub async fn set_transaction_categories(\n    changes: Vec<TxCategories>,")
    );
    let transactions = include_str!("../commands/transactions.rs");
    assert!(transactions.contains("pub async fn add_transaction(\n    input: TransactionInput,"));
}

/// Every fiat code of the core's offline list is one `add` accepts.
#[test]
fn the_client_knows_the_cores_fiat_codes() {
    let core: std::collections::BTreeSet<String> = kopek_usecases::appconfig::FALLBACK_FIAT
        .iter()
        .map(|code| code.to_uppercase())
        .collect();
    let client: std::collections::BTreeSet<String> = kopek_cli::writing::FIAT
        .iter()
        .map(|code| (*code).to_owned())
        .collect();
    assert!(client.is_superset(&core));
}

/// The welcome frame carries the zone the app cuts days in, and the client prints it.
#[test]
fn the_welcome_names_the_apps_zone_and_the_answers_print_it() {
    let demo = start_demo();
    demo.set_rights(Demo::all_rights());
    let keys = demo.cli.env.keys_dir().unwrap();
    let key = kopek_cli::key::load(&keys, "analyst").unwrap();
    let mut connection =
        kopek_cli::client::Connection::open(&demo.fixture.socket, Duration::from_secs(20)).unwrap();
    let welcome = connection.hello(&key).unwrap();
    assert_eq!(welcome.zone.as_deref(), Some(zone().as_str()));
    let month = demo.cli.ok(&["month"]);
    assert_eq!(month["time_zone"]["name"], json!(zone()));
    assert_eq!(month["time_zone"]["source"], "app");
}
