//! Tests of the my_automations area: the old inline tests (names and bodies unchanged).

use crate::model::planning::AlertCondition;
use crate::model::transaction::Transaction;
use crate::planning::my_automations::*;
use crate::time::unix_secs;
use serde_json::json;

use crate::model::planning::{Schedule, TransactionDraft};
use crate::model::store::StoreKind;
use crate::planning::agenda::PriceAlertDraft;
use crate::planning::automations::AutomationDraft;
use crate::service::test_support::*;
use crate::workflow::service::records::WorkflowDraft;

#[test]
fn mine_lists_everything_that_fires_the_soonest_first() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let Transaction::Topup(salary) = income(&card, "1575", "salary") else {
        unreachable!()
    };
    crate::usecases::planning::automations::create_automation(
        &mut vault,
        AutomationDraft {
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Salary".into(),
            active: true,
            preset: None,
            schedule: Schedule::Monthly { day: 25 },
            starts_at: "2026-01-01T00:00:00Z".into(),
            template: TransactionDraft::Topup(salary),
            amount_mode: Default::default(),
            workday_shift: Default::default(),
            property_id: None,
        },
    )
    .unwrap();
    crate::usecases::planning::agenda::create_reminder(
        &mut vault,
        "Pay rent",
        "2026-11-01T09:00:00Z",
        None,
    )
    .unwrap();
    crate::usecases::planning::agenda::create_price_alert(
        &mut vault,
        PriceAlertDraft {
            asset: btc(),
            condition: AlertCondition::Below,
            price: amount("60000"),
            currency: "usd".into(),
            active: true,
            store_id: None,
            repeats: false,
        },
    )
    .unwrap();
    let graph = json!({
        "version": 1,
        "nodes": [
            { "id": "s", "kind": "trigger.schedule", "params": { "every": "day", "time": "09:00" } },
            { "id": "q", "kind": "action.confirm", "params": { "question": "Отложить?" } },
            { "id": "n", "kind": "action.notify", "params": { "text": "Готово" } },
        ],
        "edges": [
            { "id": "s.out>q.in", "from": "s", "from_port": "out", "to": "q", "to_port": "in" },
            { "id": "q.true>n.in", "from": "q", "from_port": "true", "to": "n", "to_port": "in" },
        ],
    });
    let draft = WorkflowDraft {
        name: "Morning".into(),
        description: String::new(),
        active: true,
        graph: graph.to_string(),
        react_to_workflows: false,
        max_amount: None,
        max_amount_currency: None,
    };
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    crate::usecases::workflow::records::save_workflow(&mut vault, None, draft, now).unwrap();

    let mine = crate::usecases::planning::my_automations::my_automations(&vault, now, "UTC");
    let rows: Vec<(MineKind, &str, Option<&str>)> = mine
        .iter()
        .map(|item| (item.kind, item.name.as_str(), item.next_at.as_deref()))
        .collect();
    assert_eq!(
        rows,
        vec![
            (MineKind::Scheme, "Morning", Some("2026-10-25T09:00:00Z")),
            (MineKind::Repeat, "Salary", Some("2026-10-25T09:00:00Z")),
            (MineKind::Reminder, "Pay rent", Some("2026-11-01T09:00:00Z")),
            (MineKind::Alert, "BTC", None),
        ]
    );
    let scheme = &mine[0];
    assert!(scheme.asks && scheme.notifies);
    let repeat = &mine[1];
    assert_eq!(repeat.to_store.as_deref(), Some(card.as_str()));
    assert_eq!(repeat.amount, Some(amount("1575")));
    assert_eq!(mine[3].condition, Some(AlertCondition::Below));

    let reminder = mine[2].id.clone();
    crate::usecases::planning::my_automations::set_my_automation_active(
        &mut vault,
        MineKind::Reminder,
        &reminder,
        false,
        now,
    )
    .unwrap();
    let alert = mine[3].id.clone();
    crate::usecases::planning::my_automations::set_my_automation_active(
        &mut vault,
        MineKind::Alert,
        &alert,
        false,
        now,
    )
    .unwrap();
    let repeat = mine[1].id.clone();
    crate::usecases::planning::my_automations::set_my_automation_active(
        &mut vault,
        MineKind::Repeat,
        &repeat,
        false,
        now,
    )
    .unwrap();
    let after = crate::usecases::planning::my_automations::my_automations(&vault, now, "UTC");
    let off: Vec<bool> = after.iter().map(|item| item.active).collect();
    assert_eq!(off, vec![true, false, false, false]);
}

