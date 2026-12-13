//! The rows of the owner's own agent settings (`commands::agents`, T5):
//! closed to every agent, whatever its rights (C5: never its own rights).
//! Kept apart from `table.rs` while that file is reworked in parallel; the
//! guard tests treat both as one table. Sorted by name.

use super::Area::Security;
use super::{Command, read, write};

const OWN: &str = "the owner's own agent settings";

pub(crate) const OWNER_COMMANDS: &[Command] = &[
    write("answer_agent_approval", Security).closed(OWN),
    write("cancel_agent_pairing", Security).closed(OWN),
    write("confirm_agent_pairing", Security).closed(OWN),
    read("get_agent_journal", Security).closed(OWN),
    read("list_agent_approvals", Security).closed(OWN),
    read("list_agents", Security).closed(OWN),
    write("reject_agent_pairing", Security).closed(OWN),
    write("rename_agent", Security).closed(OWN),
    write("revoke_agent", Security).closed(OWN),
    write("set_agent_access", Security).closed(OWN),
    write("set_agent_ask_every_change", Security).closed(OWN),
    write("set_agent_rights", Security).closed(OWN),
    write("start_agent_pairing", Security).closed(OWN),
    write("undo_agent_change", Security).closed(OWN),
];
