//! The reading commands (spec `vault-cli-use`, F3): accounts, categories,
//! operations, budget, regular payments, products. They pick, filter and
//! rename; no money is added or compared here (F1).

use serde_json::{Map, Value, json};

use crate::calls::{Calls, areas_to_switch_on};
use crate::catalog::{self, Account, Category, category_label};
use crate::error::CliError;
use crate::localtime::{self, Zone};
use crate::names::{Strictness, resolve};

/// Rows an answer carries unless the agent asks for more.
pub const DEFAULT_LIMIT: u32 = 20;
/// The most rows one answer carries.
pub const MAX_LIMIT: u32 = 100;

/// A currency code in upper case, the one form the client prints everywhere.
pub fn upper(code: &Value) -> Value {
    code.as_str()
        .map_or_else(|| code.clone(), |text| json!(text.to_uppercase()))
}

/// One part that could not be read: the area to switch on, or what failed.
pub fn missing_entry(part: &str, command: &str, error: &CliError, readable: &[String]) -> Value {
    if error.code == "AGENT_FORBIDDEN" {
        json!({
            "part": part,
            "command": command,
            "reason": "no read right",
            "switch_on": areas_to_switch_on(command, readable),
        })
    } else {
        json!({ "part": part, "command": command, "error": error.to_json() })
    }
}

/// A read whose failure is a `missing` entry instead of the end of the answer.
pub fn part<T: Calls>(
    calls: &mut T,
    missing: &mut Vec<Value>,
    readable: &mut Option<Vec<String>>,
    part: &str,
    command: &str,
    args: &Value,
) -> Option<Value> {
    match calls.call(command, args) {
        Ok(value) => Some(value),
        Err(error) => {
            let areas = readable.get_or_insert_with(|| calls.readable_areas());
            missing.push(missing_entry(part, command, &error, areas));
            None
        }
    }
}

/// The accounts for naming; a list that cannot be read is a `missing` entry, not silence.
pub fn account_names<T: Calls>(
    calls: &mut T,
    missing: &mut Vec<Value>,
    readable: &mut Option<Vec<String>>,
) -> Vec<Account> {
    part(
        calls,
        missing,
        readable,
        "account names",
        "list_stores",
        &json!({}),
    )
    .map(|answer| catalog::parse_accounts(&answer))
    .unwrap_or_default()
}

/// The categories for naming; a list that cannot be read is a `missing` entry, not silence.
pub fn category_names<T: Calls>(
    calls: &mut T,
    missing: &mut Vec<Value>,
    readable: &mut Option<Vec<String>>,
) -> Vec<Category> {
    part(
        calls,
        missing,
        readable,
        "category names",
        "list_categories",
        &json!({}),
    )
    .map(|answer| catalog::parse_categories(&answer))
    .unwrap_or_default()
}

/// The accounts with the balances the app gives, and the app's own net worth.
/// Nothing is added here: every figure is one the app computed.
pub fn accounts(calls: &mut impl Calls, with_archived: bool) -> Result<Value, CliError> {
    let list = catalog::accounts(calls)?;
    let mut missing = Vec::new();
    let mut readable = None;
    let worth = part(
        calls,
        &mut missing,
        &mut readable,
        "net worth",
        "get_net_worth",
        &json!({}),
    );
    let tree = part(
        calls,
        &mut missing,
        &mut readable,
        "balances",
        "get_store_tree",
        &json!({}),
    );
    let mut shown = Vec::new();
    match &tree {
        Some(nodes) => flatten(nodes, &list, with_archived, &mut shown),
        None => shown.extend(
            list.iter()
                .filter(|account| with_archived || !account.archived)
                .map(|account| account.to_json(&list)),
        ),
    }
    let mut answer = json!({
        "count": shown.len(),
        "base_currency": worth.as_ref().map_or(Value::Null, |worth| upper(&worth["base_currency"])),
        "accounts": shown,
    });
    if let Some(worth) = worth {
        answer["net_worth"] = json!({
            "net": worth["net"],
            "financial": worth["financial"],
            "non_financial": worth["non_financial"],
            "receivables": worth["receivables"],
            "liabilities": worth["liabilities"],
            "payables": worth["payables"],
        });
    }
    if shown_without_rate(&answer["accounts"]) {
        answer["no_rate_note"] = json!(
            "a holding marked `\"has_rate\": false` has no rate in the app: its `value` is 0 and it is left out of every balance and of the net worth. Say so when you quote a total"
        );
    }
    if answer["base_currency"].is_null() {
        answer["base_currency_note"] = json!(
            "the base currency is unknown (the net worth could not be read): `balance` figures are in the app's base currency, whose name this answer cannot give"
        );
    }
    if !missing.is_empty() {
        answer["missing"] = json!(missing);
    }
    Ok(answer)
}

/// The app's own text for zero: digits that are all 0, with a point or a sign (no arithmetic).
fn is_zero_text(figure: &Value) -> bool {
    figure.as_str().is_some_and(|text| {
        let text = text.trim_start_matches('-');
        text.contains('0') && text.chars().all(|sign| sign == '0' || sign == '.')
    })
}

