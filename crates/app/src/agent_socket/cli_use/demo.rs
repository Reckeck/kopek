//! The sandbox's demo vault: `month` against the app commands, rights, names, writes.

use super::*;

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
