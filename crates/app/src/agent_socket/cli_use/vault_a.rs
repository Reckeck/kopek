//! Vault A: a full household. Rent and a subscription as automations, limits (one over, one near),
//! a goal, three products bought with quantities in three months (a personal inflation figure).
//! Every expected figure below is worked out by hand from the operations booked in `build`.
//!
//! The operations (USD, all through the card; `p0` is this month, `p1` the month before, ...):
//!
//! | month | operation | amount |
//! |---|---|---|
//! | p3 | groceries, three lines (milk 4.00 x2, bread 3.00 x3, rice 5.00 x1) | 12.00 |
//! | p2 | salary | 1900.00 |
//! | p2 | rent | 600.00 |
//! | p2 | groceries, three lines (4.40, 3.30, 5.50) | 13.20 |
//! | p2 | groceries | 236.80 |
//! | p1 | salary | 2000.00 |
//! | p1 | rent | 600.00 |
//! | p1 | subscriptions | 15.00 |
//! | p1 | groceries, three lines (4.84, 3.63, 6.05) | 14.52 |
//! | p1 | groceries | 285.48 |
//! | p1 | taxi | 40.00 and 10.00 |
//! | p1 | entertainment | 60.00 |
//! | p1 | transfer card to savings | 200.00 |
//! | p0 | salary | 2000.00 |
//! | p0 | groceries | 100.00 and 50.00 |
//! | p0 | taxi | 20.00 |

use chrono::Datelike;
use kopek_model::SubType;
use serde_json::json;

use super::vaults::*;
use super::*;

pub(super) struct Built {
    pub(super) dir: tempfile::TempDir,
    pub(super) vault: kopek_usecases::service::Session,
    pub(super) calendar: Calendar,
    pub(super) booked: usize,
}

fn lines(first: (&str, &str), second: (&str, &str), third: (&str, &str)) -> Value {
    json!([
        { "title": "Milk 1l", "price": first.0, "quantity": first.1 },
        { "title": "Bread", "price": second.0, "quantity": second.1 },
        { "title": "Rice 1kg", "price": third.0, "quantity": third.1 },
    ])
}

