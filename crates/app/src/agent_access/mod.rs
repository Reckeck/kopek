//! Agent access: the hand-written table of every IPC command with its area,
//! whether it reads or writes, and its risk flags (spec `vault-cli`, E1).
//!
//! An agent's call is checked against [`COMMANDS`] before anything runs: a
//! command that is not in the table, or is [`Command::closed`], is refused;
//! the area and [`Access`] decide which of the agent's rights it needs; the
//! flags decide whether the owner is asked in the app (E7). The guard tests
//! in `tests.rs` keep the table equal to the registered command list.
//! `docs/agent-access.md` explains the areas and how to add a row.

// Nothing outside the tests reads the table until the socket (T3) lands.
#![cfg_attr(not(test), allow(dead_code, unused_imports))]

mod approval;
mod batch;
#[cfg(test)]
mod batch_tests;
mod owner_rows;
mod table;
#[cfg(test)]
mod tests;
pub use approval::AgentApprovals;
pub(crate) use approval::{ASK_TIMEOUT, Answer, LISTED_RECORDS};
pub(crate) use batch::{AgentWrites, Check, Ran, preview_as_agent, run_as_agent, run_checked};
pub(crate) use owner_rows::OWNER_COMMANDS;
pub(crate) use table::COMMANDS;

/// What a command touches. An agent's rights are given per area, separately
/// for reading and writing (E5); `Contacts` and `Documents` start closed to
/// reading until the owner switches them on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum Area {
    /// Operations, categories and their rules, transfers in transit, flows, enrichment, cashback bookings.
    Operations,
    /// Accounts (stores), deposits, loyalty programs, account-level settings.
    Accounts,
    /// Budgets, month plan, goals, envelopes, savings, the emergency fund, calculators and scenarios.
    Planning,
    /// Everything that acts later: automations, workflows, reminders, price alerts.
    Automations,
    /// Contacts, debts and shared events (closed to reading until switched on).
    Contacts,
    /// Documents, their templates and attachments (closed to reading until switched on).
    Documents,
    /// Property, rent, utilities, vehicles and their valuations.
    Property,
    /// Tax settings, boards and reports.
    Taxes,
    /// Portfolio, prices, rates, inflation and data sources.
    Investments,
    /// The crypto module and the exchange import.
    Crypto,
    /// Read-only analytics: reports, dashboard, calendar, net worth.
    Reports,
    /// Vault and app settings, notifications, themes, UI state.
    Settings,
    /// Protection: passwords, PIN, biometrics, autolock, keys. Always closed.
    Security,
    /// Devices, pairing, sync and vault handover. Always closed.
    DevicesSync,
    /// Vault files, backups, sandbox, updates and the app's lifecycle. Always closed.
    VaultLifecycle,
    /// Debug-only tools. Always closed.
    Development,
}

/// Whether a command only reads or may change anything (the vault, a file,
/// the app's settings, the OS). A command that writes even incidentally is `Write`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Access {
    Read,
    Write,
}

/// The risk flags of one command. See `docs/agent-access.md`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub(crate) struct Flags {
    /// Returns or takes a secret (password, PIN, key, token).
    pub secret: bool,
    /// Opens a native dialog or window, or hands something to another program.
    pub dialog: bool,
    /// Talks to an outside address.
    pub network: bool,
    /// The outside address comes from the caller or from what the caller saved.
    pub network_target_chosen_by_caller: bool,
    /// May change many records at once.
    pub bulk: bool,
    /// Deletes or removes records.
    pub delete: bool,
    /// Creates or changes something that acts later on its own.
    pub runs_later: bool,
    /// Writes after a network request, releasing the vault lock midway (E8).
    pub releases_lock: bool,
    /// The agent call path must not start the background enrichment; its write would land outside the agent's batch.
    pub enriches: bool,
}

