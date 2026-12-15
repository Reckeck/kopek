//! The writing commands (spec `vault-cli-use`, F5): `add expense|income|transfer`
//! and `categorize`. Names are resolved only exactly: an id or the full name,
//! never a partial match, and a name that fits two accounts picks neither. The
//! app validates the rest, as for the window; `--dry` shows the call without
//! sending it.

use serde_json::{Value, json};

use crate::calls::Calls;
use crate::catalog::{self, Account, Category, category_label};
use crate::error::CliError;
use crate::localtime::{self, Zone};
use crate::names::{Strictness, resolve};
use crate::reading::operation_row;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    Expense,
    Income,
    Transfer,
}

#[derive(Debug, Default, Clone)]
pub struct AddArgs {
    pub amount: String,
    pub currency: Option<String>,
    /// The account money leaves (an expense, a transfer) or arrives on (an income).
    pub account: Option<String>,
    /// A transfer's receiving account.
    pub to: Option<String>,
    pub category: Option<String>,
    pub date: Option<String>,
    pub note: Option<String>,
    /// The shop or the payer, as text.
    pub counterparty: Option<String>,
    /// `title=total` or `title=total for quantity`: the total of the whole line.
    pub items: Vec<String>,
    pub dry: bool,
}

/// A positive decimal as the app takes it: digits, one dot. Never parsed into a float.
pub fn check_amount(text: &str) -> Result<String, CliError> {
    let trimmed = text.trim();
    if trimmed.starts_with('-') {
        return Err(CliError::new(
            "BAD_ARGS",
            format!(
                "the amount `{trimmed}` is negative: give it positive; `add expense` takes money out, `add income` brings it in"
            ),
        ));
    }
    let body = trimmed.strip_prefix('+').unwrap_or(trimmed);
    let (whole, fraction) = body.split_once('.').unwrap_or((body, ""));
    let digits = |part: &str| part.chars().all(|symbol| symbol.is_ascii_digit());
    if whole.is_empty()
        || !digits(whole)
        || !digits(fraction)
        || (body.contains('.') && fraction.is_empty())
    {
        return Err(CliError::new(
            "BAD_ARGS",
            format!("`{trimmed}` is not an amount: digits with an optional dot, for example 12.50"),
        ));
    }
    if body.chars().all(|symbol| matches!(symbol, '0' | '.')) {
        return Err(CliError::new(
            "BAD_ARGS",
            "the amount must be more than zero",
        ));
    }
    Ok(body.to_owned())
}

fn parse_item(text: &str) -> Result<Value, CliError> {
    let bad = || {
        CliError::new(
            "BAD_ARGS",
            format!(
                "--item `{text}`: use `title=total` or `title=total for quantity`, for example `Milk 1l=5.00 for 2`"
            ),
        )
    };
    let (title, rest) = text.rsplit_once('=').ok_or_else(bad)?;
    if rest.contains('*') {
        return Err(CliError::new(
            "BAD_ARGS",
            format!(
                "--item `{text}`: the amount of a line is the TOTAL for the whole line, not a unit price, and this client does not multiply; write the total and the count, for example `Milk 1l=5.00 for 2`"
            ),
        ));
    }
    let (total, quantity) = match rest.split_once(" for ") {
        Some((total, quantity)) => (total, Some(quantity)),
        None => (rest, None),
    };
    let mut item = json!({ "title": title.trim(), "price": check_amount(total)? });
    if let Some(quantity) = quantity {
        item["quantity"] = json!(check_amount(quantity)?);
    }
    Ok(item)
}