pub(super) fn build() -> Built {
    let calendar = Calendar::now();
    let dir = tempfile::tempdir().expect("temp dir");
    let mut vault = empty_vault(&dir);
    for name in ["Milk 1l", "Bread", "Rice 1kg"] {
        product(&mut vault, name);
    }
    let bank = bank(&mut vault, "Main bank");
    let card = sub_account(&mut vault, "Card", &bank, SubType::Card, "USD");
    let savings = sub_account(&mut vault, "Savings", &bank, SubType::Savings, "USD");
    let card = card.id;
    let none = json!([]);
    let at = |back: u32, day: u32| calendar.stamp(back, day);
    let operations = vec![
        spend(
            &card,
            "12.00",
            "groceries",
            &at(3, 10),
            "a-p3-groceries-lines",
            &lines(("4.00", "2"), ("3.00", "3"), ("5.00", "1")),
        ),
        earn(&card, "1900.00", "salary", &at(2, 1), "a-p2-salary"),
        spend(
            &card,
            "600.00",
            "rent_mortgage",
            &at(2, 2),
            "a-p2-rent",
            &none,
        ),
        spend(
            &card,
            "13.20",
            "groceries",
            &at(2, 8),
            "a-p2-groceries-lines",
            &lines(("4.40", "2"), ("3.30", "3"), ("5.50", "1")),
        ),
        spend(
            &card,
            "236.80",
            "groceries",
            &at(2, 15),
            "a-p2-groceries",
            &none,
        ),
        earn(&card, "2000.00", "salary", &at(1, 1), "a-p1-salary"),
        spend(
            &card,
            "600.00",
            "rent_mortgage",
            &at(1, 2),
            "a-p1-rent",
            &none,
        ),
        spend(
            &card,
            "15.00",
            "subscriptions",
            &at(1, 4),
            "a-p1-subscription",
            &none,
        ),
        spend(
            &card,
            "14.52",
            "groceries",
            &at(1, 9),
            "a-p1-groceries-lines",
            &lines(("4.84", "2"), ("3.63", "3"), ("6.05", "1")),
        ),
        spend(
            &card,
            "285.48",
            "groceries",
            &at(1, 16),
            "a-p1-groceries",
            &none,
        ),
        spend(&card, "40.00", "taxi", &at(1, 12), "a-p1-taxi-1", &none),
        spend(&card, "10.00", "taxi", &at(1, 20), "a-p1-taxi-2", &none),
        spend(
            &card,
            "60.00",
            "entertainment",
            &at(1, 22),
            "a-p1-entertainment",
            &none,
        ),
        move_money(&card, &savings.id, "200.00", &at(1, 25), "a-p1-to-savings"),
        earn(&card, "2000.00", "salary", &at(0, 1), "a-p0-salary"),
        spend(
            &card,
            "100.00",
            "groceries",
            &at(0, 2),
            "a-p0-groceries-1",
            &none,
        ),
        spend(
            &card,
            "50.00",
            "groceries",
            &at(0, 3),
            "a-p0-groceries-2",
            &none,
        ),
        spend(&card, "20.00", "taxi", &at(0, 3), "a-p0-taxi", &none),
    ];
    let booked = operations.len();
    for operation in operations {
        book(&mut vault, operation);
    }
    monthly(
        &mut vault,
        "Rent",
        2,
        &card,
        "600.00",
        "rent_mortgage",
        &at(2, 1),
    );
    monthly(
        &mut vault,
        "Streaming",
        4,
        &card,
        "15.00",
        "subscriptions",
        &at(2, 1),
    );
    limit(&mut vault, "groceries", "200");
    limit(&mut vault, "taxi", "15");
    limit(&mut vault, "entertainment", "100");
    Built {
        dir,
        vault,
        calendar,
        booked,
    }
}

fn start() -> (Demo, Calendar, usize) {
    let built = build();
    let demo = start_with(built.dir, built.vault);
    demo.set_rights(rights(false));
    (demo, built.calendar, built.booked)
}

fn rows_of<'a>(group: &'a Value, key: &str) -> &'a Value {
    group["rows"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["category"]["key"] == key)
        .unwrap_or_else(|| panic!("no row {key} in {group}"))
}

fn group<'a>(answer: &'a Value, name: &str) -> &'a Value {
    answer["categories"]["spending"]
        .as_array()
        .unwrap()
        .iter()
        .find(|group| group["group"] == name)
        .unwrap_or_else(|| panic!("no group {name}"))
}