/// One row of the table.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Command {
    pub name: &'static str,
    pub area: Area,
    pub access: Access,
    pub flags: Flags,
    /// `Some(reason)`: never callable by an agent, whatever its rights.
    pub closed: Option<&'static str>,
    /// Registered in debug builds only (`#[cfg(debug_assertions)]`).
    pub dev_only: bool,
    /// The agent needs read rights in these areas too: the answer carries names or titles from them.
    pub also_reads: &'static [Area],
    /// The agent needs write rights in these areas too: the write changes records there.
    pub also_writes: &'static [Area],
    /// Arguments that widen the answer, each with the command that answers the same data by itself:
    /// when one is set, the agent needs the rights of that command too.
    pub widened_by: &'static [(&'static str, &'static str)],
    /// The vault collections a write may change (E6 scoped): only these are
    /// copied and diffed; a change elsewhere is refused. Empty for a read.
    pub touches: &'static [kopek_usecases::usecases::agent::Collection],
}

/// The commands that write after a network request and stay open: the
/// app's own refresh of rates (E8). `refresh_all` and `import_bybit_history`
/// were here too; they are closed until their touches are verified.
pub(crate) const RELEASES_LOCK_ALLOWED: &[&str] = &["ensure_fx"];

const NO_FLAGS: Flags = Flags {
    secret: false,
    dialog: false,
    network: false,
    network_target_chosen_by_caller: false,
    bulk: false,
    delete: false,
    runs_later: false,
    releases_lock: false,
    enriches: false,
};

const fn row(name: &'static str, area: Area, access: Access) -> Command {
    Command {
        name,
        area,
        access,
        flags: NO_FLAGS,
        closed: None,
        dev_only: false,
        also_reads: &[],
        also_writes: &[],
        widened_by: &[],
        touches: &[],
    }
}

/// A command that only reads.
const fn read(name: &'static str, area: Area) -> Command {
    row(name, area, Access::Read)
}

/// A command that may change something.
const fn write(name: &'static str, area: Area) -> Command {
    row(name, area, Access::Write)
}

impl Command {
    const fn secret(mut self) -> Self {
        self.flags.secret = true;
        self
    }

    const fn dialog(mut self) -> Self {
        self.flags.dialog = true;
        self
    }

    const fn network(mut self) -> Self {
        self.flags.network = true;
        self
    }

    const fn network_target_chosen_by_caller(mut self) -> Self {
        self.flags.network = true;
        self.flags.network_target_chosen_by_caller = true;
        self
    }

    const fn bulk(mut self) -> Self {
        self.flags.bulk = true;
        self
    }

    const fn delete(mut self) -> Self {
        self.flags.delete = true;
        self
    }

    const fn runs_later(mut self) -> Self {
        self.flags.runs_later = true;
        self
    }

    const fn releases_lock(mut self) -> Self {
        self.flags.releases_lock = true;
        self
    }

    const fn enriches(mut self) -> Self {
        self.flags.enriches = true;
        self
    }

    const fn also_reads(mut self, areas: &'static [Area]) -> Self {
        self.also_reads = areas;
        self
    }

    const fn widened_by(mut self, arguments: &'static [(&'static str, &'static str)]) -> Self {
        self.widened_by = arguments;
        self
    }

    const fn also_writes(mut self, areas: &'static [Area]) -> Self {
        self.also_writes = areas;
        self
    }

    const fn touches(
        mut self,
        collections: &'static [kopek_usecases::usecases::agent::Collection],
    ) -> Self {
        self.touches = collections;
        self
    }

    const fn dev_only(mut self) -> Self {
        self.dev_only = true;
        self
    }

    const fn closed(mut self, reason: &'static str) -> Self {
        self.closed = Some(reason);
        self
    }

    /// Whether a change by this command waits for the owner's «Разрешить» (E7).
    pub(crate) const fn asks_owner(&self) -> bool {
        self.flags.delete || self.flags.bulk || self.flags.runs_later
    }
}

/// The row of `name`, if the table (or the owner's rows) has one.
pub(crate) fn find(name: &str) -> Option<&'static Command> {
    [COMMANDS, OWNER_COMMANDS].into_iter().find_map(|rows| {
        rows.binary_search_by(|command| command.name.cmp(name))
            .ok()
            .map(|index| &rows[index])
    })
}

/// Every row: the table and the owner's rows.
pub(crate) fn all_rows() -> impl Iterator<Item = &'static Command> {
    COMMANDS.iter().chain(OWNER_COMMANDS)
}
