//! A graph saved before «every N days» kept the start moment holds a date-only anchor (the UTC
//! date of the start, a day early east of UTC). It is read from the automation's own start.

use crate::calendar::Calendar;
use crate::model::planning::{Schedule, TransactionDraft};
use crate::model::store::StoreKind;
use crate::model::transaction::{TopupTx, Transaction};
use crate::planning::automations::AutomationDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::planning::automation_rules::run_graph;
use crate::usecases::planning::automations::create_automation;
use crate::usecases::workflow::runs::{dry_run_workflow, run_workflow_now};
use crate::workflow::graph::Graph;
use crate::workflow::nodes::triggers::schedule_moments_limited;
use pretty_assertions::assert_eq;

fn every_three_days(vault: &mut Session) -> String {
    let card = store(vault, "Card", StoreKind::Bank, None);
    let Transaction::Topup(inner) = income(&card, "1", "salary") else {
        unreachable!()
    };
    create_automation(
        vault,
        AutomationDraft {
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Every three days".into(),
            active: true,
            preset: None,
            schedule: Schedule::EveryNDays { days: 3 },
            starts_at: "2026-03-01T21:00:00Z".into(),
            template: TransactionDraft::Topup(TopupTx { ..inner }),
            amount_mode: Default::default(),
            workday_shift: Default::default(),
            property_id: None,
        },
    )
    .unwrap()
    .id
}

#[test]
fn an_old_date_only_anchor_is_read_from_the_start_moment() {
    let (_dir, mut vault) = empty_vault();
    let id = every_three_days(&mut vault);
    let workflow = vault
        .doc
        .workflows
        .iter_mut()
        .find(|workflow| workflow.id == id)
        .unwrap();
    let mut stored = Graph::parse(&workflow.graph).unwrap();
    for node in &mut stored.nodes {
        if node.id == crate::workflow::automation::TRIGGER {
            node.params.insert("anchor".into(), "2026-03-01".into());
        }
    }
    workflow.graph = stored.to_json();
    let workflow = workflow.clone();

    let graph = run_graph(&vault.doc, &workflow).unwrap();
    let trigger = graph.node(crate::workflow::automation::TRIGGER).unwrap();
    let cal = Calendar::new("Europe/Moscow");
    let after = secs("2026-03-01T00:00:00Z");
    let until = secs("2026-03-08T23:00:00Z");
    let (moments, _) = schedule_moments_limited(&trigger.params, &cal, after, until, 50);
    let days: Vec<String> = moments
        .iter()
        .map(|moment| cal.date_of(*moment).to_string())
        .collect();
    assert_eq!(days, ["2026-03-02", "2026-03-05", "2026-03-08"]);
}

#[test]
fn the_preview_of_an_old_anchor_matches_the_run() {
    let (_dir, mut vault) = empty_vault();
    let id = every_three_days(&mut vault);
    let workflow = vault
        .doc
        .workflows
        .iter_mut()
        .find(|workflow| workflow.id == id)
        .unwrap();
    let mut stored = Graph::parse(&workflow.graph).unwrap();
    for node in &mut stored.nodes {
        if node.id == crate::workflow::automation::TRIGGER {
            node.params.insert("anchor".into(), "2026-03-01".into());
        }
    }
    workflow.graph = stored.to_json();
    let stored_json = workflow.graph.clone();
    let now = secs("2026-03-08T23:00:00Z");
    let zone = "Europe/Moscow";

    let preview = dry_run_workflow(
        &vault,
        &stored_json,
        Some(&id),
        None,
        Default::default(),
        now,
        zone,
    )
    .unwrap();
    let run = run_workflow_now(&mut vault, &id, None, now, zone).unwrap();
    let stamps = |report: &crate::workflow::exec::RunReport| -> Vec<String> {
        report
            .transactions
            .iter()
            .map(|tx| tx.meta().timestamp.clone())
            .collect()
    };
    assert_eq!(stamps(&preview).len(), 1);
    assert_eq!(stamps(&preview), stamps(&run));
}