#[test]
fn a_finished_month_matches_the_figures_worked_out_by_hand() {
    let (demo, calendar, _) = start();
    let month = calendar.key(1);
    let answer = demo.cli.ok(&["month", &month]);
    assert_eq!(answer["relation"], "past");
    assert_eq!(answer["missing"], json!([]), "{answer}");
    assert_eq!(answer["currency"], "USD");
    // income 2000.00; spent 600 + 15 + 14.52 + 285.48 + 40 + 10 + 60 = 1025.00; left 975.00
    same(&answer["result"]["this_month"]["income"], "2000.00");
    same(&answer["result"]["this_month"]["spent"], "1025.00");
    same(&answer["result"]["this_month"]["left"], "975.00");
    // the month before: income 1900.00; spent 600 + 13.20 + 236.80 = 850.00; left 1050.00
    same(&answer["result"]["previous_month"]["income"], "1900.00");
    same(&answer["result"]["previous_month"]["spent"], "850.00");
    same(&answer["result"]["previous_month"]["left"], "1050.00");
    // fixed: rent 600 + subscription 15 = 615.00; daily: groceries 300 + taxi 50 + fun 60 = 410.00
    let fixed = group(&answer, "fixed");
    let daily = group(&answer, "daily");
    same(&fixed["total"], "615.00");
    same(&daily["total"], "410.00");
    same(&rows_of(fixed, "rent_mortgage")["total"], "600.00");
    same(&rows_of(fixed, "subscriptions")["total"], "15.00");
    same(&rows_of(daily, "groceries")["total"], "300.00");
    same(&rows_of(daily, "taxi")["total"], "50.00");
    same(&rows_of(daily, "entertainment")["total"], "60.00");
    // groceries grew from 250.00 to 300.00: +20 %; the rent did not change; a subscription is new
    same(&rows_of(daily, "groceries")["change_pct"], "20");
    same(&rows_of(fixed, "rent_mortgage")["change_pct"], "0");
    assert!(rows_of(fixed, "subscriptions")["change_pct"].is_null());
    // the app's five biggest: 600, 300, 60, 50, 15
    let biggest: Vec<&str> = answer["categories"]["biggest"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["category"]["key"].as_str().unwrap())
        .collect();
    assert_eq!(
        biggest,
        [
            "rent_mortgage",
            "groceries",
            "entertainment",
            "taxi",
            "subscriptions"
        ]
    );
    assert_eq!(
        answer["categories"]["savings"],
        Value::Null,
        "the transfer is not spending"
    );
    // by group: income 2000, fixed 615, flexible 410
    let plan = answer["plan"]["groups"].as_array().unwrap();
    let actual = |name: &str| {
        plan.iter()
            .find(|group| group["group"] == name)
            .unwrap_or_else(|| panic!("plan group {name}"))["actual"]
            .clone()
    };
    same(&actual("income"), "2000.00");
    same(&actual("fixed"), "615.00");
    same(&actual("flexible"), "410.00");
    // purchases of three products at a 10 % higher price each month: the index rises by 21 %
    let inflation = &answer["personal_inflation"];
    assert_eq!(inflation["available"], true, "{answer}");
    let usd = &inflation["currencies"][0];
    same(&usd["change_pct"], "21");
    assert_eq!(usd["span_months"], 2);
    assert_eq!(usd["products_counted"], 3);
    assert_eq!(usd["first_month"], calendar.key(3));
    assert_eq!(usd["last_month"], calendar.key(1));
}

#[test]
fn the_running_month_shows_what_is_still_unpaid() {
    let (demo, calendar, _) = start();
    let answer = demo.cli.ok(&["month"]);
    assert_eq!(answer["relation"], "current");
    assert_eq!(answer["month"], json!(calendar.key(0)));
    assert_eq!(answer["missing"], json!([]), "{answer}");
    // income 2000.00; spent 100 + 50 + 20 = 170.00; left 1830.00
    same(&answer["result"]["this_month"]["income"], "2000.00");
    same(&answer["result"]["this_month"]["spent"], "170.00");
    same(&answer["result"]["this_month"]["left"], "1830.00");
    // the month before is the finished one worked out above
    same(&answer["result"]["previous_month"]["spent"], "1025.00");
    // (12 + 850 + 1025) / 3: the months before the records began do not count.
    same(
        &answer["result"]["average_spent_per_finished_month"],
        "629.00",
    );
    let daily = group(&answer, "daily");
    same(&daily["total"], "170.00");
    same(&rows_of(daily, "groceries")["total"], "150.00");
    same(&rows_of(daily, "taxi")["total"], "20.00");
    assert!(
        rows_of(daily, "taxi").get("change_pct").is_none(),
        "a part of a month has no change"
    );
    // paid last month, nothing yet: the rent and the subscription, and the entertainment
    let mut silent: Vec<String> = answer["categories"]["no_spending_yet"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["category"]["key"].as_str().unwrap().to_owned())
        .collect();
    silent.sort();
    assert_eq!(silent, ["entertainment", "rent_mortgage", "subscriptions"]);
    // limits: groceries 150 of 200 (near), taxi 20 of 15 (over by 5), entertainment 0 of 100
    assert_eq!(answer["limits_checked"], 3);
    let over = answer["limits_over"].as_array().unwrap();
    assert_eq!(over.len(), 1, "{over:?}");
    assert_eq!(over[0]["target"]["category"]["key"], "taxi");
    same(&over[0]["spent"], "20.00");
    same(&over[0]["remaining"], "-5.00");
    assert_eq!(over[0]["currency"], "USD");
    assert_eq!(answer["pace"]["day"], json!(calendar.today.day()));
}

