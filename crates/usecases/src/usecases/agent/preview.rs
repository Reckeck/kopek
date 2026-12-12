//! What the owner is asked about before an agent's change (spec `vault-cli`,
//! E7): the records a preview run changed, each with its kind and a title the
//! owner can read (a name, never an amount), and the check that the change
//! the owner allowed is the one that runs.

use std::collections::BTreeMap;

use kopek_model::RecordChange;

use super::batch::Change;

/// Fields that name a record for the owner, in order of preference. No field
/// that holds an amount is ever read.
const TITLE_FIELDS: &[&str] = &["name", "title", "label"];

/// The longest title shown, in characters.
const MAX_TITLE: usize = 80;

/// What happened to one record.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum RecordKind {
    Added,
    Changed,
    Removed,
}

impl RecordKind {
    pub fn of(record: &RecordChange) -> Self {
        match (&record.before, &record.after) {
            (None, _) => Self::Added,
            (_, None) => Self::Removed,
            _ => Self::Changed,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Added => "added",
            Self::Changed => "changed",
            Self::Removed => "removed",
        }
    }
}

/// One record of the question.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PreviewRecord {
    /// The `VaultDoc` field.
    pub collection: String,
    pub id: String,
    pub kind: RecordKind,
    /// The record's name as the owner knows it; empty when it has none.
    pub title: String,
}

/// The name in one stored value; empty when it has none.
fn name_in(text: Option<&str>) -> String {
    let Some(text) = text else {
        return String::new();
    };
    let Ok(serde_json::Value::Object(fields)) = serde_json::from_str::<serde_json::Value>(text)
    else {
        return String::new();
    };
    TITLE_FIELDS
        .iter()
        .find_map(|field| {
            fields
                .get(*field)
                .and_then(serde_json::Value::as_str)
                .map(str::trim)
                .filter(|name| !name.is_empty())
        })
        .map(|name| name.chars().take(MAX_TITLE).collect())
        .unwrap_or_default()
}

/// The name of a record as the owner knows it: the name it had (a changed
/// or removed record), with the new one after an arrow when a change renamed
/// it ("Old → New"); an added record's own name.
fn title(record: &RecordChange) -> String {
    let before = name_in(record.before.as_deref());
    let after = name_in(record.after.as_deref());
    match (before.is_empty(), after.is_empty()) {
        (true, _) => after,
        (false, true) => before,
        (false, false) if before == after || record.after.is_none() => before,
        (false, false) => format!("{before} → {after}"),
    }
}

/// The first `limit` records of `change` as the owner sees them: removed
/// first, then changed, then added, so a removal never hides in «и ещё N».
pub fn describe(change: &Change, limit: usize) -> Vec<PreviewRecord> {
    let mut records: Vec<&RecordChange> = change.records.iter().collect();
    records.sort_by_key(|record| std::cmp::Reverse(RecordKind::of(record)));
    records
        .into_iter()
        .take(limit)
        .map(|record| PreviewRecord {
            collection: record.collection.clone(),
            id: record.id.clone(),
            kind: RecordKind::of(record),
            title: title(record),
        })
        .collect()
}

/// Changed and removed records by `(collection, id)`; added ones counted per collection.
type Shape<'change> = (
    BTreeMap<(&'change str, &'change str), RecordKind>,
    BTreeMap<&'change str, usize>,
);

/// What two runs of one command must share: the changed and removed records
/// by key, and how many records each collection gained (an added record gets
/// a fresh id on every run). Values may differ (a time of change).
fn shape(change: &Change) -> Shape<'_> {
    let mut keyed = BTreeMap::new();
    let mut added = BTreeMap::new();
    for record in &change.records {
        match RecordKind::of(record) {
            RecordKind::Added => *added.entry(record.collection.as_str()).or_insert(0) += 1,
            kind => {
                keyed.insert((record.collection.as_str(), record.id.as_str()), kind);
            }
        }
    }
    (keyed, added)
}

/// Whether `now` changes the same records in the same way as the `preview`
/// the owner allowed.
pub fn same_change(preview: &Change, now: &Change) -> bool {
    preview.counts == now.counts && shape(preview) == shape(now)
}

#[cfg(test)]
mod tests {
    use kopek_model::ChangeCounts;

    use super::*;