fn account<'list>(
    wanted: &str,
    list: &'list [Account],
    candidates: &[crate::names::Candidate],
) -> Result<&'list Account, CliError> {
    let found = resolve("account", wanted, candidates, Strictness::Exact)?;
    let account = list
        .iter()
        .find(|account| account.id == found.id)
        .ok_or_else(|| CliError::new("NOT_FOUND", format!("no account `{wanted}`")))?;
    if account.crypto {
        return Err(CliError::new(
            "CRYPTO_ACCOUNT",
            format!(
                "`{}` is read by the crypto module: its operations come from the chain or the exchange, so none is created here; annotate them in the app",
                account.name
            ),
        ));
    }
    if !account.fiat {
        return Err(CliError::new(
            "ACCOUNT_NOT_FIAT",
            format!(
                "`{}` is a {} account that does not hold plain currency: `add` books only fiat money on cash and bank accounts; record this in the app",
                account.name, account.kind
            ),
        ));
    }
    Ok(account)
}

/// The fiat codes `add` accepts: the circulating currencies of ISO 4217. A trade-app test keeps the
/// core's own offline list (`FALLBACK_FIAT`) inside it. A code an account of the vault is bound to passes too.
pub const FIAT: &[&str] = &[
    "AED", "AFN", "ALL", "AMD", "AOA", "ARS", "AUD", "AWG", "AZN", "BAM", "BBD", "BDT", "BGN",
    "BHD", "BIF", "BMD", "BND", "BOB", "BRL", "BSD", "BTN", "BWP", "BYN", "BZD", "CAD", "CDF",
    "CHF", "CLP", "CNY", "COP", "CRC", "CUP", "CVE", "CZK", "DJF", "DKK", "DOP", "DZD", "EGP",
    "ERN", "ETB", "EUR", "FJD", "FKP", "GBP", "GEL", "GHS", "GIP", "GMD", "GNF", "GTQ", "GYD",
    "HKD", "HNL", "HTG", "HUF", "IDR", "ILS", "INR", "IQD", "IRR", "ISK", "JMD", "JOD", "JPY",
    "KES", "KGS", "KHR", "KMF", "KPW", "KRW", "KWD", "KYD", "KZT", "LAK", "LBP", "LKR", "LRD",
    "LSL", "LYD", "MAD", "MDL", "MGA", "MKD", "MMK", "MNT", "MOP", "MRU", "MUR", "MVR", "MWK",
    "MXN", "MYR", "MZN", "NAD", "NGN", "NIO", "NOK", "NPR", "NZD", "OMR", "PAB", "PEN", "PGK",
    "PHP", "PKR", "PLN", "PYG", "QAR", "RON", "RSD", "RUB", "RWF", "SAR", "SBD", "SCR", "SDG",
    "SEK", "SGD", "SHP", "SLE", "SOS", "SRD", "SSP", "STN", "SVC", "SYP", "SZL", "THB", "TJS",
    "TMT", "TND", "TOP", "TRY", "TTD", "TWD", "TZS", "UAH", "UGX", "USD", "UYU", "UZS", "VES",
    "VND", "VUV", "WST", "XAF", "XCD", "XOF", "XPF", "YER", "ZAR", "ZMW", "ZWG",
];

/// The currency of the operation and a check against every account it touches.
fn currency_of(
    requested: Option<&str>,
    accounts: &[&Account],
    vault: &[Account],
) -> Result<String, CliError> {
    let wanted = requested
        .map(|text| text.trim().to_uppercase())
        .filter(|text| !text.is_empty());
    let bound = accounts.iter().find_map(|account| account.currency.clone());
    let currency = match (wanted, bound) {
        (Some(wanted), _) => wanted,
        (None, Some(bound)) => bound,
        (None, None) => {
            return Err(CliError::new(
                "BAD_ARGS",
                "give --currency (an ISO code such as USD): the account takes any currency",
            ));
        }
    };
    let known = FIAT.contains(&currency.as_str())
        || vault
            .iter()
            .any(|account| account.fiat && account.currency.as_deref() == Some(currency.as_str()));
    if !known {
        return Err(CliError::new(
            "UNKNOWN_CURRENCY",
            format!(
                "`{currency}` is not a fiat currency code (ISO 4217, such as USD or THB); `add` books fiat money only, and a typo would create a currency that does not exist"
            ),
        ));
    }
    for account in accounts {
        if let Some(held) = &account.currency
            && *held != currency
        {
            return Err(CliError::new(
                "CURRENCY_MISMATCH",
                format!(
                    "`{}` holds only {held}, not {currency}: pick an account in {currency}, or add the operation in {held}",
                    account.name
                ),
            ));
        }
    }
    Ok(currency)
}