#[test]
fn accounts_carry_the_balances_worked_out_by_hand() {
    let (demo, _, _) = start();
    let answer = demo.cli.ok(&["accounts"]);
    assert_eq!(answer["base_currency"], "USD");
    let find = |name: &str| {
        answer["accounts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|account| account["name"] == name)
            .unwrap_or_else(|| panic!("no account {name}"))
            .clone()
    };
    // card: income 1900 + 2000 + 2000 = 5900; spent 12 + 850 + 1025 + 170 = 2057; to savings 200
    same(&find("Card")["balance"]["own"], "3643.00");
    same(&find("Savings")["balance"]["own"], "200.00");
    same(&find("Main bank")["balance"]["own"], "0");
    same(
        &find("Main bank")["balance"]["with_sub_accounts"],
        "3843.00",
    );
    same(&find("Cash")["balance"]["own"], "0");
    same(&answer["net_worth"]["net"], "3843.00");
}

#[test]
fn operations_page_through_every_row_once() {
    let (demo, _, booked) = start();
    // every booked operation has its own note: a-p3-... a-p0-...
    let (rows, total, pages) = all_rows(&demo, &[], 5);
    assert_eq!(total as usize, booked, "the app counts what was booked");
    assert_eq!(rows.len(), booked);
    assert!(pages >= 4, "{pages} pages of 5 for {booked} rows");
    let mut ids: Vec<&str> = rows.iter().map(|row| row["id"].as_str().unwrap()).collect();
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), booked, "no row twice");
    let mut notes: Vec<&str> = rows
        .iter()
        .map(|row| row["note"].as_str().unwrap())
        .collect();
    notes.sort_unstable();
    assert_eq!(
        notes.iter().filter(|note| note.starts_with("a-p")).count(),
        booked
    );
    for wanted in [
        "a-p3-groceries-lines",
        "a-p0-taxi",
        "a-p1-to-savings",
        "a-p2-salary",
    ] {
        assert!(notes.contains(&wanted), "{wanted} was lost");
    }
    // one month, by the money date and by the period
    let month = demo.cli.ok(&[
        "operations",
        "--month",
        &Calendar::now().key(1),
        "--limit",
        "100",
    ]);
    assert_eq!(month["total"], 9, "p1 has nine operations");
    let by_period = demo.cli.ok(&[
        "operations",
        "--month",
        &Calendar::now().key(1),
        "--by-period",
        "--limit",
        "100",
    ]);
    assert_eq!(by_period["total"], 9);
    // an expense line shows its total and quantity
    let lines = demo
        .cli
        .ok(&["operations", "--search", "a-p2-groceries-lines"]);
    let items = &lines["operations"][0]["items"];
    same(&items[0]["line_total"], "4.40");
    same(&items[0]["quantity"], "2");
    assert_eq!(items[2]["title"], "Rice 1kg");
}

