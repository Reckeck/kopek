//! One agent write as a batch (spec `vault-cli`, E6): [`begin`] copies the
//! whole document, [`finish`] diffs the collections the command's row
//! declares by record key and refuses a change anywhere else, [`restore`]
//! puts the copy back when the command fails or is refused. All three run
//! under the vault lock.
//!
//! The copy is whole so that a put-back is whole: a command that failed half
//! way, or wrote outside its row, leaves nothing behind, wherever it wrote.
//! The check outside the row compares every other collection with the copy
//! (plain equality, no serialization), so an edit in place is seen too; the
//! per-record diff, which serializes, runs on the row's collections only.
//! The paired agents and the agent switch are checked the same way: no
//! command may change them.

use kopek_model::{ChangeCounts, RecordChange};

use crate::error::{Error, Result};
use crate::model::vault::VaultDoc;
use crate::sync::track::Tracker;

use super::collection::Collection;

/// The session's sync bookkeeping that is not in the document, taken out for
/// the batch (see `history::begin_call`).
#[derive(Debug, Default)]
pub(crate) struct SyncKeep {
    pub(crate) tracker: Option<Tracker>,
    pub(crate) announce: std::collections::BTreeSet<String>,
}

/// The copy taken before an agent's command runs.
pub struct Snapshot {
    before: VaultDoc,
    touches: Vec<Collection>,
    sync: Option<SyncKeep>,
}

impl Snapshot {
    pub(crate) fn keep_sync(&mut self, keep: SyncKeep) {
        self.sync = Some(keep);
    }

    pub(crate) fn take_sync(&mut self) -> Option<SyncKeep> {
        self.sync.take()
    }
}

impl std::fmt::Debug for Snapshot {
    fn fmt(&self, out: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        out.debug_struct("Snapshot")
            .field("touches", &self.touches)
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
    /// Local fields no command may change that changed: the paired agents
    /// and the switch (`agents`, `agent_access`, C5).
    pub local: Vec<&'static str>,
}

impl From<Outside> for Error {
    fn from(outside: Outside) -> Self {
        let names: Vec<&str> = outside
            .collections
            .iter()
            .map(|collection| collection.field())
            .chain(outside.local.iter().copied())
            .collect();
        Error::InvalidInput(format!(
            "the command changed what its row does not declare: {}",
            names.join(", ")
        ))
    }
}

/// Copy the whole document; `touches` are the collections the diff reads.
pub fn begin(doc: &VaultDoc, touches: &[Collection]) -> Snapshot {
    Snapshot {
        before: doc.clone(),
        touches: touches.to_vec(),
        sync: None,
    }
}

/// The change since [`begin`], leaving the document and the snapshot as they
/// are: what a preview (E7) and the check before a batch is kept compare.
pub fn compare(doc: &VaultDoc, snapshot: &Snapshot) -> std::result::Result<Change, Outside> {
    let before = &snapshot.before;
    let collections: Vec<Collection> = Collection::ALL
        .iter()
        .copied()
        .filter(|collection| !snapshot.touches.contains(collection))
        .filter(|collection| !collection.same(before, doc))
        .collect();
    let mut local = Vec::new();
    if doc.agents != before.agents {
        local.push("agents");
    }
    if doc.agent_access != before.agent_access {
        local.push("agent_access");
    }
    if !collections.is_empty() || !local.is_empty() {
        return Err(Outside { collections, local });
    }
    let mut change = Change::default();
    let mut failed = Vec::new();
    for &collection in &snapshot.touches {
        // A serialization failure counts as a change outside: refuse rather than guess.
        if collection
            .diff(before, doc, &mut change.records, &mut change.counts)
            .is_err()
        {
            failed.push(collection);
        }
    }
    if !failed.is_empty() {
        return Err(Outside {
            collections: failed,
            local: Vec::new(),
        });
    }
    Ok(change)
}

/// The change since [`begin`]. When something outside `touches` changed,
/// the whole document is put back and the change is refused.
pub fn finish(doc: &mut VaultDoc, snapshot: Snapshot) -> std::result::Result<Change, Outside> {
    match compare(doc, &snapshot) {
        Ok(change) => Ok(change),
        Err(outside) => {
            restore(doc, snapshot);
            Err(outside)
        }
    }
}

/// Put the whole copy back (the command failed or was refused), sync
/// bookkeeping (`doc.sync`: stamps, tombstones) included; only the history
/// and the call journal, which record the batch itself, stay as they are now.
pub fn restore(doc: &mut VaultDoc, snapshot: Snapshot) {
    let mut before = snapshot.before;
    before.agent_changes = std::mem::take(&mut doc.agent_changes);
    before.agent_calls = std::mem::take(&mut doc.agent_calls);
    *doc = before;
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