/// Build the `add_transaction` input; nothing is sent.
pub fn build_add(
    direction: Direction,
    args: &AddArgs,
    accounts: &[Account],
    categories: &[Category],
    zone: &Zone,
) -> Result<Value, CliError> {
    if direction != Direction::Transfer && args.to.is_some() {
        return Err(CliError::new(
            "BAD_ARGS",
            "--to is the receiving account of a transfer: use `add transfer`, or drop --to (an expense or an income has one account, --account)",
        ));
    }
    if direction == Direction::Transfer && args.counterparty.is_some() {
        return Err(CliError::new(
            "BAD_ARGS",
            "--counterparty is the shop or the payer of an expense or an income; a transfer moves money between two of your accounts",
        ));
    }
    let amount = check_amount(&args.amount)?;
    let account_candidates: Vec<_> = accounts
        .iter()
        .filter(|account| !account.archived)
        .map(Account::candidate)
        .collect();
    let wanted = args
        .account
        .as_deref()
        .ok_or_else(|| CliError::new("BAD_ARGS", "give --account (the full name or the id)"))?;
    let first = account(wanted, accounts, &account_candidates)?;
    let second = match (direction, args.to.as_deref()) {
        (Direction::Transfer, Some(to)) => Some(account(to, accounts, &account_candidates)?),
        (Direction::Transfer, None) => {
            return Err(CliError::new("BAD_ARGS", "a transfer needs --to <account>"));
        }
        _ => None,
    };
    if direction != Direction::Expense && !args.items.is_empty() {
        return Err(CliError::new("BAD_ARGS", "--item belongs to an expense"));
    }
    if let Some(second) = second
        && second.id == first.id
    {
        return Err(CliError::new(
            "BAD_ARGS",
            "a transfer needs two different accounts",
        ));
    }
    let touched: Vec<&Account> = std::iter::once(first).chain(second).collect();
    let currency = currency_of(args.currency.as_deref(), &touched, accounts)?;
    let asset = json!({ "symbol": currency, "name": currency, "chain": "fiat" });
    let category_keys: Vec<String> = match &args.category {
        Some(wanted) => {
            let candidates: Vec<_> = categories
                .iter()
                .filter(|category| !category.archived)
                .map(Category::candidate)
                .collect();
            vec![
                resolve("category", wanted, &candidates, Strictness::Exact)?
                    .id
                    .clone(),
            ]
        }
        None => Vec::new(),
    };
    let timestamp = match &args.date {
        Some(day) => Some(
            zone.noon_utc(day)
                .filter(|_| localtime::is_day(day))
                .ok_or_else(|| {
                    CliError::new(
                        "BAD_ARGS",
                        format!("--date `{day}` is not a day: use YYYY-MM-DD"),
                    )
                })?,
        ),
        None => None,
    };
    let items: Vec<Value> = args
        .items
        .iter()
        .map(|text| parse_item(text))
        .collect::<Result<_, _>>()?;
    let common = json!({
        "timestamp": timestamp,
        "comment": args.note.clone().unwrap_or_default(),
        "categories": category_keys,
        "items": items,
    });
    let counterparty = args
        .counterparty
        .as_ref()
        .map(|name| json!({ "raw": name }));
    Ok(match direction {
        Direction::Expense => json!({ "type": "payment", "common": common, "store_id": first.id,
            "asset": asset, "amount": amount, "fee": null, "to": counterparty, "details": {} }),
        Direction::Income => json!({ "type": "topup", "common": common, "store_id": first.id,
            "asset": asset, "amount": amount, "fee": null, "from": counterparty, "details": {}, "parts": [] }),
        Direction::Transfer => json!({ "type": "transfer", "common": common,
            "from": { "store": first.id }, "to": { "store": second.map(|account| account.id.clone()) },
            "asset": asset, "amount": amount, "fee": null, "network": null, "tx_hash": null, "debt": null }),
    })
}