#[test]
fn budget_regular_and_products_read_what_was_built() {
    let (demo, _, _) = start();
    let budget = demo.cli.ok(&["budget"]);
    let limits = budget["limits"].as_array().unwrap();
    assert_eq!(limits.len(), 3);
    let limit_of = |key: &str| {
        limits
            .iter()
            .find(|row| row["target"]["category"]["key"] == key)
            .unwrap_or_else(|| panic!("no limit {key}"))
    };
    same(&limit_of("groceries")["spent"], "150.00");
    same(&limit_of("groceries")["remaining"], "50.00");
    assert_eq!(limit_of("groceries")["over"], false);
    same(&limit_of("taxi")["remaining"], "-5.00");
    assert_eq!(limit_of("taxi")["over"], true);
    same(&limit_of("entertainment")["spent"], "0");

    let regular = demo.cli.ok(&["regular", "--days", "60"]);
    let names: Vec<&str> = regular["automations"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|automation| automation["name"].as_str())
        .collect();
    assert!(
        names.contains(&"Rent") && names.contains(&"Streaming"),
        "{names:?}"
    );
    let rent = regular["automations"]
        .as_array()
        .unwrap()
        .iter()
        .find(|automation| automation["name"] == "Rent")
        .unwrap();
    same(&rent["books"]["money"]["amount"], "600.00");
    // a payment that falls due is signed: money going out is negative
    assert_eq!(rent["books"]["account"]["name"], "Card");
    let due = regular["due"].as_array().unwrap();
    for (title, amount) in [("Rent", "-600.00"), ("Streaming", "-15.00")] {
        let found: Vec<&Value> = due.iter().filter(|item| item["title"] == title).collect();
        assert!(
            !found.is_empty(),
            "{title} falls due within 60 days: {due:?}"
        );
        same(&found[0]["money"]["amount"], amount);
    }

    let products = demo.cli.ok(&["products"]);
    assert_eq!(products["total"], 3);
    let milk = demo.cli.ok(&["products", "Milk"]);
    assert_eq!(milk["purchase_count"], 3, "{milk}");
}