    fn record(
        collection: &str,
        id: &str,
        before: Option<&str>,
        after: Option<&str>,
    ) -> RecordChange {
        RecordChange {
            collection: collection.into(),
            id: id.into(),
            before: before.map(Into::into),
            after: after.map(Into::into),
        }
    }

    fn change(records: Vec<RecordChange>) -> Change {
        let mut counts = ChangeCounts::default();
        for record in &records {
            match RecordKind::of(record) {
                RecordKind::Added => counts.added += 1,
                RecordKind::Changed => counts.changed += 1,
                RecordKind::Removed => counts.removed += 1,
            }
        }
        Change { records, counts }
    }

    #[test]
    fn agent_preview_names_records_by_their_name_and_never_an_amount() {
        let removed = record(
            "contacts",
            "c1",
            Some(r#"{"id":"c1","name":"Invented Shop","amount":"125.50"}"#),
            None,
        );
        let changed = record(
            "transactions",
            "t1",
            Some(r#"{"id":"t1","amount":"10"}"#),
            Some(r#"{"id":"t1","amount":"12"}"#),
        );
        let described = describe(&change(vec![removed, changed]), 10);
        assert_eq!(described[0].title, "Invented Shop");
        assert_eq!(described[0].kind, RecordKind::Removed);
        assert_eq!(
            described[1].title, "",
            "no name: the dialog opens the record"
        );
        assert_eq!(described[1].kind, RecordKind::Changed);
        let text = format!("{described:?}");
        assert!(!text.contains("125") && !text.contains("12\""), "{text}");
    }

    #[test]
    fn agent_preview_lists_removed_then_changed_then_added() {
        let mut records: Vec<RecordChange> = (0..30)
            .map(|index| record("contacts", &format!("new{index}"), None, Some("{}")))
            .collect();
        records.push(record("contacts", "c1", Some("{}"), Some(r#"{"x":1}"#)));
        records.push(record("contacts", "gone", Some(r#"{"name":"Gone"}"#), None));
        let described = describe(&change(records), 25);
        assert_eq!(described[0].kind, RecordKind::Removed);
        assert_eq!(described[0].title, "Gone");
        assert_eq!(described[1].kind, RecordKind::Changed);
        assert!(
            described[2..]
                .iter()
                .all(|item| item.kind == RecordKind::Added)
        );
    }

    #[test]
    fn agent_preview_names_a_renamed_record_by_both_names() {
        let renamed = record(
            "contacts",
            "c1",
            Some(r#"{"name":"Old Shop"}"#),
            Some(r#"{"name":"New Shop"}"#),
        );
        let edited = record(
            "contacts",
            "c2",
            Some(r#"{"name":"Same Shop","note":"a"}"#),
            Some(r#"{"name":"Same Shop","note":"b"}"#),
        );
        let described = describe(&change(vec![renamed, edited]), 10);
        assert_eq!(described[0].title, "Old Shop → New Shop");
        assert_eq!(described[1].title, "Same Shop");
    }

    #[test]
    fn agent_preview_list_is_cut_at_the_limit() {
        let records = (0..30)
            .map(|index| record("contacts", &format!("c{index}"), None, Some("{}")))
            .collect();
        assert_eq!(describe(&change(records), 25).len(), 25);
    }

    #[test]
    fn agent_same_change_ignores_new_ids_and_values_but_not_other_records() {
        let preview = change(vec![
            record("contacts", "new-1", None, Some(r#"{"name":"A"}"#)),
            record("contacts", "c1", Some("{}"), None),
        ]);
        let rerun = change(vec![
            record(
                "contacts",
                "new-2",
                None,
                Some(r#"{"name":"A","at":"later"}"#),
            ),
            record("contacts", "c1", Some(r#"{"x":1}"#), None),
        ]);
        assert!(same_change(&preview, &rerun));
        let other_record = change(vec![
            record("contacts", "new-2", None, Some("{}")),
            record("contacts", "c2", Some("{}"), None),
        ]);
        assert!(!same_change(&preview, &other_record));
        let other_kind = change(vec![
            record("contacts", "new-2", None, Some("{}")),
            record("contacts", "c1", Some("{}"), Some("{}")),
        ]);
        assert!(!same_change(&preview, &other_kind));
        let more = change(vec![
            record("contacts", "new-2", None, Some("{}")),
            record("contacts", "new-3", None, Some("{}")),
            record("contacts", "c1", Some("{}"), None),
        ]);
        assert!(!same_change(&preview, &more));
    }
}