fn shown_without_rate(accounts: &Value) -> bool {
    accounts.as_array().into_iter().flatten().any(|account| {
        account["holds_with_sub_accounts"]
            .as_array()
            .into_iter()
            .flatten()
            .any(|hold| hold["has_rate"] == json!(false))
    })
}

fn flatten(nodes: &Value, list: &[Account], with_archived: bool, out: &mut Vec<Value>) {
    for node in nodes.as_array().into_iter().flatten() {
        let store = &node["store"];
        if store["archived"].as_bool().unwrap_or(false) && !with_archived {
            continue;
        }
        let id = store["id"].as_str().unwrap_or_default();
        let known = list.iter().find(|account| account.id == id);
        let mut row = known.map_or_else(
            || json!({ "id": id, "name": store["name"], "kind": store["kind"] }),
            |account| account.to_json(list),
        );
        row["balance"] = json!({
            "own": node["own_base"],
            "with_sub_accounts": node["subtree_base"],
        });
        row["holds_with_sub_accounts"] = json!(
            node["balances"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|held| {
                    let mut hold = json!({
                        "currency": upper(&held["asset"]["symbol"]),
                        "quantity": held["quantity"],
                        "value": held["value_base"],
                    });
                    if is_zero_text(&held["value_base"]) && !is_zero_text(&held["quantity"]) {
                        hold["has_rate"] = json!(false);
                    }
                    hold
                })
                .collect::<Vec<_>>()
        );
        row["last_operation_at"] = node["last_tx_at"].clone();
        out.push(row);
        flatten(&node["children"], list, with_archived, out);
    }
}

pub fn categories(calls: &mut impl Calls) -> Result<Value, CliError> {
    let list = catalog::categories(calls)?;
    let shown: Vec<Value> = list.iter().map(Category::to_json).collect();
    Ok(json!({ "count": shown.len(), "categories": shown }))
}

#[derive(Debug, Default, Clone)]
pub struct OperationsArgs {
    pub month: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub account: Option<String>,
    pub category: Option<String>,
    pub search: Option<String>,
    pub kind: Option<String>,
    pub limit: Option<u32>,
    pub offset: u32,
    /// Match the month or the days by the operation's period, not by its money date.
    pub by_period: bool,
}

/// The app's name of an operation kind; `expense`, `income` are the everyday words.
pub fn kind_of(word: &str) -> Result<&'static str, CliError> {
    match word.to_lowercase().as_str() {
        "expense" | "payment" => Ok("payment"),
        "income" | "topup" => Ok("topup"),
        "transfer" => Ok("transfer"),
        "convert" | "exchange" => Ok("convert"),
        other => Err(CliError::new(
            "BAD_ARGS",
            format!("unknown --kind `{other}`: expense, income, transfer or convert"),
        )),
    }
}

/// `YYYY-MM` as the first and last day.
pub fn month_days(text: &str) -> Result<(String, String), CliError> {
    let (year, month) = localtime::parse_month(text).ok_or_else(|| {
        CliError::new(
            "BAD_ARGS",
            format!("`{text}` is not a month: use YYYY-MM, for example 2026-12"),
        )
    })?;
    Ok((
        format!("{text}-01"),
        format!("{text}-{:02}", localtime::days_in_month(year, month)),
    ))
}

fn limit_of(requested: Option<u32>) -> Result<u32, CliError> {
    match requested {
        None => Ok(DEFAULT_LIMIT),
        Some(0) => Err(CliError::new("BAD_ARGS", "--limit must be at least 1")),
        Some(limit) => Ok(limit.min(MAX_LIMIT)),
    }
}

