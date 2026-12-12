//! Automations and workflows: deleting them, their drafts and tests, and
//! running them now, as of a past moment and in a catch-up, each as the
//! agent with an invented automation.

use kopek_base::calendar::now_secs;
use kopek_model::{TestExpect, WorkflowTest};
use kopek_usecases::usecases::planning::automations;
use kopek_usecases::usecases::workflow::{backdate, records, runs};
use serde_json::json;

use super::Harness;
use super::fixtures::income;

const DAY: i64 = 86_400;
const ZONE: &str = "UTC";

/// A bank with 1000 USD and a monthly automation of 10 USD from it.
fn with_automation(harness: &Harness, starts_at: &str) -> String {
    let bank = harness.bank("Invented Bank");
    harness.booked(&income(&bank, "1000"));
    harness.automation(&bank, "10", starts_at)
}

fn now_iso() -> String {
    kopek_base::calendar::iso(now_secs())
}

#[test]
fn deleting_an_automation_takes_its_workflow_and_runs() {
    let harness = Harness::new();
    let id = with_automation(&harness, &now_iso());
    harness.seed(|vault| automations::run_automation(vault, &id, now_secs()));
    let (_, counts) = harness.applied("delete_automation", json!({ "id": id }));
    assert!(counts.removed >= 2, "the workflow and its run: {counts:?}");
}

#[test]
fn deleting_a_workflow_takes_its_runs() {
    let harness = Harness::new();
    let id = with_automation(&harness, &now_iso());
    harness.seed(|vault| automations::run_automation(vault, &id, now_secs()));
    let (_, counts) = harness.applied_body("delete_workflow", |vault| {
        records::delete_workflow(vault, &id).map(|()| json!(null))
    });
    assert!(counts.removed >= 2, "the workflow and its run: {counts:?}");
}

#[test]
fn discarding_a_draft_and_deleting_a_test_change_only_the_workflow() {
    let harness = Harness::new();
    let id = with_automation(&harness, &now_iso());
    harness.seed(|vault| automations::detach_automation(vault, &id));
    let graph = harness.doc().workflows[0].graph.clone();
    harness.seed(|vault| records::save_workflow_draft(vault, &id, &graph, now_secs()));
    let (_, counts) = harness.applied_body("discard_workflow_draft", |vault| {
        records::discard_workflow_draft(vault, &id).map(|saved| json!(saved.id))
    });
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
    let test = WorkflowTest {
        id: String::new(),
        name: "Invented check".into(),
        trigger_node: None,
        at: None,
        answers: None,
        expect: TestExpect {
            outcome: "done".into(),
            transactions: None,
            queued: None,
            notices: None,
        },
    };
    let saved = harness.seed(|vault| records::save_workflow_test(vault, &id, test));
    let test_id = saved.tests[0].id.clone();
    let (_, counts) = harness.applied_body("delete_workflow_test", |vault| {
        records::delete_workflow_test(vault, &id, &test_id).map(|saved| json!(saved.id))
    });
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 1, 0));
}

#[test]
fn running_an_automation_books_its_operation_and_run() {
    let harness = Harness::new();
    let id = with_automation(&harness, &now_iso());
    let (_, counts) = harness.applied("run_automation", json!({ "id": id }));
    assert!(counts.added >= 2, "the operation and the run: {counts:?}");
}

#[test]
fn running_a_workflow_now_books_its_operation_and_run() {
    let harness = Harness::new();
    let id = with_automation(&harness, &now_iso());
    let (_, counts) = harness.applied_body("run_workflow_now", |vault| {
        runs::run_workflow_now(vault, &id, None, now_secs(), ZONE)
            .map(|report| json!(report.run.id))
    });
    assert!(counts.added >= 2, "the operation and the run: {counts:?}");
}