#[test]
fn the_switch_delegate_equals_the_scenario() {
    use crate::usecases::planning::my_automations as scenario;
    let (_a, mut by_method) = empty_vault();
    let (_b, mut by_scenario) = empty_vault();
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    let mut ids = Vec::new();
    for vault in [&mut by_method, &mut by_scenario] {
        let reminder = crate::usecases::planning::agenda::create_reminder(
            vault,
            "Pay rent",
            "2026-11-01T09:00:00Z",
            None,
        )
        .unwrap();
        let alert = crate::usecases::planning::agenda::create_price_alert(
            vault,
            PriceAlertDraft {
                asset: btc(),
                condition: AlertCondition::Below,
                price: amount("60000"),
                currency: "usd".into(),
                active: true,
                store_id: None,
                repeats: false,
            },
        )
        .unwrap();
        ids.push((reminder.id, alert.id));
    }
    crate::usecases::planning::my_automations::set_my_automation_active(
        &mut by_method,
        MineKind::Reminder,
        &ids[0].0,
        false,
        now,
    )
    .unwrap();
    crate::usecases::planning::my_automations::set_my_automation_active(
        &mut by_method,
        MineKind::Alert,
        &ids[0].1,
        false,
        now,
    )
    .unwrap();
    scenario::set_my_automation_active(&mut by_scenario, MineKind::Reminder, &ids[1].0, false, now)
        .unwrap();
    scenario::set_my_automation_active(&mut by_scenario, MineKind::Alert, &ids[1].1, false, now)
        .unwrap();
    let rows = |vault: &crate::service::Session| -> Vec<(MineKind, bool)> {
        scenario::my_automations(vault, now, "UTC")
            .iter()
            .map(|item| (item.kind, item.active))
            .collect()
    };
    assert_eq!(rows(&by_method), rows(&by_scenario));
    assert_eq!(
        rows(&by_method),
        vec![(MineKind::Reminder, false), (MineKind::Alert, false)]
    );
    assert!(
        scenario::set_my_automation_active(&mut by_scenario, MineKind::Alert, "missing", true, now)
            .is_err()
    );
}

#[test]
fn the_switch_rules_work_on_plain_lists() {
    let mut reminders = vec![crate::model::planning::Reminder::new(
        "Pay",
        "2026-11-01T09:00:00Z",
    )];
    let id = reminders[0].id.clone();
    set_reminder_active(&mut reminders, &id, false).unwrap();
    assert!(reminders[0].muted);
    set_reminder_active(&mut reminders, &id, true).unwrap();
    assert!(!reminders[0].muted);
    assert!(set_reminder_active(&mut reminders, "nope", true).is_err());
    assert!(set_alert_active(&mut [], "nope", true).is_err());
}

#[test]
fn rows_of_an_empty_document_are_empty_and_sorting_puts_undated_last() {
    let doc = crate::model::vault::VaultDoc::default();
    assert!(reminder_items(&doc).is_empty());
    assert!(alert_items(&doc).is_empty());
    let mut items = vec![
        MineItem::new(MineKind::Alert, "a", "BTC", true),
        MineItem::new(MineKind::Reminder, "r", "Rent", true),
    ];
    items[1].next_at = Some("2026-11-01T09:00:00Z".into());
    sort_items(&mut items);
    assert_eq!(items[0].id, "r");
    assert_eq!(lookahead_until(0), 400 * 86_400);
}