pub fn operations(calls: &mut impl Calls, args: &OperationsArgs) -> Result<Value, CliError> {
    let limit = limit_of(args.limit)?;
    let mut filter = Map::new();
    if args.month.is_some() && (args.from.is_some() || args.to.is_some()) {
        return Err(CliError::new(
            "BAD_ARGS",
            "give --month or --from/--to, not both",
        ));
    }
    let (from, to) = match &args.month {
        Some(month) => {
            let (from, to) = month_days(month)?;
            (Some(from), Some(to))
        }
        None => (args.from.clone(), args.to.clone()),
    };
    for (flag, day) in [("--from", &from), ("--to", &to)] {
        if let Some(day) = day.as_deref().filter(|day| !localtime::is_day(day)) {
            return Err(CliError::new(
                "BAD_ARGS",
                format!("{flag} `{day}` is not a day: use YYYY-MM-DD"),
            ));
        }
    }
    if args.by_period {
        let (Some(from), Some(to)) = (&from, &to) else {
            return Err(CliError::new(
                "BAD_ARGS",
                "--by-period needs --month, or both --from and --to",
            ));
        };
        filter.insert("period".into(), json!({ "from": from, "to": to }));
    } else {
        filter.extend([
            ("from".to_owned(), json!(from)),
            ("to".to_owned(), json!(to)),
        ]);
    }
    let zone = calls.zone();
    let mut missing = Vec::new();
    let mut readable = None;
    let known_accounts = account_names(calls, &mut missing, &mut readable);
    if args.account.is_some() && known_accounts.is_empty() {
        return Err(CliError::new(
            "NOT_FOUND",
            "the account names could not be read, so `--account` cannot be resolved; see `missing`, or give the id",
        )
        .with_details(json!({ "missing": missing })));
    }
    if let Some(wanted) = &args.account {
        let candidates: Vec<_> = known_accounts.iter().map(Account::candidate).collect();
        let found = resolve("account", wanted, &candidates, Strictness::Partial)?;
        filter.insert(
            "scope".into(),
            json!({ "store_ids": [found.id], "include_children": true }),
        );
    }
    let known_categories = category_names(calls, &mut missing, &mut readable);
    if let Some(wanted) = &args.category {
        if known_categories.is_empty() {
            return Err(CliError::new(
                "NOT_FOUND",
                "the category names could not be read, so `--category` cannot be resolved; see `missing`",
            )
            .with_details(json!({ "missing": missing })));
        }
        let candidates: Vec<_> = known_categories.iter().map(Category::candidate).collect();
        let found = resolve("category", wanted, &candidates, Strictness::Partial)?;
        filter.insert("category".into(), json!(found.id));
    }
    if let Some(text) = &args.search {
        filter.insert("text".into(), json!(text));
    }
    if let Some(kind) = &args.kind {
        filter.insert("kinds".into(), json!([kind_of(kind)?]));
    }
    // Card purchases are the crypto module's data: without that right they are named, not asked for.
    let with_purchases = readable
        .get_or_insert_with(|| calls.readable_areas())
        .iter()
        .any(|area| area == "crypto");
    if !with_purchases {
        missing.push(json!({
            "part": "card purchases of the crypto module, if there are any",
            "command": "list_transactions_page",
            "reason": "no read right",
            "switch_on": ["crypto"],
        }));
    }
    let page = calls.call(
        "list_transactions_page",
        &json!({ "filter": filter, "offset": args.offset, "limit": limit, "purchases": with_purchases }),
    )?;
    let items = page["items"].as_array().cloned().unwrap_or_default();
    let mut rows: Vec<Value> = items
        .iter()
        .map(|item| operation_row(item, &known_accounts, &known_categories, &zone))
        .collect();
    // `at` is a purchase's place among all the rows of the page, in ascending order.
    for purchase in page["purchases"].as_array().into_iter().flatten() {
        let place = purchase["at"]
            .as_u64()
            .and_then(|at| usize::try_from(at).ok())
            .map_or(rows.len(), |at| at.min(rows.len()));
        rows.insert(
            place,
            card_purchase_row(&purchase["row"], &known_categories),
        );
    }
    let shown = rows.len() as u64;
    let total = page["total"].as_u64().unwrap_or(shown);
    let end = u64::from(args.offset) + shown;
    let mut answer = json!({
        "total": total,
        "offset": args.offset,
        "limit": limit,
        "shown": shown,
        "more": end < total,
        "month_counted_by": if args.by_period { "the operation's period" } else { "the money date (the day of the operation)" },
        "time_zone": zone.to_json(),
        "operations": rows,
    });
    if end < total {
        answer["next_offset"] = json!(end);
    }
    if !missing.is_empty() {
        answer["missing"] = json!(missing);
    }
    Ok(answer)
}

fn account_name(accounts: &[Account], reference: &Value) -> Value {
    if let Some(id) = reference["store"].as_str() {
        let name = accounts
            .iter()
            .find(|account| account.id == id)
            .map_or(id, |account| account.name.as_str());
        return json!({ "id": id, "name": name });
    }
    if let Some(text) = reference["raw"].as_str() {
        return json!({ "name": text });
    }
    if let Some(contact) = reference["contact"]["contact_id"].as_str() {
        return json!({ "contact_id": contact });
    }
    Value::Null
}

fn stored_account(accounts: &[Account], id: &Value) -> Value {
    account_name(accounts, &json!({ "store": id }))
}

fn money(amount: &Value, asset: &Value) -> Value {
    json!({ "amount": amount, "currency": upper(&asset["symbol"]) })
}

/// A purchase by a crypto card, which the app keeps in the crypto module: the price in the shop's
/// currency and what the budget counts for it (negative for a refund).
fn card_purchase_row(row: &Value, categories: &[Category]) -> Value {
    json!({
        "id": row["event_id"],
        "date": row["day"],
        "kind": "card_purchase",
        "account": { "id": row["store_id"], "name": row["store_name"] },
        "counterparty": { "name": row["shop"], "city": row["city"] },
        "money": { "amount": row["price"], "currency": upper(&row["price_currency"]) },
        "counted_in_budget": { "amount": row["value"], "currency": upper(&row["currency"]) },
        "refund": row["refund"],
        "state": row["state"],
        "categories": row["categories"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|key| category_label(categories, key))
            .collect::<Vec<_>>(),
        "categories_guessed": row["categories_guessed"],
    })
}

