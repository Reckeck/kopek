//! «Задним числом» of a rule made with «Новое правило» (Q114): the rule is a small scheme (a
//! monthly `trigger.schedule`, maybe an `action.confirm`, an `action.transaction` expense) saved
//! by `save_workflow`, not an automation. Backdating it from a start day asks «Записать?» for each
//! day its schedule would have run; «да» books the expense on that day.

use serde_json::json;

use crate::Amount;
use crate::calendar::Calendar;
use crate::model::store::{AssetRef, Binding, StoreKind};
use crate::model::transaction::Transaction;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::transactions::add_transaction;
use crate::usecases::workflow::backdate::{catch_up_workflow, missed_occurrences};
use crate::usecases::workflow::records::save_workflow;
use crate::usecases::workflow::runs::{answer_workflow_wait, run_due_workflows};
use crate::workflow::model::WaitKind;
use crate::workflow::service::records::WorkflowDraft;
use pretty_assertions::assert_eq;

const ZONE: &str = "UTC";
const INTERNET: &str = "internet";

/// The graph `graphOfRule` (src/widgets/rule-editor/lib/rule-graph.ts) saves for «По расписанию,
/// со счёта <card>, 21-е число → Записать расход 99, на что: Интернет», with or without «да».
fn rule_graph(card: &str, asks: bool) -> String {
    let when = json!({ "id": "when", "kind": "trigger.schedule", "position": { "x": 0, "y": 0 },
        "disabled": false, "label": "",
        "params": { "every": "month", "interval": "1", "day": 21, "time": "09:00" } });
    let then = json!({ "id": "then", "kind": "action.transaction", "position": { "x": 600, "y": 0 },
        "disabled": false, "label": "",
        "params": { "tx_kind": "payment", "account": { "store": card }, "amount": "99", "category": INTERNET } });
    let graph = if asks {
        let ask = json!({ "id": "ask", "kind": "action.confirm", "position": { "x": 300, "y": 0 },
            "disabled": false, "label": "", "params": {} });
        json!({ "version": 1, "nodes": [when, ask, then], "comments": [], "edges": [
            { "id": "when.out-ask.in", "from": "when", "from_port": "out", "to": "ask", "to_port": "in" },
            { "id": "ask.true-then.in", "from": "ask", "from_port": "true", "to": "then", "to_port": "in" },
        ] })
    } else {
        json!({ "version": 1, "nodes": [when, then], "comments": [], "edges": [
            { "id": "when.out-then.in", "from": "when", "from_port": "out", "to": "then", "to_port": "in" },
        ] })
    };
    graph.to_string()
}

fn rub_card(vault: &mut Session) -> String {
    let card = store(vault, "Карта RUB", StoreKind::Bank, None);
    let found = vault
        .doc
        .stores
        .iter_mut()
        .find(|entry| entry.id == card)
        .unwrap();
    // A card sub-account of the owner's: bound to RUB, no `currency` of its own.
    found.binding = Binding::Asset(AssetRef::fiat("RUB", "Russian Ruble"));
    let mut salary = income_of(
        &card,
        AssetRef::fiat("RUB", "Russian Ruble"),
        "10000",
        "0.011",
        "",
    );
    at(&mut salary, "2026-09-01T10:00:00Z");
    add_transaction(vault, salary).unwrap();
    card
}

fn save_rule(vault: &mut Session, card: &str, asks: bool, now: i64) -> String {
    let draft = WorkflowDraft {
        name: "По расписанию → Записать расход".into(),
        description: String::new(),
        active: true,
        graph: rule_graph(card, asks),
        react_to_workflows: false,
        max_amount: None,
        max_amount_currency: None,
    };
    save_workflow(vault, None, draft, now).unwrap().workflow.id
}

fn answer_all_yes(vault: &mut Session, now: i64) {
    let waits: Vec<String> = vault
        .doc
        .workflow_waits
        .iter()
        .filter(|wait| wait.kind == WaitKind::Confirm)
        .map(|wait| wait.id.clone())
        .collect();
    for wait in waits {
        answer_workflow_wait(vault, &wait, true, now, ZONE).unwrap();
    }
}

/// The expenses booked: (local date, amount, currency, category, account).
fn expenses(vault: &Session) -> Vec<(String, Amount, String, Vec<String>, String)> {
    let cal = Calendar::new(ZONE);
    let mut out: Vec<_> = vault
        .doc
        .transactions
        .iter()
        .filter_map(|tx| match tx {
            Transaction::Payment(inner) => Some((
                cal.date_of_iso(&inner.meta.timestamp)
                    .unwrap()
                    .format("%Y-%m-%d")
                    .to_string(),
                inner.amount,
                inner.asset.symbol.clone(),
                inner.meta.categories.clone(),
                inner.store_id.clone(),
            )),
            _ => None,
        })
        .collect();
    out.sort();
    out
}

fn backdate_from_first_of_october(vault: &mut Session, id: &str, now: i64) -> usize {
    let from = secs("2026-10-01T00:00:00Z");
    let missed = missed_occurrences(vault, id, from, now, ZONE).unwrap();
    let dates: Vec<_> = missed.iter().map(|entry| entry.date.as_str()).collect();
    assert_eq!(dates, vec!["2026-10-21", "2026-11-21"]);
    let ats = missed.iter().map(|entry| secs(&entry.at)).collect();
    catch_up_workflow(vault, id, ats, now, ZONE).unwrap().len()
}

fn owner_case(asks: bool) {
    let (_dir, mut vault) = empty_vault();
    let card = rub_card(&mut vault);
    let created = secs("2026-11-29T16:00:00Z");
    let id = save_rule(&mut vault, &card, asks, created);
    let now = created + 600;
    assert_eq!(backdate_from_first_of_october(&mut vault, &id, now), 2);
    assert!(expenses(&vault).is_empty(), "nothing booked before «да»");
    let asked = vault
        .doc
        .workflow_waits
        .iter()
        .filter(|wait| wait.kind == WaitKind::Confirm)
        .count();
    assert_eq!(asked, 2);
    answer_all_yes(&mut vault, now + 60);
    let want = |day: &str| {
        (
            day.to_string(),
            amount("99"),
            "RUB".to_string(),
            vec![INTERNET.to_string()],
            card.clone(),
        )
    };
    assert_eq!(
        expenses(&vault),
        vec![want("2026-10-21"), want("2026-11-21")]
    );
    // The days are taken: a second backdate finds nothing missed.
    let again = missed_occurrences(&vault, &id, secs("2026-10-01T00:00:00Z"), now, ZONE).unwrap();
    assert!(again.is_empty(), "{again:?}");
}

#[test]
fn a_rule_asking_yes_backdated_from_the_first_of_october_books_both_days_on_yes() {
    owner_case(true);
}

#[test]
fn a_rule_without_yes_backdated_still_asks_and_books_both_days_on_yes() {
    owner_case(false);
}

#[test]
fn the_scheduler_books_the_next_occurrence_of_a_rule_without_yes() {
    let (_dir, mut vault) = empty_vault();
    let card = rub_card(&mut vault);
    let created = secs("2026-11-29T16:00:00Z");
    let id = save_rule(&mut vault, &card, false, created);
    run_due_workflows(&mut vault, secs("2026-12-21T09:05:00Z"), ZONE).unwrap();
    let booked = expenses(&vault);
    assert_eq!(booked.len(), 1, "{booked:?} for {id}");
    assert_eq!(booked[0].0, "2026-12-21");
    assert_eq!(booked[0].1, amount("99"));
    assert_eq!(booked[0].2, "RUB");
}
