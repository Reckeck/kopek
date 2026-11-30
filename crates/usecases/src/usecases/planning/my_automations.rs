//! Scenarios of "Mine": the list of everything that fires on its own, and
//! the "On" switch of a row. The rows that come from the document are built
//! in `planning::my_automations`; the schemes are read here because their
//! graphs belong to `workflow`, which `planning` may not use.

use crate::calendar::{self, Calendar};
use crate::error::Result;
use crate::model::vault::VaultDoc;
use crate::planning::automation_card::text;
use crate::planning::my_automations::{self as rules, MineItem, MineKind};
use crate::service::Session;
use crate::usecases::planning::automation_card::{action_of, node_stores};
use crate::workflow::graph::{Graph, Node};
use crate::workflow::nodes::triggers::schedule_moments_limited;

/// The money of a scheme's first operation with a fixed amount, signed as it
/// moves (a payment leaves, the rest arrive); without a currency of its own
/// it is booked in its account's (Q130): the one the account it leaves is kept
/// in, else the one it comes to, else the base currency.
fn scheme_money(item: &mut MineItem, doc: &VaultDoc, base: &str, graph: &Graph, node: &Node) {
    let money = action_of(graph, node).money;
    item.from_store = money.from_store;
    item.to_store = money.to_store;
    let Some(amount) = money.amount.filter(|amount| !amount.is_zero()) else {
        return;
    };
    let payment = text(&node.params, "tx_kind").as_deref() == Some("payment");
    item.amount = Some(if payment { -amount } else { amount });
    let code = money
        .currency
        .or_else(|| account_currency(doc, [item.from_store.as_deref(), item.to_store.as_deref()]))
        .unwrap_or_else(|| base.to_string());
    item.asset = Some(crate::workflow::service::vars::asset(doc, &code));
}

/// The currency the first of `accounts` that has one is kept in, lowercase.
fn account_currency(doc: &VaultDoc, accounts: [Option<&str>; 2]) -> Option<String> {
    accounts
        .into_iter()
        .flatten()
        .find_map(|id| doc.store(id)?.currency.as_deref().map(str::to_lowercase))
}

/// The rows of the workflows that are not automations: schemes the user drew.
fn scheme_items(doc: &VaultDoc, base: &str, cal: &Calendar, now: i64, until: i64) -> Vec<MineItem> {
    let mut out = Vec::new();
    for workflow in doc
        .workflows
        .iter()
        .filter(|workflow| workflow.automation.is_none())
    {
        let mut item = MineItem::new(
            MineKind::Scheme,
            &workflow.id,
            &workflow.name,
            workflow.active,
        );
        item.description = workflow.description.clone();
        if let Ok(graph) = Graph::parse(&workflow.graph) {
            let live = || graph.nodes.iter().filter(|node| !node.disabled);
            item.next_at = live()
                .filter(|node| node.kind == "trigger.schedule")
                .filter_map(|node| {
                    schedule_moments_limited(&node.params, cal, now, until, usize::MAX)
                        .0
                        .first()
                        .copied()
                })
                .min()
                .map(calendar::iso);
            item.asks = live().any(|node| node.kind == "action.confirm");
            let operates = live().any(|node| {
                matches!(
                    node.kind.as_str(),
                    "action.transaction" | "action.distribute"
                )
            });
            for store in live().flat_map(|node| node_stores(&graph, node)) {
                item.touch(&store);
            }
            if let Some(node) = live().find(|node| node.kind == "action.transaction") {
                scheme_money(&mut item, doc, base, &graph, node);
            }
            item.notifies = !operates
                && live()
                    .any(|node| matches!(node.kind.as_str(), "action.notify" | "action.reminder"));
        }
        out.push(item);
    }
    out
}

/// Everything that fires on its own, the soonest first; alerts and
/// schemes without a date after them, by name.
pub fn my_automations(vault: &Session, now: i64, zone: &str) -> Vec<MineItem> {
    let cal = Calendar::new(zone);
    let until = rules::lookahead_until(now);
    let mut out: Vec<MineItem> = crate::usecases::planning::automations::automations(vault)
        .iter()
        .map(|automation| {
            let next = vault
                .automation_occurrences(automation, &cal, now, until)
                .into_iter()
                .next();
            rules::repeat_item(automation, next)
        })
        .collect();
    out.extend(scheme_items(
        &vault.doc,
        vault.base_currency(),
        &cal,
        now,
        until,
    ));
    out.extend(rules::reminder_items(&vault.doc));
    out.extend(rules::alert_items(&vault.doc));
    rules::sort_items(&mut out);
    out
}

/// The "On" switch of a row: a scheme or a repeat is switched like a
/// workflow (one with errors stays off), a reminder is muted, an alert
/// switched back on waits for the price again.
pub fn set_my_automation_active(
    vault: &mut Session,
    kind: MineKind,
    id: &str,
    active: bool,
    now: i64,
) -> Result<()> {
    match kind {
        MineKind::Scheme | MineKind::Repeat => {
            crate::usecases::workflow::records::set_workflow_active(vault, id, active, now)?;
            Ok(())
        }
        MineKind::Reminder => {
            vault.transact(|tx| rules::set_reminder_active(&mut tx.doc_mut().reminders, id, active))
        }
        MineKind::Alert => {
            vault.transact(|tx| rules::set_alert_active(&mut tx.doc_mut().price_alerts, id, active))
        }
    }
}