/// One operation as the app says it: its kind, its own amount in its own currency,
/// the categories it carries. Nothing is guessed: a transfer carries none, and a
/// refund is whatever kind the app stored.
pub fn operation_row(
    item: &Value,
    accounts: &[Account],
    categories: &[Category],
    zone: &Zone,
) -> Value {
    let Some((kind, body)) = item.as_object().and_then(|map| map.iter().next()) else {
        return json!({ "unreadable": true });
    };
    let meta = &body["meta"];
    let mut row = json!({
        "id": meta["id"],
        "date": zone.day(meta["timestamp"].as_str().unwrap_or_default()),
        "kind": kind,
        "note": meta["comment"],
        "categories": meta["categories"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|key| category_label(categories, key))
            .collect::<Vec<_>>(),
    });
    match kind.as_str() {
        "payment" | "topup" => {
            row["account"] = stored_account(accounts, &body["store_id"]);
            row["money"] = money(&body["amount"], &body["asset"]);
            let counterpart = if kind == "payment" { "to" } else { "from" };
            if !body[counterpart].is_null() {
                row["counterparty"] = account_name(accounts, &body[counterpart]);
            }
            if let Some(parts) = body["parts"].as_array().filter(|parts| !parts.is_empty()) {
                row["received_in_parts"] = received_parts(parts, accounts, &body["asset"], zone);
            }
        }
        "transfer" => {
            row["from"] = account_name(accounts, &body["from"]);
            row["to"] = account_name(accounts, &body["to"]);
            row["money"] = money(&body["amount"], &body["asset"]);
        }
        "convert" => {
            row["from"] = json!({
                "account": account_name(accounts, &body["from"]["account"]),
                "money": money(&body["from"]["amount"], &body["from"]["asset"]),
            });
            row["to"] = json!({
                "account": account_name(accounts, &body["to"]["account"]),
                "money": money(&body["to"]["amount"], &body["to"]["asset"]),
            });
            if let Some(parts) = body["to_parts"]
                .as_array()
                .filter(|parts| !parts.is_empty())
            {
                row["received_in_parts"] =
                    received_parts(parts, accounts, &body["to"]["asset"], zone);
            }
        }
        _ => {
            row["detail"] = json!("a trade, a position or an adjustment: read it in the app");
        }
    }
    if let Some(receipt_currency) = meta["receipt"]["currency"].as_str() {
        row["receipt"] = json!({
            "amount": meta["receipt"]["amount"],
            "currency": receipt_currency.to_uppercase(),
            "note": "what the receipt names, in its own currency: an annotation, the money paid is `money`",
        });
    }
    if let Some(lines) = meta["items"].as_array().filter(|lines| !lines.is_empty()) {
        let currency = match meta["receipt"]["currency"].as_str() {
            Some(receipt) => json!(receipt.to_uppercase()),
            None => upper(&body["asset"]["symbol"]),
        };
        row["items"] = json!(
            lines
                .iter()
                .map(|line| json!({
                    "title": line["title"],
                    "line_total": line["price"],
                    "quantity": line["quantity"],
                    "currency": currency,
                }))
                .collect::<Vec<_>>()
        );
    }
    if !body["fee"].is_null() {
        row["fee"] = body["fee"].clone();
    }
    row
}

/// The accounts an income or an exchange was received on, one entry for each.
fn received_parts(parts: &[Value], accounts: &[Account], asset: &Value, zone: &Zone) -> Value {
    json!(
        parts
            .iter()
            .map(|part| {
                let mut entry = json!({
                    "account": stored_account(accounts, &part["store_id"]),
                    "money": money(&part["amount"], asset),
                });
                if let Some(stamp) = part["timestamp"].as_str() {
                    entry["date"] = json!(zone.day(stamp));
                }
                entry
            })
            .collect::<Vec<_>>()
    )
}

fn is_negative(amount: &Value) -> bool {
    amount
        .as_str()
        .is_some_and(|text| text.trim_start().starts_with('-'))
}

fn target_label(target: &Value, categories: &[Category]) -> Value {
    if let Some(key) = target["category"].as_str() {
        return json!({ "category": category_label(categories, key) });
    }
    target.clone()
}

/// One limit as the app measured it: its target and period, what is spent against it, and
/// whether it is over. Shared by `budget` and `month`.
pub fn limit_row(status: &Value, categories: &[Category]) -> Value {
    json!({
        "id": status["budget"]["id"],
        "target": target_label(&status["budget"]["target"], categories),
        "period": status["budget"]["period"],
        "period_start": status["period_start"],
        "period_end": status["period_end"],
        "limit": status["budget"]["limit"],
        "currency": upper(&status["budget"]["currency"]),
        "spent": status["spent"],
        "remaining": status["remaining"],
        "used_ratio": status["used"],
        "over": is_negative(&status["remaining"]),
        "not_valued": status["not_valued"],
    })
}

