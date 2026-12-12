//! An agent's write as one batch (spec `vault-cli`, E6, E7, E11): the
//! collections a command may change, the per-record diff, putting things back
//! on an error, the history kept for undo, the journal and the mark of who
//! changed a record. No Tauri here: the app calls [`begin_call`] and
//! [`finish_call`] under its vault lock around the command.

mod batch;
mod calls;
#[cfg(test)]
mod calls_tests;
mod collection;
mod history;
pub mod pairing;
#[cfg(test)]
mod pairing_tests;
mod preview;
#[cfg(test)]
mod tests;

pub use batch::{Change, Outside, Snapshot, begin, changed_fields, compare, finish, restore};
pub use calls::{CallNote, note_call, prune_calls};
pub use collection::{Collection, NOT_COLLECTIONS};
pub use history::{
    AgentCall, AgentMark, ChangeSummary, JournalEntry, MAX_CHANGE_RECORDS, UndoRefusal, UndoReport,
    begin_call, changed_by_agent, finish_call, journal, prune, take_back, undo, undo_refusal,
};
pub use preview::{PreviewRecord, RecordKind, describe, same_change};