#[test]
fn a_run_as_of_the_past_asks_and_its_undo_takes_the_question_back() {
    let harness = Harness::new();
    let id = with_automation(&harness, &now_iso());
    let at = kopek_base::calendar::iso(now_secs() - 10 * DAY);
    let (run, counts) = harness.applied_body("run_workflow_as_of", |vault| {
        let at = backdate::moment(&at)?;
        backdate::run_workflow_as_of(vault, &id, at, now_secs(), ZONE)
            .map(|report| json!(report.run.id))
    });
    assert!(counts.added >= 2, "the run and its question: {counts:?}");
    let run = run.as_str().expect("run id").to_string();
    let (_, counts) = harness.applied_body("undo_backdated_runs", |vault| {
        backdate::undo_backdated_runs(vault, std::slice::from_ref(&run)).map(|()| json!(null))
    });
    assert!(counts.removed >= 1, "the question: {counts:?}");
}

#[test]
fn catching_up_asks_for_each_missed_occurrence() {
    let harness = Harness::new();
    let start = kopek_base::calendar::iso(now_secs() - 70 * DAY);
    let id = with_automation(&harness, &start);
    let from = now_secs() - 69 * DAY;
    let missed =
        harness.seed(|vault| backdate::missed_occurrences(vault, &id, from, now_secs(), ZONE));
    assert!(
        !missed.is_empty(),
        "a repeat started 70 days ago missed a month"
    );
    let ats: Vec<String> = missed.into_iter().map(|occurrence| occurrence.at).collect();
    let (_, counts) = harness.applied_body("catch_up_workflow", |vault| {
        let ats = ats
            .iter()
            .map(|at| backdate::moment(at))
            .collect::<kopek_base::Result<Vec<_>>>()?;
        backdate::catch_up_workflow(vault, &id, ats, now_secs(), ZONE)
            .map(|reports| json!(reports.len()))
    });
    assert!(counts.added >= 2, "a run and a question: {counts:?}");
}

/// An empty bank whose monthly automation of 10 USD started 40 days ago: the
/// due runs are refused for want of money. The bank and a refused run.
fn refused_run(harness: &Harness) -> (String, kopek_model::WorkflowRun) {
    let bank = harness.bank("Invented Bank");
    let id = harness.automation(
        &bank,
        "10",
        &kopek_base::calendar::iso(now_secs() - 40 * DAY),
    );
    harness.seed(|vault| runs::run_due_workflows(vault, now_secs(), ZONE).map(drop));
    let run = harness
        .doc()
        .workflow_runs
        .into_iter()
        .find(|run| {
            run.workflow_id == id && matches!(run.outcome, kopek_model::RunOutcome::Rejected { .. })
        })
        .expect("a refused run");
    (bank, run)
}

#[test]
fn retrying_a_refused_run_books_its_operation() {
    let harness = Harness::new();
    let (bank, run) = refused_run(&harness);
    harness.booked(&income(&bank, "1000"));
    let (_, counts) = harness.applied_body("retry_automation_run", |vault| {
        automations::retry_automation_run(vault, &run.id, now_secs() + 60, ZONE)
            .map(|made| json!(made.meta().id))
    });
    assert!(counts.added >= 1, "the operation: {counts:?}");
}

#[test]
fn discarding_a_queued_batch_skips_its_refused_run() {
    let harness = Harness::new();
    let (_, run) = refused_run(&harness);
    harness.seed(|vault| {
        vault.doc.workflow_queue.push(kopek_model::QueuedActions {
            id: "invented-queue".into(),
            workflow_id: run.workflow_id.clone(),
            run_id: run.id.clone(),
            created_at: now_iso(),
            summary: "Invented payment".into(),
            transactions: Vec::new(),
        });
        Ok(())
    });
    let (_, counts) = harness.applied_body("discard_workflow_queued", |vault| {
        records::discard_queued(vault, "invented-queue").map(|()| json!(null))
    });
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 1, 1),
        "the batch goes, its run is skipped"
    );
}
