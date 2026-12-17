use std::collections::BTreeMap;

use serde_json::json;

use super::RecordState;
use super::manifest_view::{check_incoming, without_retired};

fn state() -> RecordState {
    RecordState {
        value: Some(json!({ "bank": "demo", "mask": "1111" })),
        stamps: None,
        tombstone: None,
    }
}

#[test]
fn records_of_retired_collections_are_dropped_not_refused() {
    let mut incoming = BTreeMap::new();
    for name in ["bank_inbox", "bank_push", "bank_cards", "bank_sources"] {
        incoming.insert(format!("{name}:demo|1111"), state());
    }
    assert!(check_incoming(&incoming).is_err());
    let kept = without_retired(&incoming);
    assert!(kept.is_empty());
    assert!(check_incoming(&kept).is_ok());
}

#[test]
fn other_unknown_collections_are_still_refused() {
    let mut incoming = BTreeMap::new();
    incoming.insert("bank_cards:demo|1111".to_string(), state());
    incoming.insert("nonsense:1".to_string(), state());
    let kept = without_retired(&incoming);
    assert_eq!(kept.len(), 1);
    assert!(check_incoming(&kept).is_err());
}