/// The limits and the month's plan.
pub fn budget(calls: &mut impl Calls, month: Option<&str>) -> Result<Value, CliError> {
    let zone = calls.zone();
    let current = zone.today()[..7].to_owned();
    let wanted = month.map_or_else(|| current.clone(), str::to_owned);
    month_days(&wanted)?;
    let mut missing = Vec::new();
    let mut readable = None;
    let categories = category_names(calls, &mut missing, &mut readable);
    let mut answer = json!({ "month": wanted, "time_zone": zone.to_json() });
    if wanted == current {
        if let Some(statuses) = part(
            calls,
            &mut missing,
            &mut readable,
            "limits",
            "get_budget_status",
            &json!({}),
        ) {
            let rows: Vec<Value> = statuses
                .as_array()
                .into_iter()
                .flatten()
                .filter(|status| status["budget"]["active"].as_bool().unwrap_or(true))
                .map(|status| limit_row(status, &categories))
                .collect();
            answer["limits"] = json!(rows);
        }
    } else {
        answer["limits"] = Value::Null;
        answer["limits_note"] =
            json!("limits are measured for the running period only; ask for the current month");
    }
    if let Some(summary) = part(
        calls,
        &mut missing,
        &mut readable,
        "month plan",
        "get_month_summary",
        &json!({ "month": wanted }),
    ) {
        let mut summary = summary;
        summary["currency"] = upper(&summary["currency"]);
        answer["plan"] = summary;
    }
    if !missing.is_empty() {
        answer["missing"] = json!(missing);
    }
    Ok(answer)
}

/// What a template books: its kind, every account it touches (a transfer both, an exchange both
/// sides, an income all the accounts it is received on), its money and categories.
fn books_of(template: &Value) -> Value {
    let mut books = json!({
        "kind": template["kind"],
        "money": template["money"],
        "categories": template["categories"],
    });
    for field in ["account", "from", "to", "received_in_parts"] {
        if !template[field].is_null() {
            books[field] = template[field].clone();
        }
    }
    books
}

/// What is planned and what falls due.
pub fn regular(calls: &mut impl Calls, days: Option<u32>) -> Result<Value, CliError> {
    let mut missing = Vec::new();
    let mut readable = None;
    let zone = calls.zone();
    let accounts = account_names(calls, &mut missing, &mut readable);
    let categories = category_names(calls, &mut missing, &mut readable);
    let mut answer = json!({ "time_zone": zone.to_json() });
    if let Some(list) = part(
        calls,
        &mut missing,
        &mut readable,
        "regular payments",
        "list_automations",
        &json!({}),
    ) {
        let rows: Vec<Value> = list
            .as_array()
            .into_iter()
            .flatten()
            .map(|automation| {
                let template =
                    operation_row(&automation["template"], &accounts, &categories, &zone);
                json!({
                    "id": automation["id"],
                    "name": automation["name"],
                    "active": automation["active"],
                    "schedule": automation["schedule"],
                    "starts_at": automation["starts_at"],
                    "last_planned_at": automation["last_planned_at"],
                    "books": books_of(&template),
                })
            })
            .collect();
        answer["automations"] = json!(rows);
    }
    let window = days.unwrap_or(30).clamp(1, 366);
    if let Some(due) = part(
        calls,
        &mut missing,
        &mut readable,
        "due soon",
        "get_upcoming",
        &json!({ "days": window }),
    ) {
        answer["due_days"] = json!(window);
        answer["due"] = json!(
            due.as_array()
                .into_iter()
                .flatten()
                .map(|item| {
                    let mut row = json!({
                        "date": item["date"],
                        "kind": item["kind"],
                        "title": item["title"],
                        "estimated": item["estimated"],
                    });
                    if !item["amount"].is_null() {
                        row["money"] = money(&item["amount"], &item["asset"]);
                    }
                    if !item["shortfall"].is_null() {
                        row["shortfall"] = item["shortfall"].clone();
                    }
                    if let Some(id) = item["store_id"].as_str() {
                        row["account"] = stored_account(&accounts, &json!(id));
                    }
                    row
                })
                .collect::<Vec<_>>()
        );
    }
    if !missing.is_empty() {
        answer["missing"] = json!(missing);
    }
    Ok(answer)
}