#[test]
fn the_three_kinds_of_add_are_read_back_and_a_category_change_can_be_undone() {
    let (demo, _, booked) = start();
    let expense = demo.cli.ok(&[
        "add",
        "expense",
        "--account",
        "Card",
        "--amount",
        "7.77",
        "--currency",
        "USD",
        "--category",
        "Groceries",
        "--note",
        "a-new-expense",
    ]);
    same(&expense["added"]["money"]["amount"], "7.77");
    let income = demo.cli.ok(&[
        "add",
        "income",
        "--account",
        "Cash",
        "--amount",
        "100",
        "--currency",
        "USD",
        "--category",
        "Salary",
        "--note",
        "a-new-income",
    ]);
    same(&income["added"]["money"]["amount"], "100.00");
    let moved = demo.cli.ok(&[
        "add",
        "transfer",
        "--from",
        "Card",
        "--to",
        "Cash",
        "--amount",
        "50",
        "--currency",
        "USD",
        "--note",
        "a-new-transfer",
    ]);
    assert_eq!(moved["added"]["to"]["name"], "Cash");
    for (note, kind) in [
        ("a-new-expense", "payment"),
        ("a-new-income", "topup"),
        ("a-new-transfer", "transfer"),
    ] {
        let read = demo.cli.ok(&["operations", "--search", note]);
        assert_eq!(read["total"], 1, "{note}");
        assert_eq!(read["operations"][0]["kind"], kind);
    }
    assert_eq!(
        demo.cli.ok(&["operations", "--limit", "1"])["total"],
        json!(booked + 3)
    );
    // card: 3643.00 - 7.77 - 50 = 3585.23; cash: 100 + 50 = 150
    let accounts = demo.cli.ok(&["accounts"]);
    let own = |name: &str| {
        accounts["accounts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|account| account["name"] == name)
            .unwrap()["balance"]["own"]
            .clone()
    };
    same(&own("Card"), "3585.23");
    same(&own("Cash"), "150.00");

    // a category change, then its undo call
    let taxi = demo.cli.ok(&["operations", "--search", "a-p0-taxi"]);
    let id = taxi["operations"][0]["id"].as_str().unwrap().to_owned();
    let done = with_owner_yes(&demo, &["categorize", &id, "Entertainment"]).expect("categorized");
    assert_eq!(done["previous"][0]["key"], "taxi");
    assert_eq!(
        done["undo_call"]["args"]["changes"][0]["categories"],
        json!(["taxi"])
    );
    let now = demo.cli.ok(&["operations", "--search", "a-p0-taxi"]);
    assert_eq!(
        now["operations"][0]["categories"][0]["key"],
        "entertainment"
    );
    let undo_args = done["undo_call"]["args"].to_string();
    with_owner_yes(
        &demo,
        &["call", "set_transaction_categories", "--args", &undo_args],
    )
    .expect("undone");
    let back = demo.cli.ok(&["operations", "--search", "a-p0-taxi"]);
    assert_eq!(back["operations"][0]["categories"][0]["key"], "taxi");
}

#[test]
fn refusals_are_clear_and_change_nothing() {
    let (demo, _, booked) = start();
    for (args, code) in [
        (
            vec![
                "add",
                "expense",
                "--account",
                "Card",
                "--amount",
                "-5",
                "--currency",
                "USD",
            ],
            "BAD_ARGS",
        ),
        (
            vec![
                "add",
                "expense",
                "--account",
                "Card",
                "--amount",
                "5",
                "--currency",
                "EUR",
            ],
            "CURRENCY_MISMATCH",
        ),
        (
            vec![
                "add",
                "expense",
                "--account",
                "Nowhere",
                "--amount",
                "5",
                "--currency",
                "USD",
            ],
            "NOT_FOUND",
        ),
        (
            vec![
                "add",
                "expense",
                "--account",
                "Card",
                "--to",
                "Cash",
                "--amount",
                "5",
                "--currency",
                "USD",
            ],
            "BAD_ARGS",
        ),
        (
            vec![
                "add",
                "expense",
                "--account",
                "Card",
                "--amount",
                "5",
                "--currency",
                "UDS",
            ],
            "UNKNOWN_CURRENCY",
        ),
        (
            vec![
                "add",
                "expense",
                "--account",
                "Card",
                "--amount",
                "5",
                "--currency",
                "USD",
                "--item",
                "Milk=2.50*2",
            ],
            "BAD_ARGS",
        ),
        (
            vec![
                "add",
                "transfer",
                "--from",
                "Card",
                "--to",
                "Card",
                "--amount",
                "5",
                "--currency",
                "USD",
            ],
            "BAD_ARGS",
        ),
    ] {
        let error = demo.cli.run(&args).expect_err(&format!("{args:?}"));
        assert_eq!(error.code, code, "{args:?}: {}", error.to_json());
    }
    assert_eq!(
        demo.cli.ok(&["operations", "--limit", "1"])["total"],
        json!(booked)
    );
}

/// With `KOPEK_VAULT_A_OUT` set to a folder, the answers an agent reads are saved there.
#[test]
fn the_answers_of_vault_a_can_be_saved_for_an_analysis() {
    let Some(folder) = std::env::var_os("KOPEK_VAULT_A_OUT") else {
        return;
    };
    let (demo, calendar, _) = start();
    let previous = calendar.key(1);
    for (file, args) in [
        ("vault-a-month.json", vec!["month"]),
        (
            "vault-a-month-previous.json",
            vec!["month", previous.as_str()],
        ),
        ("vault-a-budget.json", vec!["budget"]),
        ("vault-a-regular.json", vec!["regular", "--days", "60"]),
        ("vault-a-products.json", vec!["products"]),
        ("vault-a-product-milk.json", vec!["products", "Milk 1l"]),
    ] {
        let answer = demo.cli.ok(&args);
        let path = std::path::Path::new(&folder).join(file);
        std::fs::write(path, serde_json::to_string_pretty(&answer).unwrap() + "\n").unwrap();
    }
}
