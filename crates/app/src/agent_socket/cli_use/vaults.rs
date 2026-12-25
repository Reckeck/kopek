//! The test vaults of spec F10, built the way the app builds a vault: the use cases of
//! `kopek_usecases` (stores, transactions, budgets, goals, automations, products), never a
//! hand-written document. Dates are fixed relative to today, the day the test runs: an
//! operation of "this month" falls on a day that is not after today, so the builds are right on
//! the 1st and on the 31st, in any zone (a day is the local noon, in the zone the app uses).

use chrono::{Datelike, Months, NaiveDate};
use kopek_base::{Amount, calendar};
use kopek_model::{Binding, Store, StoreKind, SubType, Transaction};
use kopek_usecases::ipc_contract::{ProductDraft, TransactionInput};
use kopek_usecases::service::{Session, StoreExtras};
use kopek_usecases::usecases::money::{rates, stores, transactions};
use serde_json::{Value, json};

/// Today and the months around it, as the tests need them.
#[derive(Clone, Copy)]
pub(super) struct Calendar {
    pub(super) today: NaiveDate,
}

impl Calendar {
    pub(super) fn now() -> Self {
        Self {
            today: super::demo_today(),
        }
    }

    fn first(self, months_back: u32) -> NaiveDate {
        self.today.with_day(1).expect("a first day") - Months::new(months_back)
    }

    /// `YYYY-MM` of the month `months_back` before this one.
    pub(super) fn key(self, months_back: u32) -> String {
        self.first(months_back).format("%Y-%m").to_string()
    }

    /// Day `day` (1..=28) of that month; in the current month never after today.
    pub(super) fn day(self, months_back: u32, day: u32) -> NaiveDate {
        let wanted = self.first(months_back) + chrono::Days::new(u64::from(day) - 1);
        wanted.min(self.today)
    }

    /// The local noon of a day, as the timestamp the app stores.
    pub(super) fn stamp(self, months_back: u32, day: u32) -> String {
        let days = calendar::Calendar::new(&super::zone());
        calendar::iso(days.at_local(self.day(months_back, day), 12))
    }
}

pub(super) fn usd() -> Value {
    json!({ "symbol": "USD", "name": "USD", "chain": "fiat" })
}

pub(super) fn fiat(symbol: &str) -> Value {
    json!({ "symbol": symbol, "name": symbol, "chain": "fiat" })
}

/// An empty vault in its own temp directory, with the default categories and a cash wallet.
pub(super) fn empty_vault(dir: &tempfile::TempDir) -> Session {
    let mut vault =
        Session::create_with(dir.path().join("agent.wallet"), None).expect("a new vault");
    stores::ensure_cash_wallet(&mut vault, "Cash").expect("a cash wallet");
    vault
}

pub(super) fn bank(vault: &mut Session, name: &str) -> Store {
    stores::create_store_with(
        vault,
        name,
        StoreKind::Bank,
        "#facc15",
        "",
        None,
        StoreExtras::default(),
    )
    .expect("a bank")
}

/// A sub-account bound to one fiat currency.
pub(super) fn sub_account(
    vault: &mut Session,
    name: &str,
    parent: &Store,
    sub_type: SubType,
    currency: &str,
) -> Store {
    let asset = kopek_model::AssetRef::fiat(currency, currency);
    stores::create_store_with(
        vault,
        name,
        StoreKind::Bank,
        "#22c55e",
        "",
        Some(parent.id.clone()),
        StoreExtras {
            sub_type: Some(sub_type),
            binding: Some(Binding::Asset(asset)),
            ..StoreExtras::default()
        },
    )
    .expect("a sub-account")
}

fn input_of(json: Value) -> TransactionInput {
    serde_json::from_value(json).expect("a transaction input the app takes")
}

/// Book one operation the way the app's `add_transaction` does.
pub(super) fn book(vault: &mut Session, json: Value) -> Transaction {
    let mut input = input_of(json);
    rates::resolve_input_price(vault, &mut input).expect("a price");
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
    .expect("the app books it")
}

fn common(stamp: &str, note: &str, category: &str, items: &Value) -> Value {
    json!({ "timestamp": stamp, "comment": note, "categories": [category], "items": items })
}

/// An expense of `amount` USD.
pub(super) fn spend(
    store: &str,
    amount: &str,
    category: &str,
    stamp: &str,
    note: &str,
    items: &Value,
) -> Value {
    json!({ "type": "payment", "common": common(stamp, note, category, items), "store_id": store,
        "asset": usd(), "amount": amount, "fee": null, "to": null, "details": {} })
}

/// An income of `amount` USD.
pub(super) fn earn(store: &str, amount: &str, category: &str, stamp: &str, note: &str) -> Value {
    json!({ "type": "topup", "common": common(stamp, note, category, &json!([])), "store_id": store,
        "asset": usd(), "amount": amount, "fee": null, "from": null, "details": {}, "parts": [] })
}

pub(super) fn move_money(from: &str, to: &str, amount: &str, stamp: &str, note: &str) -> Value {
    json!({ "type": "transfer", "common": common(stamp, note, "", &json!([])),
        "from": { "store": from }, "to": { "store": to }, "asset": usd(), "amount": amount,
        "fee": null, "network": null, "tx_hash": null, "debt": null })
}

