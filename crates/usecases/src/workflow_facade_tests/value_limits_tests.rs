//! A value that grows past the limits (a long text, a long list, too much in all) fails the run.

use crate::workflow::RunOutcome;
use serde_json::{Value, json};

fn edge(from: &str, from_port: &str, to: &str, to_port: &str) -> Value {
    json!({
        "id": format!("{from}.{from_port}>{to}.{to_port}"),
        "from": from, "from_port": from_port, "to": to, "to_port": to_port,
    })
}

fn outcome_of(separator: &str, dates: usize) -> RunOutcome {
    let dir = tempfile::tempdir().unwrap();
    let vault = crate::service::Session::create(dir.path().join("test.wallet"), "pw").unwrap();
    let slots = ["a", "b", "c", "d"];
    let mut nodes = vec![
        json!({ "id": "t", "kind": "trigger.manual", "params": {} }),
        json!({ "id": "l", "kind": "list.make", "params": {} }),
        json!({ "id": "j", "kind": "text.join", "params": { "separator": separator } }),
        json!({ "id": "e", "kind": "action.emit", "params": { "name": "joined" } }),
    ];
    let mut edges = vec![
        edge("t", "out", "e", "in"),
        edge("l", "items", "j", "items"),
        edge("j", "text", "e", "payload"),
    ];
    for slot in slots.iter().take(dates) {
        let id = format!("d{slot}");
        nodes.push(
            json!({ "id": id, "kind": "date.add", "params": { "unit": "days", "amount": 1 } }),
        );
        edges.push(edge(&id, "date", "l", slot));
    }
    let graph = json!({ "version": 1, "nodes": nodes, "edges": edges }).to_string();
    crate::usecases::workflow::runs::dry_run_workflow(
        &vault,
        &graph,
        None,
        None,
        std::collections::BTreeMap::new(),
        crate::calendar::now_secs() + 5,
        "UTC",
    )
    .unwrap()
    .run
    .outcome
}

#[test]
fn a_joined_text_over_the_limit_fails_the_run() {
    let outcome = outcome_of(&"x".repeat(600_000), 3);
    assert!(
        matches!(&outcome, RunOutcome::Failed { message } if message.contains("too large")),
        "{outcome:?}"
    );
}

#[test]
fn a_joined_text_under_the_limit_runs() {
    assert_eq!(outcome_of(", ", 3), RunOutcome::Done);
}