/// The directory, or one product with its price history.
pub fn products(
    calls: &mut impl Calls,
    name: Option<&str>,
    limit: Option<u32>,
    with_archived: bool,
) -> Result<Value, CliError> {
    let limit = limit_of(limit)? as usize;
    let all = catalog::products(calls)?;
    let candidates: Vec<crate::names::Candidate> = all
        .iter()
        .map(|product| {
            crate::names::Candidate::new(
                product["id"].as_str().unwrap_or_default(),
                &[product["name"].as_str().unwrap_or_default()],
            )
        })
        .collect();
    let Some(wanted) = name else {
        let listed: Vec<&Value> = all
            .iter()
            .filter(|product| with_archived || !product["archived"].as_bool().unwrap_or(false))
            .collect();
        let rows: Vec<Value> = listed
            .iter()
            .take(limit)
            .map(|product| {
                json!({
                    "id": product["id"],
                    "name": product["name"],
                    "unit": product["unit"],
                    "category": product["category_id"],
                    "archived": product["archived"],
                })
            })
            .collect();
        return Ok(
            json!({ "total": listed.len(), "shown": rows.len(), "more": listed.len() > rows.len(), "products": rows }),
        );
    };
    let found = resolve("product", wanted, &candidates, Strictness::Partial)?;
    let detail = calls.call("get_product_detail", &json!({ "id": found.id }))?;
    let history: Vec<Value> = detail["history"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|currency| {
            let points = currency["points"].as_array().cloned().unwrap_or_default();
            let skipped = points.len().saturating_sub(limit);
            json!({
                "currency": currency["currency"],
                "points_total": points.len(),
                "points": points.into_iter().skip(skipped).collect::<Vec<_>>(),
            })
        })
        .collect();
    Ok(json!({
        "product": detail["product"],
        "purchase_count": detail["purchase_count"],
        "history": history,
        "places": detail["places"],
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::calls::fake::Script;

    fn demo() -> Script {
        Script::default()
            .answer("list_stores", json!([
                { "id": "s-1", "name": "Cash", "kind": "cash", "binding": "any", "parent_id": null, "archived": false, "purpose": "everyday", "crypto_account_id": null },
                { "id": "s-2", "name": "Main bank", "kind": "bank", "binding": "any", "parent_id": null, "archived": false, "purpose": "everyday", "crypto_account_id": null },
            ]))
            .answer("list_categories", json!([
                { "key": "groceries", "name": null, "group": "daily", "parent": null, "archived": false },
                { "key": "transfer", "name": null, "group": "other", "parent": null, "archived": false },
            ]))
    }

    fn payment(id: &str, amount: &str, symbol: &str) -> Value {
        json!({ "payment": {
            "meta": { "id": id, "timestamp": "2026-12-15T12:00:00Z", "comment": "milk", "categories": ["groceries"] },
            "store_id": "s-2", "amount": amount, "asset": { "symbol": symbol }, "to": { "raw": "Corner shop" }, "fee": null,
        }})
    }

    #[test]
    fn operations_name_accounts_and_categories_and_keep_each_currency() {
        let mut script = demo().answer(
            "list_transactions_page",
            json!({ "items": [
                payment("t-1", "12.50", "EUR"),
                { "transfer": { "meta": { "id": "t-2", "timestamp": "2026-12-14T12:00:00Z", "comment": "", "categories": [] },
                    "from": { "store": "s-2" }, "to": { "store": "s-1" }, "amount": "50", "asset": { "symbol": "USD" }, "fee": null } },
            ], "total": 30 }),
        );
        let answer = operations(
            &mut script,
            &OperationsArgs {
                account: Some("main".into()),
                month: Some("2026-12".into()),
                limit: Some(2),
                ..Default::default()
            },
        )
        .unwrap();
        let sent = &script.calls.last().unwrap().1;
        assert_eq!(sent["filter"]["scope"]["store_ids"], json!(["s-2"]));
        assert_eq!(sent["filter"]["from"], "2026-12-01");
        assert_eq!(sent["filter"]["to"], "2026-12-31");
        assert_eq!(answer["total"], 30);
        assert_eq!(answer["more"], true);
        assert_eq!(answer["next_offset"], 2);
        let first = &answer["operations"][0];
        assert_eq!(
            first["money"],
            json!({ "amount": "12.50", "currency": "EUR" })
        );
        assert_eq!(first["account"]["name"], "Main bank");
        assert_eq!(first["categories"][0]["name_ru"], "Продукты");
        let transfer = &answer["operations"][1];
        assert_eq!(transfer["kind"], "transfer");
        assert_eq!(
            transfer["categories"],
            json!([]),
            "a transfer is not given a category"
        );
        assert_eq!(transfer["from"]["name"], "Main bank");
    }

    #[test]
    fn bad_filters_are_bad_args_and_a_partial_name_that_fits_two_is_ambiguous() {
        let mut script = demo();
        for args in [
            OperationsArgs {
                month: Some("2026-13".into()),
                ..Default::default()
            },
            OperationsArgs {
                month: Some("2026-12".into()),
                from: Some("2026-12-01".into()),
                ..Default::default()
            },
            OperationsArgs {
                from: Some("2026-02-30".into()),
                ..Default::default()
            },
            OperationsArgs {
                kind: Some("loan".into()),
                ..Default::default()
            },
            OperationsArgs {
                limit: Some(0),
                ..Default::default()
            },
        ] {
            assert_eq!(
                operations(&mut script, &args).unwrap_err().code,
                "BAD_ARGS",
                "{args:?}"
            );
        }
        let error = operations(
            &mut script,
            &OperationsArgs {
                account: Some("a".into()),
                ..Default::default()
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "AMBIGUOUS", "Cash and Main bank both contain a");
        assert_eq!(
            error.details.unwrap()["candidates"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert_eq!(
            operations(
                &mut script,
                &OperationsArgs {
                    category: Some("zzzz".into()),
                    ..Default::default()
                }
            )
            .unwrap_err()
            .code,
            "NOT_FOUND"
        );
    }

    #[test]
    fn the_limit_is_capped_and_names_stay_readable_without_account_rights() {
        let mut script = Script::default()
            .refuse("list_stores", "AGENT_FORBIDDEN")
            .answer("list_categories", json!([]))
            .answer(
                "list_transactions_page",
                json!({ "items": [payment("t-1", "1", "USD")], "total": 1 }),
            );
        script.readable = vec!["operations".into()];
        let answer = operations(
            &mut script,
            &OperationsArgs {
                limit: Some(5000),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(answer["limit"], MAX_LIMIT);
        assert_eq!(answer["more"], false);
        assert_eq!(answer["missing"][0]["switch_on"], json!(["accounts"]));
        assert_eq!(answer["operations"][0]["account"]["name"], "s-2");
    }

    #[test]
    fn a_limit_over_is_read_from_the_sign_of_what_remains() {
        let mut script = demo()
            .answer("get_budget_status", json!([
                { "budget": { "id": "b-1", "active": true, "target": { "category": "groceries" }, "limit": "100", "currency": "usd", "period": "month" },
                  "spent": "130.00", "remaining": "-30.00", "used": "1.3", "not_valued": false },
                { "budget": { "id": "b-2", "active": true, "target": "total", "limit": "900", "currency": "usd", "period": "month" },
                  "spent": "10", "remaining": "890", "used": "0.01", "not_valued": false },
            ]))
            .refuse("get_month_summary", "AGENT_FORBIDDEN");
        script.readable = vec!["planning".into()];
        let answer = budget(&mut script, None).unwrap();
        assert_eq!(answer["limits"][0]["over"], true);
        assert_eq!(answer["limits"][1]["over"], false);
        assert_eq!(
            answer["limits"][0]["target"]["category"]["name"],
            "Groceries"
        );
        assert_eq!(answer["missing"][0]["part"], "month plan");
        let past = budget(&mut script, Some("2020-01")).unwrap();
        assert!(past["limits"].is_null());
        assert_eq!(
            budget(&mut script, Some("soon")).unwrap_err().code,
            "BAD_ARGS"
        );
    }

    #[test]
    fn a_product_is_found_by_name_and_its_history_is_cut_to_the_limit() {
        let mut script = Script::default()
            .answer("list_products", json!([
                { "id": "p-1", "name": "Milk 1l", "unit": "l", "category_id": "groceries", "archived": false },
                { "id": "p-2", "name": "Milk powder", "unit": null, "category_id": null, "archived": true },
            ]))
            .answer("get_product_detail", json!({ "product": { "id": "p-1" }, "purchase_count": 3,
                "history": [{ "currency": "USD", "points": [{ "date": "d1" }, { "date": "d2" }, { "date": "d3" }] }], "places": [] }));
        let listed = products(&mut script, None, None, false).unwrap();
        assert_eq!(listed["total"], 1);
        assert_eq!(
            products(&mut script, Some("milk"), None, false)
                .unwrap_err()
                .code,
            "AMBIGUOUS"
        );
        let one = products(&mut script, Some("MILK 1L"), Some(2), false).unwrap();
        assert_eq!(one["history"][0]["points_total"], 3);
        assert_eq!(one["history"][0]["points"][0]["date"], "d2");
    }

    #[test]
    fn accounts_carry_the_apps_balances_and_net_worth_and_hide_archived() {
        let node = |id: &str, name: &str, archived: bool, children: Value| {
            json!({ "store": { "id": id, "name": name, "kind": "bank", "archived": archived },
                "own_base": "10.00", "subtree_base": "30.00", "balances": [{ "asset": { "symbol": "usd" }, "quantity": "10", "value_base": "10.00" }],
                "last_tx_at": "2026-12-01T00:00:00Z", "children": children })
        };
        let mut script = demo()
            .answer("get_store_tree", json!([
                node("s-2", "Main bank", false, json!([node("s-9", "Pocket", false, json!([]))])),
                node("s-8", "Old", true, json!([])),
            ]))
            .answer("get_net_worth", json!({ "base_currency": "usd", "net": "900.00", "financial": "950", "non_financial": "0", "receivables": "0", "liabilities": "50", "payables": "0" }));
        let answer = accounts(&mut script, false).unwrap();
        assert_eq!(answer["base_currency"], "USD");
        assert_eq!(answer["count"], 2);
        assert_eq!(
            answer["accounts"][0]["balance"],
            json!({ "own": "10.00", "with_sub_accounts": "30.00" })
        );
        assert_eq!(
            answer["accounts"][0]["holds_with_sub_accounts"][0]["currency"],
            "USD"
        );
        assert_eq!(answer["net_worth"]["net"], "900.00");
        assert_eq!(accounts(&mut script, true).unwrap()["count"], 3);
        let mut limited = demo()
            .answer("get_store_tree", json!([]))
            .refuse("get_net_worth", "AGENT_FORBIDDEN");
        limited.readable = vec!["accounts".into()];
        let answer = accounts(&mut limited, false).unwrap();
        assert_eq!(answer["missing"][0]["switch_on"], json!(["reports"]));
        assert!(answer["base_currency"].is_null());
    }

    #[test]
    fn purchase_lines_carry_their_currency_and_parts_show_every_account() {
        let accounts = catalog::parse_accounts(&json!([
            { "id": "s-1", "name": "Cash", "kind": "cash", "binding": "any" },
            { "id": "s-2", "name": "Main bank", "kind": "bank", "binding": "any" },
        ]));
        let paid = json!({ "payment": { "meta": { "id": "t-1", "timestamp": "2026-12-15T12:00:00Z", "comment": "", "categories": [],
            "receipt": { "amount": "100", "currency": "thb" },
            "items": [{ "title": "Rice", "price": "40", "quantity": "2" }] },
            "store_id": "s-1", "amount": "3.00", "asset": { "symbol": "usd" }, "to": null, "fee": null } });
        let row = operation_row(&paid, &accounts, &[], &Zone::os());
        assert_eq!(row["items"][0]["currency"], "THB", "the receipt's currency");
        let without = json!({ "payment": { "meta": { "id": "t-2", "timestamp": "2026-12-15T12:00:00Z", "comment": "", "categories": [],
            "items": [{ "title": "Rice", "price": "3" }] }, "store_id": "s-1", "amount": "3.00", "asset": { "symbol": "usd" } } });
        assert_eq!(
            operation_row(&without, &accounts, &[], &Zone::os())["items"][0]["currency"],
            "USD"
        );
        let parted = json!({ "topup": { "meta": { "id": "t-3", "timestamp": "2026-12-15T12:00:00Z", "comment": "", "categories": [] },
            "store_id": "s-1", "amount": "100", "asset": { "symbol": "usd" },
            "parts": [{ "store_id": "s-1", "amount": "60" }, { "store_id": "s-2", "amount": "40" }] } });
        let income = operation_row(&parted, &accounts, &[], &Zone::os());
        assert_eq!(
            income["received_in_parts"][1]["account"]["name"],
            "Main bank"
        );
        assert_eq!(
            books_of(&income)["received_in_parts"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
    }

    #[test]
    fn operations_ask_for_purchases_by_period_and_name_a_failed_list() {
        let mut script = demo()
            .answer("list_transactions_page", json!({ "total": 5,
                "items": [
                    { "payment": { "meta": { "id": "t-1", "timestamp": "2026-12-15T12:00:00Z", "comment": "", "categories": [] }, "store_id": "s-1", "amount": "3", "asset": { "symbol": "usd" } } },
                    { "payment": { "meta": { "id": "t-2", "timestamp": "2026-12-14T12:00:00Z", "comment": "", "categories": [] }, "store_id": "s-1", "amount": "4", "asset": { "symbol": "usd" } } },
                ],
                "purchases": [{ "at": 1, "row": { "event_id": "e-1", "day": "2026-12-15", "shop": "Cafe", "price": "120", "price_currency": "thb" } }] }))
            .refuse("list_stores", "AGENT_FORBIDDEN");
        script.readable = vec!["operations".into(), "crypto".into()];
        let answer = operations(
            &mut script,
            &OperationsArgs {
                month: Some("2026-12".into()),
                by_period: true,
                ..Default::default()
            },
        )
        .unwrap();
        let (_, asked) = script
            .calls
            .iter()
            .find(|(name, _)| name == "list_transactions_page")
            .unwrap();
        assert_eq!(asked["purchases"], true);
        assert_eq!(
            asked["filter"]["period"],
            json!({ "from": "2026-12-01", "to": "2026-12-31" })
        );
        assert!(asked["filter"].get("from").is_none());
        let ids: Vec<_> = answer["operations"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| row["id"].as_str().unwrap())
            .collect();
        assert_eq!(ids, ["t-1", "e-1", "t-2"], "in its place among the rows");
        assert_eq!(answer["operations"][1]["kind"], "card_purchase");
        assert_eq!(answer["operations"][1]["money"]["currency"], "THB");
        assert_eq!(answer["shown"], 3);
        assert_eq!(answer["next_offset"], 3, "the next page repeats no row");
        assert_eq!(answer["missing"][0]["part"], "account names");
        let both = operations(
            &mut script,
            &OperationsArgs {
                by_period: true,
                ..Default::default()
            },
        )
        .unwrap_err();
        assert_eq!(both.code, "BAD_ARGS");
    }

    #[test]
    fn without_the_crypto_right_card_purchases_are_named_not_asked_for() {
        let mut script =
            demo().answer("list_transactions_page", json!({ "items": [], "total": 0 }));
        script.readable = vec!["operations".into(), "accounts".into()];
        let answer = operations(&mut script, &OperationsArgs::default()).unwrap();
        let (_, asked) = script
            .calls
            .iter()
            .find(|(name, _)| name == "list_transactions_page")
            .unwrap();
        assert_eq!(asked["purchases"], false);
        assert_eq!(answer["missing"][0]["switch_on"], json!(["crypto"]));
    }

    #[test]
    fn balances_without_a_base_currency_say_it_is_unknown() {
        let mut script = demo()
            .answer("get_store_tree", json!([]))
            .refuse("get_net_worth", "AGENT_FORBIDDEN");
        let answer = accounts(&mut script, false).unwrap();
        assert!(
            answer["base_currency_note"]
                .as_str()
                .unwrap()
                .contains("unknown")
        );
    }
}