/// A write that ended without an answer may have been done: say so, with the code kept.
fn unsure(error: CliError, what: &str) -> CliError {
    if !matches!(
        error.code.as_str(),
        "CLIENT_TIMEOUT" | "AGENT_TIMEOUT" | "CONNECTION_CLOSED" | "IO" | "BAD_ANSWER" | "UNKNOWN"
    ) {
        return error;
    }
    CliError::new(
        &error.code,
        format!(
            "{} -- THE OUTCOME IS UNKNOWN: the app may already have saved this {what}. Check `{} operations` (search the note, or filter by day) before repeating; never repeat a write blindly",
            error.message,
            crate::binary_name()
        ),
    )
}

pub fn add(
    calls: &mut impl Calls,
    direction: Direction,
    args: &AddArgs,
) -> Result<Value, CliError> {
    let accounts = catalog::accounts(calls)?;
    let categories = catalog::categories(calls)?;
    let zone = calls.zone();
    let input = build_add(direction, args, &accounts, &categories, &zone)?;
    let call = json!({ "command": "add_transaction", "args": { "input": input } });
    if args.dry {
        return Ok(json!({ "dry": true, "call": call }));
    }
    let saved = calls
        .call("add_transaction", &call["args"])
        .map_err(|error| unsure(error, "operation"))?;
    Ok(json!({ "added": operation_row(&saved, &accounts, &categories, &zone) }))
}