fn save_scheme(vault: &mut crate::service::Session, name: &str, graph: serde_json::Value) {
    save_scheme_as(vault, name, true, graph);
}

/// A scheme still being drawn is saved off: it may not pass the checks yet.
fn save_scheme_as(
    vault: &mut crate::service::Session,
    name: &str,
    active: bool,
    graph: serde_json::Value,
) {
    let draft = WorkflowDraft {
        name: name.into(),
        description: String::new(),
        active,
        graph: graph.to_string(),
        react_to_workflows: false,
        max_amount: None,
        max_amount_currency: None,
    };
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    crate::usecases::workflow::records::save_workflow(vault, None, draft, now).unwrap();
}

fn stores_of(vault: &crate::service::Session, name: &str) -> Vec<String> {
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    crate::usecases::planning::my_automations::my_automations(vault, now, "UTC")
        .into_iter()
        .find(|item| item.name == name)
        .unwrap()
        .stores
}

#[test]
fn a_scheme_lists_every_account_its_live_nodes_touch() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let save = store(&mut vault, "Save", StoreKind::Bank, None);
    let fun = store(&mut vault, "Fun", StoreKind::Bank, None);
    let off = store(&mut vault, "Off", StoreKind::Bank, None);
    save_scheme_as(
        &mut vault,
        "Split",
        false,
        json!({
            "version": 1,
            "nodes": [
                { "id": "m", "kind": "trigger.manual", "params": {} },
                { "id": "d", "kind": "action.distribute", "params": {
                    "from": { "store": card },
                    "targets": [
                        { "account": { "store": save }, "share": "50" },
                        { "account": { "store": fun }, "share": "50" },
                    ],
                } },
                { "id": "x", "kind": "action.transaction", "disabled": true, "params": {
                    "tx_kind": "transfer", "account": { "store": off }, "to": { "store": off },
                } },
            ],
            "edges": [
                { "id": "m.out>d.in", "from": "m", "from_port": "out", "to": "d", "to_port": "in" },
            ],
        }),
    );
    assert_eq!(stores_of(&vault, "Split"), vec![card, save, fun]);
}

#[test]
fn a_scheme_on_an_income_lists_the_watched_account() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    save_scheme(
        &mut vault,
        "On salary",
        json!({
            "version": 1,
            "nodes": [
                { "id": "t", "kind": "trigger.transaction", "params": { "tx_kind": "topup", "store": { "store": card } } },
                { "id": "n", "kind": "action.notify", "params": { "title": "Salary" } },
            ],
            "edges": [
                { "id": "t.out>n.in", "from": "t", "from_port": "out", "to": "n", "to_port": "in" },
            ],
        }),
    );
    assert_eq!(stores_of(&vault, "On salary"), vec![card]);
}

#[test]
fn a_repeat_without_a_next_time_still_lists_its_accounts() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let Transaction::Topup(salary) = income(&card, "1575", "salary") else {
        unreachable!()
    };
    crate::usecases::planning::automations::create_automation(
        &mut vault,
        AutomationDraft {
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Later".into(),
            active: true,
            preset: None,
            schedule: Schedule::Monthly { day: 25 },
            starts_at: "2029-01-01T00:00:00Z".into(),
            template: TransactionDraft::Topup(salary),
            amount_mode: Default::default(),
            workday_shift: Default::default(),
            property_id: None,
        },
    )
    .unwrap();
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    let mine = crate::usecases::planning::my_automations::my_automations(&vault, now, "UTC");
    let later = mine.iter().find(|item| item.name == "Later").unwrap();
    assert_eq!(later.next_at, None);
    assert_eq!(later.to_store.as_deref(), Some(card.as_str()));
    assert_eq!(later.stores, vec![card]);
}

