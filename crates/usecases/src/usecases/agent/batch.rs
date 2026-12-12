//! One agent write as a batch (spec `vault-cli`, E6 scoped): [`begin`] copies
//! only the collections the command's row declares, [`finish`] diffs them by
//! record key and refuses a change outside them, [`restore`] puts the copies
//! back when the command fails. All three run under the vault lock.
//!
//! The check outside the declared collections is cheap on purpose: the record
//! count of every other list and the value of every other single object
//! (settings and the like). An edit in place of a record outside the row
//! keeps the count; that is caught by the table's tests (`assert_touches`
//! runs commands on a whole document), not at run time.

use kopek_model::{ChangeCounts, RecordChange};

use crate::error::{Error, Result};
use crate::model::vault::VaultDoc;

use super::collection::{Collection, Part};

/// The copies taken before an agent's command runs.
pub struct Snapshot {
    touched: Vec<Box<dyn Part>>,
    /// Single objects outside `touches`: small, copied whole for the check.
    other_singles: Vec<Box<dyn Part>>,
    /// Record counts of the lists outside `touches`.
    other_counts: Vec<(Collection, usize)>,
}

impl std::fmt::Debug for Snapshot {
    fn fmt(&self, out: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        out.debug_struct("Snapshot")
            .field(
                "touched",
                &self
                    .touched
                    .iter()
                    .map(|part| part.collection())
                    .collect::<Vec<_>>(),
            )
            .finish_non_exhaustive()
    }
}

/// What one batch changed, per record.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Change {
    pub records: Vec<RecordChange>,
    pub counts: ChangeCounts,
}

impl Change {
    /// Records added, changed and removed: what the asking rule (E7) compares.
    pub fn size(&self) -> u32 {
        self.counts.size()
    }

    pub fn is_empty(&self) -> bool {
        self.records.is_empty()
    }
}

/// Why [`finish`] refused a change.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outside {
    /// The collections that changed though the row does not declare them.
    pub collections: Vec<Collection>,
}

impl From<Outside> for Error {
    fn from(outside: Outside) -> Self {
        let names: Vec<&str> = outside
            .collections
            .iter()
            .map(|collection| collection.field())
            .collect();
        Error::InvalidInput(format!(
            "the command changed what its row does not declare: {}",
            names.join(", ")
        ))
    }
}

/// Copy the collections in `touches`, and what the outside check needs.
pub fn begin(doc: &VaultDoc, touches: &[Collection]) -> Snapshot {
    let mut snapshot = Snapshot {
        touched: Vec::with_capacity(touches.len()),
        other_singles: Vec::new(),
        other_counts: Vec::new(),
    };
    for &collection in Collection::ALL {
        if touches.contains(&collection) {
            snapshot.touched.push(collection.save(doc));
        } else if collection.is_single() {
            snapshot.other_singles.push(collection.save(doc));
        } else {
            snapshot
                .other_counts
                .push((collection, collection.len(doc)));
        }
    }
    snapshot
}

/// The change since [`begin`], leaving the document and the snapshot as they
/// are: what a preview (E7) and the check before a batch is kept compare.
pub fn compare(doc: &VaultDoc, snapshot: &Snapshot) -> std::result::Result<Change, Outside> {
    let mut outside = Vec::new();
    for (collection, count) in &snapshot.other_counts {
        if collection.len(doc) != *count {
            outside.push(*collection);
        }
    }
    for part in &snapshot.other_singles {
        let mut scratch = ChangeCounts::default();
        let mut records = Vec::new();
        // A serialization failure counts as a change: refuse rather than guess.
        if part.diff(doc, &mut records, &mut scratch).is_err() || !records.is_empty() {
            outside.push(part.collection());
        }
    }
    if !outside.is_empty() {
        return Err(Outside {
            collections: outside,
        });
    }
    let mut change = Change::default();
    let mut failed = Vec::new();
    for part in &snapshot.touched {
        if part
            .diff(doc, &mut change.records, &mut change.counts)
            .is_err()
        {
            failed.push(part.collection());
        }
    }
    if !failed.is_empty() {
        return Err(Outside {
            collections: failed,
        });
    }
    Ok(change)
}

/// The change since [`begin`]. When something outside `touches` changed,
/// everything the snapshot holds is put back and the change is refused.
pub fn finish(doc: &mut VaultDoc, snapshot: Snapshot) -> std::result::Result<Change, Outside> {
    match compare(doc, &snapshot) {
        Ok(change) => Ok(change),
        Err(outside) => {
            restore(doc, snapshot);
            Err(outside)
        }
    }
}

/// Put every copy of the snapshot back (the command failed or was refused).
pub fn restore(doc: &mut VaultDoc, snapshot: Snapshot) {
    for part in snapshot.touched.into_iter().chain(snapshot.other_singles) {
        part.restore(doc);
    }
}

/// Test helper for the table: run `command` on a copy of `doc` and fail when it
/// changed a field of the document outside `touches` (a whole-document
/// compare, field by field through JSON; too slow for run time).
pub fn changed_fields(before: &VaultDoc, after: &VaultDoc) -> Result<Vec<String>> {
    let left = serde_json::to_value(before).map_err(|error| Error::Serialize(error.to_string()))?;
    let right = serde_json::to_value(after).map_err(|error| Error::Serialize(error.to_string()))?;
    let (Some(left), Some(right)) = (left.as_object(), right.as_object()) else {
        return Ok(Vec::new());
    };
    Ok(right
        .iter()
        .filter(|(name, value)| left.get(*name) != Some(*value))
        .map(|(name, _)| name.clone())
        .filter(|name| !super::collection::NOT_COLLECTIONS.contains(&name.as_str()))
        .collect())
}