pub fn categorize(
    calls: &mut impl Calls,
    operation: &str,
    category: &str,
    dry: bool,
) -> Result<Value, CliError> {
    if operation.trim().is_empty() {
        return Err(CliError::new(
            "BAD_ARGS",
            "give the operation's id (see `operations`)",
        ));
    }
    let categories = catalog::categories(calls)?;
    let candidates: Vec<_> = categories
        .iter()
        .filter(|known| !known.archived)
        .map(Category::candidate)
        .collect();
    let key = resolve("category", category, &candidates, Strictness::Exact)?
        .id
        .clone();
    let args = json!({ "changes": [{ "id": operation, "categories": [key] }] });
    if dry {
        return Ok(
            json!({ "dry": true, "call": { "command": "set_transaction_categories", "args": args } }),
        );
    }
    let previous = calls
        .call("set_transaction_categories", &args)
        .map_err(|error| unsure(error, "category change"))?;
    let before: Vec<Value> = previous[0]["categories"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(|old| category_label(&categories, old))
        .collect();
    let previous_keys: Vec<&str> = previous[0]["categories"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect();
    let undo = json!({
        "command": "set_transaction_categories",
        "args": { "changes": [{ "id": operation, "categories": previous_keys }] },
    });
    let hint = if previous_keys.len() == 1 {
        format!(
            "run `{} categorize {operation} <the previous category>`, or the exact call in `undo_call`",
            crate::binary_name()
        )
    } else {
        format!(
            "it had {} categories: restore them all with `{} call set_transaction_categories --args '<undo_call.args>'`",
            previous_keys.len(),
            crate::binary_name()
        )
    };
    Ok(json!({
        "categorized": operation,
        "category": category_label(&categories, &key),
        "previous": before,
        "undo": hint,
        "undo_call": undo,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::calls::fake::Script;

    fn world() -> Script {
        Script::default()
            .answer("list_stores", json!([
                { "id": "s-1", "name": "Cash", "kind": "cash", "binding": "any", "archived": false, "purpose": "everyday", "crypto_account_id": null },
                { "id": "s-2", "name": "Main bank", "kind": "bank", "binding": "any", "archived": false, "purpose": "everyday", "crypto_account_id": null },
                { "id": "s-3", "name": "Main bank", "kind": "bank", "binding": "any", "archived": false, "purpose": "everyday", "crypto_account_id": null },
                { "id": "s-4", "name": "Euro card", "kind": "bank", "binding": { "asset": { "symbol": "EUR", "chain": "fiat" } }, "archived": false, "purpose": "everyday", "crypto_account_id": null },
                { "id": "s-5", "name": "Wallet on chain", "kind": "crypto", "binding": "any", "archived": false, "purpose": "everyday", "crypto_account_id": "c-1" },
            ]))
            .answer("list_categories", json!([
                { "key": "groceries", "name": null, "group": "daily", "parent": null, "archived": false },
                { "key": "taxi", "name": null, "group": "daily", "parent": null, "archived": false },
            ]))
    }

    fn expense(account: &str) -> AddArgs {
        AddArgs {
            amount: "12.50".into(),
            account: Some(account.into()),
            currency: Some("usd".into()),
            ..Default::default()
        }
    }

    #[test]
    fn a_dry_expense_shows_the_exact_call_and_sends_nothing() {
        let mut script = world();
        let args = AddArgs {
            category: Some("продукты".into()),
            date: Some("2026-12-15".into()),
            note: Some("milk".into()),
            items: vec!["Milk 1l=5.00 for 2".into(), "Bread=1".into()],
            counterparty: Some("Corner shop".into()),
            dry: true,
            ..expense("cash")
        };
        let answer = add(&mut script, Direction::Expense, &args).unwrap();
        let input = &answer["call"]["args"]["input"];
        assert_eq!(answer["dry"], true);
        assert_eq!(input["type"], "payment");
        assert_eq!(input["store_id"], "s-1");
        assert_eq!(input["amount"], "12.50");
        assert_eq!(input["asset"]["symbol"], "USD");
        assert_eq!(input["common"]["categories"], json!(["groceries"]));
        assert_eq!(
            input["common"]["items"][0],
            json!({ "title": "Milk 1l", "price": "5.00", "quantity": "2" })
        );
        assert_eq!(input["to"], json!({ "raw": "Corner shop" }));
        assert!(
            script
                .calls
                .iter()
                .all(|(name, _)| name != "add_transaction")
        );
    }

    #[test]
    fn a_write_resolves_names_only_exactly() {
        let mut script = world();
        let partial = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                ..expense("main")
            },
        )
        .unwrap_err();
        assert_eq!(
            partial.code, "NOT_FOUND",
            "a partial name never picks an account"
        );
        let ambiguous = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                ..expense("Main Bank")
            },
        )
        .unwrap_err();
        assert_eq!(ambiguous.code, "AMBIGUOUS");
        assert_eq!(
            ambiguous.details.as_ref().unwrap()["candidates"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert!(
            add(
                &mut script,
                Direction::Expense,
                &AddArgs {
                    dry: true,
                    ..expense("s-3")
                }
            )
            .is_ok(),
            "an id settles it"
        );
        let category = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                category: Some("groc".into()),
                ..expense("cash")
            },
        )
        .unwrap_err();
        assert_eq!(category.code, "NOT_FOUND");
    }

    #[test]
    fn amounts_are_strings_and_a_bad_one_is_refused() {
        assert_eq!(check_amount("12.50").unwrap(), "12.50");
        assert_eq!(check_amount("+3").unwrap(), "3");
        for bad in ["-5", "0", "0.00", "1,5", "abc", "", "1.", ".5", "1e3"] {
            assert_eq!(check_amount(bad).unwrap_err().code, "BAD_ARGS", "{bad}");
        }
        assert!(check_amount("-5").unwrap_err().message.contains("negative"));
    }

    #[test]
    fn an_account_in_another_currency_is_a_clear_error() {
        let mut script = world();
        let error = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                ..expense("euro")
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "NOT_FOUND", "exact names only");
        let error = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                ..expense("Euro card")
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "CURRENCY_MISMATCH");
        assert!(error.message.contains("EUR"));
        let fine = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                currency: None,
                ..expense("Euro card")
            },
        )
        .unwrap();
        assert_eq!(fine["call"]["args"]["input"]["asset"]["symbol"], "EUR");
        let none = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                dry: true,
                currency: None,
                ..expense("Cash")
            },
        )
        .unwrap_err();
        assert_eq!(none.code, "BAD_ARGS");
        let transfer = add(
            &mut script,
            Direction::Transfer,
            &AddArgs {
                dry: true,
                to: Some("Euro card".into()),
                ..expense("Cash")
            },
        )
        .unwrap_err();
        assert_eq!(transfer.code, "CURRENCY_MISMATCH");
    }

    #[test]
    fn a_crypto_account_gets_no_created_operation() {
        let mut script = world();
        let error = add(
            &mut script,
            Direction::Income,
            &AddArgs {
                dry: true,
                ..expense("Wallet on chain")
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "CRYPTO_ACCOUNT");
    }

    #[test]
    fn transfers_need_two_different_accounts_and_items_belong_to_expenses() {
        let mut script = world();
        assert_eq!(
            add(
                &mut script,
                Direction::Transfer,
                &AddArgs {
                    dry: true,
                    ..expense("Cash")
                }
            )
            .unwrap_err()
            .code,
            "BAD_ARGS"
        );
        assert_eq!(
            add(
                &mut script,
                Direction::Transfer,
                &AddArgs {
                    dry: true,
                    to: Some("Cash".into()),
                    ..expense("Cash")
                }
            )
            .unwrap_err()
            .code,
            "BAD_ARGS"
        );
        let moved = add(
            &mut script,
            Direction::Transfer,
            &AddArgs {
                dry: true,
                to: Some("s-2".into()),
                ..expense("Cash")
            },
        )
        .unwrap();
        assert_eq!(
            moved["call"]["args"]["input"]["to"],
            json!({ "store": "s-2" })
        );
        assert_eq!(
            add(
                &mut script,
                Direction::Income,
                &AddArgs {
                    dry: true,
                    items: vec!["a=1".into()],
                    ..expense("Cash")
                }
            )
            .unwrap_err()
            .code,
            "BAD_ARGS"
        );
        assert_eq!(
            add(
                &mut script,
                Direction::Expense,
                &AddArgs {
                    dry: true,
                    items: vec!["no price".into()],
                    ..expense("Cash")
                }
            )
            .unwrap_err()
            .code,
            "BAD_ARGS"
        );
        assert_eq!(
            add(
                &mut script,
                Direction::Expense,
                &AddArgs {
                    dry: true,
                    date: Some("2026-13-01".into()),
                    ..expense("Cash")
                }
            )
            .unwrap_err()
            .code,
            "BAD_ARGS"
        );
    }

    #[test]
    fn categorize_sends_one_exact_category_and_reports_the_old_ones() {
        let mut script = world().answer(
            "set_transaction_categories",
            json!([{ "id": "t-1", "categories": ["taxi"] }]),
        );
        let dry = categorize(&mut script, "t-1", "Groceries", true).unwrap();
        assert_eq!(
            dry["call"]["args"],
            json!({ "changes": [{ "id": "t-1", "categories": ["groceries"] }] })
        );
        let done = categorize(&mut script, "t-1", "продукты", false).unwrap();
        assert_eq!(done["previous"][0]["name"], "Taxi");
        assert_eq!(done["category"]["key"], "groceries");
        assert_eq!(
            categorize(&mut script, "t-1", "groc", false)
                .unwrap_err()
                .code,
            "NOT_FOUND"
        );
        assert_eq!(
            categorize(&mut script, " ", "taxi", false)
                .unwrap_err()
                .code,
            "BAD_ARGS"
        );
    }

    #[test]
    fn categorize_with_several_old_categories_gives_the_exact_undo_call() {
        let mut script = world().answer(
            "set_transaction_categories",
            json!([{ "id": "t-1", "categories": ["taxi", "groceries"] }]),
        );
        let done = categorize(&mut script, "t-1", "Groceries", false).unwrap();
        assert_eq!(
            done["undo_call"]["args"],
            json!({ "changes": [{ "id": "t-1", "categories": ["taxi", "groceries"] }] })
        );
        assert!(done["undo"].as_str().unwrap().contains("2 categories"));
    }

    #[test]
    fn a_write_that_ended_without_an_answer_says_the_outcome_is_unknown() {
        for code in ["CLIENT_TIMEOUT", "AGENT_TIMEOUT", "CONNECTION_CLOSED", "IO"] {
            let mut script = world().refuse("add_transaction", code);
            let error = add(&mut script, Direction::Expense, &expense("Cash")).unwrap_err();
            assert_eq!(error.code, code);
            assert!(
                error.message.contains("OUTCOME IS UNKNOWN")
                    && error.message.contains("operations"),
                "{}",
                error.message
            );
        }
        let mut script = world().refuse("add_transaction", "INVALID_INPUT");
        let error = add(&mut script, Direction::Expense, &expense("Cash")).unwrap_err();
        assert!(
            !error.message.contains("UNKNOWN"),
            "a refusal is not an unknown outcome"
        );
        let mut script = world().refuse("set_transaction_categories", "CLIENT_TIMEOUT");
        assert!(
            categorize(&mut script, "t-1", "Taxi", false)
                .unwrap_err()
                .message
                .contains("OUTCOME IS UNKNOWN")
        );
    }

    #[test]
    fn a_flag_that_does_not_apply_is_refused_not_dropped() {
        let mut script = world();
        let error = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                to: Some("Cash".into()),
                ..expense("Cash")
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "BAD_ARGS");
        assert!(error.message.contains("add transfer"));
        let transfer = AddArgs {
            to: Some("Main bank".into()),
            counterparty: Some("Shop".into()),
            ..expense("Cash")
        };
        let error = add(&mut script, Direction::Transfer, &transfer).unwrap_err();
        assert_eq!(error.code, "BAD_ARGS");
        assert!(error.message.contains("--counterparty"));
    }

    #[test]
    fn only_known_fiat_codes_on_fiat_accounts_are_booked() {
        let mut script = world();
        let typo = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                currency: Some("UDS".into()),
                dry: true,
                ..expense("Cash")
            },
        )
        .unwrap_err();
        assert_eq!(typo.code, "UNKNOWN_CURRENCY");
        let tether = add(
            &mut script,
            Direction::Expense,
            &AddArgs {
                currency: Some("usdt".into()),
                dry: true,
                ..expense("Cash")
            },
        )
        .unwrap_err();
        assert_eq!(tether.code, "UNKNOWN_CURRENCY");
        let mut exchange = Script::default()
            .answer("list_stores", json!([{ "id": "s-9", "name": "Bybit", "kind": "exchange", "binding": "any", "archived": false, "purpose": "everyday", "crypto_account_id": null }]))
            .answer("list_categories", json!([]));
        let refused = add(
            &mut exchange,
            Direction::Expense,
            &AddArgs {
                dry: true,
                ..expense("Bybit")
            },
        )
        .unwrap_err();
        assert_eq!(refused.code, "ACCOUNT_NOT_FIAT");
        assert!(
            add(
                &mut script,
                Direction::Expense,
                &AddArgs {
                    dry: true,
                    ..expense("Cash")
                }
            )
            .is_ok()
        );
    }

    #[test]
    fn the_clients_fiat_codes_are_all_upper_case_and_unique() {
        let mut seen = std::collections::BTreeSet::new();
        for code in FIAT {
            assert!(
                code.len() == 3 && code.chars().all(|symbol| symbol.is_ascii_uppercase()),
                "{code}"
            );
            assert!(seen.insert(*code), "{code} twice");
        }
    }
}