/// Q113, the owner's case: «Новое правило» «По расписанию → Записать расход», with and without «да».
#[test]
fn a_rule_on_a_schedule_that_records_an_expense_belongs_to_its_account_and_shows_its_money() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card RUB", StoreKind::Bank, None);
    for (name, asks) in [("Rent", true), ("Gym", false)] {
        let mut nodes = vec![
            json!({ "id": "when", "kind": "trigger.schedule", "params": {
            "every": "month", "interval": "1", "day": 21, "time": "09:00",
        } }),
        ];
        let mut edges = Vec::new();
        if asks {
            nodes.push(json!({ "id": "ask", "kind": "action.confirm", "params": {} }));
            edges.push(json!({ "id": "when.out-ask.in", "from": "when", "from_port": "out", "to": "ask", "to_port": "in" }));
            edges.push(json!({ "id": "ask.true-then.in", "from": "ask", "from_port": "true", "to": "then", "to_port": "in" }));
        } else {
            edges.push(json!({ "id": "when.out-then.in", "from": "when", "from_port": "out", "to": "then", "to_port": "in" }));
        }
        nodes.push(
            json!({ "id": "then", "kind": "action.transaction", "params": {
            "tx_kind": "payment", "account": { "store": card }, "amount": "500", "category": null,
        } }),
        );
        save_scheme(
            &mut vault,
            name,
            json!({ "version": 1, "nodes": nodes, "edges": edges, "comments": [] }),
        );
    }
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    let base = vault.base_currency().to_string();
    for item in crate::usecases::planning::my_automations::my_automations(&vault, now, "UTC") {
        assert_eq!(item.stores, vec![card.clone()], "{}", item.name);
        assert_eq!(item.from_store.as_deref(), Some(card.as_str()));
        assert_eq!(item.to_store, None);
        assert_eq!(item.amount, Some(amount("-500")));
        assert!(
            item.asset
                .as_ref()
                .is_some_and(|asset| asset.symbol.eq_ignore_ascii_case(&base))
        );
        assert_eq!(item.next_at.as_deref(), Some("2026-11-21T09:00:00Z"));
    }
}

fn mine_asset(vault: &crate::service::Session, name: &str) -> String {
    let now = unix_secs("2026-10-24T12:00:00Z").unwrap();
    crate::usecases::planning::my_automations::my_automations(vault, now, "UTC")
        .into_iter()
        .find(|item| item.name == name)
        .and_then(|item| item.asset)
        .unwrap()
        .symbol
        .to_lowercase()
}

fn pay_99_from(vault: &mut crate::service::Session, name: &str, account: &str) {
    save_scheme(
        vault,
        name,
        json!({
            "version": 1,
            "nodes": [
                { "id": "m", "kind": "trigger.manual", "params": {} },
                { "id": "p", "kind": "action.transaction", "params": {
                    "tx_kind": "payment", "account": { "store": account }, "amount": "99", "category": "food",
                } },
            ],
            "edges": [
                { "id": "m.out>p.in", "from": "m", "from_port": "out", "to": "p", "to_port": "in" },
            ],
        }),
    );
}

// Q130: a scheme's sum without an asset reads in its account's currency, as the block «Что будет происходить» says it.
#[test]
fn a_scheme_sum_without_an_asset_is_in_its_account_currency_else_the_base_one() {
    let (_dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    let rub = store(&mut vault, "Rub card", StoreKind::Bank, None);
    crate::usecases::money::stores::set_store_currency(&mut vault, &rub, Some("RUB")).unwrap();
    let plain = store(&mut vault, "Plain card", StoreKind::Bank, None);
    pay_99_from(&mut vault, "From rub", &rub);
    pay_99_from(&mut vault, "From plain", &plain);
    assert_eq!(mine_asset(&vault, "From rub"), "rub");
    assert_eq!(mine_asset(&vault, "From plain"), "usd");
}