pub(super) fn amount(text: &str) -> Amount {
    Amount::parse(text).unwrap_or_else(|_| panic!("{text} is an amount"))
}

pub(super) fn product(vault: &mut Session, name: &str) {
    kopek_usecases::usecases::money::products::create_product(
        vault,
        ProductDraft {
            name: name.into(),
            unit: None,
            category_id: Some("groceries".into()),
        },
    )
    .expect("a product");
}

/// A monthly regular payment from `store`, planned by the app's own automation use case.
pub(super) fn monthly(
    vault: &mut Session,
    name: &str,
    day: u8,
    store: &str,
    amount_text: &str,
    category: &str,
    starts: &str,
) {
    let input = input_of(spend(
        store,
        amount_text,
        category,
        starts,
        name,
        &json!([]),
    ));
    let template = match input.to_transaction() {
        Transaction::Payment(inner) => kopek_model::TransactionDraft::Payment(inner),
        other => panic!("no draft for {other:?}"),
    };
    let draft = kopek_usecases::planning::automations::AutomationDraft {
        name: name.into(),
        active: true,
        preset: None,
        schedule: kopek_model::Schedule::Monthly { day },
        starts_at: starts.into(),
        template,
        amount_mode: kopek_model::AmountMode::Fixed,
        workday_shift: kopek_model::WorkdayShift::None,
        property_id: None,
        time: None,
        asks: false,
        for_month_offset: None,
        operation_template_id: None,
        mandatory: Some(true),
        optional: false,
    };
    kopek_usecases::usecases::planning::automations::create_automation(vault, draft)
        .expect("an automation");
}

/// A limit on one category per month.
pub(super) fn limit(vault: &mut Session, category: &str, limit_usd: &str) {
    let draft = kopek_usecases::planning::budget::BudgetDraft {
        active: true,
        target: kopek_model::BudgetTarget::Category(category.into()),
        period: kopek_model::BudgetPeriod::Month,
        limit: amount(limit_usd),
        currency: "usd".into(),
        warn: true,
    };
    kopek_usecases::usecases::planning::budget::create_budget(vault, draft).expect("a budget");
}

/// A figure the client printed equals the one worked out by hand, as decimals (never floats).
#[track_caller]
pub(super) fn same(shown: &Value, expected: &str) {
    let text = shown
        .as_str()
        .unwrap_or_else(|| panic!("a figure was expected, got {shown}"));
    assert_eq!(
        Amount::parse(text).unwrap_or_else(|_| panic!("`{text}` is not an amount")),
        amount(expected),
        "{text} against {expected}"
    );
}

/// Read in every area the commands touch, write in operations and accounts; Crypto too when asked.
pub(super) fn rights(with_crypto: bool) -> kopek_model::AgentRights {
    kopek_model::AgentRights {
        crypto: if with_crypto {
            kopek_model::AccessLevel::Read
        } else {
            kopek_model::AccessLevel::None
        },
        ..super::Demo::all_rights()
    }
}

/// Run a change that waits for the owner: the owner says yes.
pub(super) fn with_owner_yes(
    demo: &super::Demo,
    args: &[&str],
) -> Result<Value, kopek_cli::error::CliError> {
    use tauri::Manager;
    let approvals = std::sync::Arc::clone(
        &demo
            .fixture
            .app
            .state::<crate::commands::AppState>()
            .agent_approvals,
    );
    let running = demo.cli.spawn(args);
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(20);
    let question = loop {
        if let Some(question) = approvals.list().into_iter().next() {
            break question;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "the owner was never asked"
        );
        std::thread::sleep(std::time::Duration::from_millis(20));
    };
    assert!(approvals.answer(&question.id, true));
    running.join().expect("the client thread")
}

/// Every `operations` row of a paged read, following `next_offset`; no row may repeat.
pub(super) fn all_rows(demo: &super::Demo, extra: &[&str], page: u32) -> (Vec<Value>, u64, usize) {
    let mut rows: Vec<Value> = Vec::new();
    let mut offset = 0u64;
    let mut pages = 0usize;
    let mut first_total = None;
    loop {
        let page_text = page.to_string();
        let offset_text = offset.to_string();
        let mut args = vec![
            "operations",
            "--limit",
            &page_text,
            "--offset",
            &offset_text,
        ];
        args.extend_from_slice(extra);
        let answer = demo.cli.ok(&args);
        let total = answer["total"].as_u64();
        assert!(
            first_total.is_none() || first_total == total,
            "the total moved while paging"
        );
        first_total = total;
        pages += 1;
        rows.extend(answer["operations"].as_array().unwrap().iter().cloned());
        match answer["next_offset"].as_u64() {
            Some(next) => offset = next,
            None => break,
        }
        assert!(pages < 50, "paging does not end");
    }
    (rows, first_total.expect("a total"), pages)
}

/// Like [`same`] for a figure the app made by a rate: its tail beyond the cents is noise of the
/// division (1 / 35), so both sides are rounded to cents first. The noise itself is a finding.
#[track_caller]
pub(super) fn same_cents(shown: &Value, expected: &str) {
    let text = shown
        .as_str()
        .unwrap_or_else(|| panic!("a figure was expected, got {shown}"));
    assert_eq!(
        Amount::parse(text)
            .unwrap_or_else(|_| panic!("`{text}` is not an amount"))
            .round(2),
        amount(expected).round(2),
        "{text} against {expected}"
    );
}
