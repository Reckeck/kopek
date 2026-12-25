//! Guard tests: the table names every registered command once, and its
//! rows keep the rules of E1, E7 and E8. A failure says what to fix.

use std::collections::BTreeSet;

use kopek_usecases::usecases::agent::Collection::AttachmentKeys;

use super::{Access, Area, COMMANDS, OWNER_COMMANDS, RELEASES_LOCK_ALLOWED, all_rows, find};
use crate::ipc::commands::tests::registered_names;

/// Areas no agent ever reaches, whatever its rights.
const CLOSED_AREAS: &[Area] = &[
    Area::Security,
    Area::DevicesSync,
    Area::VaultLifecycle,
    Area::Development,
];

fn open_rows() -> impl Iterator<Item = &'static super::Command> {
    COMMANDS.iter().filter(|command| command.closed.is_none())
}

/// The commands registered under a `#[cfg(..)]` in an `ipc_commands!` list
/// (debug-only), read from the source so a release list can be checked too.
fn cfg_gated_names() -> BTreeSet<String> {
    let mut files = Vec::new();
    collect_sources(
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/commands"),
        &mut files,
    );
    let mut gated = BTreeSet::new();
    for file in files {
        let source = std::fs::read_to_string(&file).expect("read a command file");
        for declaration in source
            .split("ipc_commands!(")
            .skip(1)
            .filter_map(|rest| rest.split_once(": [").map(|(_, list)| list))
            .filter_map(|list| list.split_once("]);").map(|(items, _)| items))
        {
            for item in declaration.split(',') {
                let item = item.trim();
                if let Some((_, name)) = item.rsplit_once(']') {
                    gated.insert(name.trim().to_string());
                }
            }
        }
    }
    gated
}

/// The commands whose handler calls `enrich_in_background`, read from the source:
/// a line holding the call belongs to the last `fn` declared at the start of a line.
fn enriching_command_names() -> BTreeSet<String> {
    let mut files = Vec::new();
    collect_sources(
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/commands"),
        &mut files,
    );
    let mut names = BTreeSet::new();
    for file in files {
        let source = std::fs::read_to_string(&file).expect("read a command file");
        let mut current = String::new();
        for line in source.lines() {
            let declared = line
                .strip_prefix("pub async fn ")
                .or_else(|| line.strip_prefix("pub fn "))
                .or_else(|| line.strip_prefix("async fn "))
                .or_else(|| line.strip_prefix("fn "));
            if let Some(rest) = declared {
                current = rest.split('(').next().unwrap_or_default().to_string();
            } else if line.contains("enrich_in_background(") && !line.starts_with("use ") {
                names.insert(current.clone());
            }
        }
    }
    names
}

fn collect_sources(dir: &std::path::Path, files: &mut Vec<std::path::PathBuf>) {
    for entry in std::fs::read_dir(dir).expect("read the commands directory") {
        let path = entry.expect("read a directory entry").path();
        if path.is_dir() {
            collect_sources(&path, files);
        } else if path.extension().is_some_and(|extension| extension == "rs") {
            files.push(path);
        }
    }
}

#[test]
fn every_registered_command_has_exactly_one_row() {
    let registered: BTreeSet<&str> = registered_names().into_iter().collect();
    let rows: Vec<&str> = all_rows().map(|command| command.name).collect();
    let in_table: BTreeSet<&str> = rows.iter().copied().collect();
    assert_eq!(rows.len(), in_table.len(), "a command has two rows");
    let missing: Vec<_> = registered.difference(&in_table).collect();
    let unknown: Vec<_> = in_table.difference(&registered).collect();
    assert!(
        missing.is_empty() && unknown.is_empty(),
        "commands without a row in agent_access/table.rs (add one, decided by reading the code): \
         {missing:?}; rows naming no registered command: {unknown:?}"
    );
}

#[test]
fn dev_only_rows_are_the_debug_only_commands() {
    let gated = cfg_gated_names();
    let marked: BTreeSet<String> = COMMANDS
        .iter()
        .filter(|command| command.dev_only)
        .map(|command| command.name.to_string())
        .collect();
    assert_eq!(
        marked, gated,
        "`.dev_only()` must mark exactly the commands registered under #[cfg(..)]"
    );
    let release: Vec<_> = COMMANDS
        .iter()
        .filter(|command| !command.dev_only)
        .collect();
    assert!(
        release.len() > 500,
        "a release build registers {} commands",
        release.len()
    );
}

#[test]
fn rows_are_sorted_by_name() {
    for pair in COMMANDS.windows(2).chain(OWNER_COMMANDS.windows(2)) {
        assert!(
            pair[0].name < pair[1].name,
            "`{}` must come after `{}`",
            pair[0].name,
            pair[1].name
        );
    }
}

#[test]
fn closed_rows_give_a_reason() {
    for command in COMMANDS {
        if let Some(reason) = command.closed {
            assert!(
                !reason.trim().is_empty(),
                "`{}` is closed without a reason",
                command.name
            );
        }
    }
}

#[test]
fn no_secret_command_is_open() {
    let open: Vec<_> = open_rows()
        .filter(|command| command.flags.secret)
        .map(|command| command.name)
        .collect();
    assert!(open.is_empty(), "secret commands must be closed: {open:?}");
}

#[test]
fn no_dialog_or_caller_chosen_address_is_open() {
    let open: Vec<_> = open_rows()
        .filter(|command| command.flags.dialog || command.flags.network_target_chosen_by_caller)
        .map(|command| command.name)
        .collect();
    assert!(
        open.is_empty(),
        "dialogs and caller-chosen addresses must be closed: {open:?}"
    );
}

#[test]
fn caller_chosen_address_is_a_network_command() {
    for command in COMMANDS {
        assert!(
            !command.flags.network_target_chosen_by_caller || command.flags.network,
            "`{}` chooses an address without `network`",
            command.name
        );
    }
}

#[test]
fn closed_areas_have_no_open_command() {
    let open: Vec<_> = open_rows()
        .filter(|command| CLOSED_AREAS.contains(&command.area))
        .map(|command| command.name)
        .collect();
    assert!(open.is_empty(), "commands open in a closed area: {open:?}");
}

#[test]
fn open_deletions_bulk_changes_and_later_actions_are_writes() {
    let wrong: Vec<_> = open_rows()
        .filter(|command| command.asks_owner() && command.access != Access::Write)
        .map(|command| command.name)
        .collect();
    assert!(
        wrong.is_empty(),
        "delete/bulk/runs_later rows must be `write`: {wrong:?}"
    );
}

#[test]
fn releases_lock_is_closed_unless_allowed() {
    let open: Vec<_> = open_rows()
        .filter(|command| command.flags.releases_lock)
        .map(|command| command.name)
        .filter(|name| !RELEASES_LOCK_ALLOWED.contains(name))
        .collect();
    assert!(
        open.is_empty(),
        "writes after a network request must be closed (E8): {open:?}"
    );
    for name in RELEASES_LOCK_ALLOWED {
        let command = find(name).unwrap_or_else(|| panic!("`{name}` is allowed but has no row"));
        assert!(
            command.flags.releases_lock
                && command.closed.is_none()
                && command.access == Access::Write,
            "`{name}` is allowed to release the lock, so it is an open write with the flag"
        );
    }
}

#[test]
fn find_returns_the_row() {
    let row = find("list_transactions").expect("a known command");
    assert_eq!((row.area, row.access), (Area::Operations, Access::Read));
    assert!(find("no_such_command").is_none());
}

#[test]
fn a_release_build_registers_exactly_578_commands() {
    let release = all_rows().filter(|command| !command.dev_only).count();
    assert_eq!(
        release, 578,
        "the release list changed: decide the new rows, then update this number"
    );
}

#[test]
fn dev_only_rows_are_closed() {
    let open: Vec<_> = COMMANDS
        .iter()
        .filter(|command| command.dev_only && command.closed.is_none())
        .map(|command| command.name)
        .collect();
    assert!(
        open.is_empty(),
        "debug-only commands must be closed: {open:?}"
    );
}

/// Rows whose answer is a run's report or would-be operations: the agent
/// needs read rights where the names in it come from.
#[test]
fn run_reports_need_contacts_and_documents() {
    for name in [
        "run_workflow_now",
        "run_workflow_as_of",
        "catch_up_workflow",
    ] {
        let row = find(name).expect(name);
        assert!(
            row.also_reads.contains(&Area::Contacts) && row.also_reads.contains(&Area::Documents),
            "{name}"
        );
    }
    for name in ["simulate_automations", "list_workflow_queue"] {
        let row = find(name).expect(name);
        assert!(
            row.also_reads.contains(&Area::Contacts) && row.also_reads.contains(&Area::Operations),
            "{name}"
        );
    }
}

#[test]
fn the_pinned_commands_stay_closed() {
    const PINNED: &[&str] = &[
        "theme_save",
        "theme_delete",
        "update_app_settings",
        "update_settings",
        "exchange_key_status",
        "read_exchange_key_state",
        "set_exchange_targets",
        "crypto_set_tracking_consent",
        "set_inflation_source",
        "list_workflow_vars",
        "set_workflow_var",
        "delete_workflow_var",
        "dry_run_workflow",
        "save_workflow",
        "save_workflow_draft",
        "import_workflow",
        "workflow_from_template",
        "restore_workflow_version",
        "create_automation",
        "update_automation",
        "run_workflow_tests",
        "list_workflow_runs",
        "list_workflow_waits",
        "re_enrich",
        "answer_workflow_wait",
        "confirm_workflow_queued",
        "book_skipped_run",
        "confirm_distribution",
        "confirm_estimated_amount",
        "check_interest",
        "restore_goal",
        "restore_category",
        "bybit_executions",
        "preview_bybit_import",
        "mark_notifications_read",
        "get_app_settings",
    ];
    let open: Vec<_> = COMMANDS
        .iter()
        .filter(|command| {
            command.closed.is_none()
                && (PINNED.contains(&command.name)
                    || command.name.starts_with("datasource_")
                    || command.name == "datasources_list")
        })
        .map(|command| command.name)
        .collect();
    assert!(open.is_empty(), "these commands must stay closed: {open:?}");
    for name in PINNED {
        assert!(find(name).is_some(), "`{name}` is pinned but has no row");
    }
}

#[test]
fn the_exchange_requests_are_not_allowed_to_release_the_lock() {
    for name in ["bybit_executions", "preview_bybit_import"] {
        let command = find(name).expect("a known command");
        assert!(
            command.flags.releases_lock
                && command.closed.is_some()
                && !RELEASES_LOCK_ALLOWED.contains(&name),
            "`{name}` sends the device's key: closed, not in the allow list"
        );
    }
}

#[test]
fn enriches_rows_are_the_handlers_that_start_the_background_enrichment() {
    let marked: BTreeSet<String> = COMMANDS
        .iter()
        .filter(|command| command.flags.enriches)
        .map(|command| command.name.to_string())
        .collect();
    assert_eq!(
        marked,
        enriching_command_names(),
        "`.enriches()` must mark exactly the commands that call `enrich_in_background`"
    );
}

#[test]
fn also_reads_names_neither_the_own_area_nor_a_closed_area() {
    for command in COMMANDS {
        for area in command.also_reads {
            assert!(
                *area != command.area && !CLOSED_AREAS.contains(area),
                "`{}` lists {area:?} in `also_reads`",
                command.name
            );
        }
    }
}

#[test]
fn the_owner_agent_settings_are_closed_security_rows() {
    for command in OWNER_COMMANDS {
        assert_eq!(command.area, Area::Security, "{}", command.name);
        assert_eq!(command.closed, Some("the owner's own agent settings"));
        assert_eq!(find(command.name).map(|row| row.name), Some(command.name));
    }
    assert!(
        COMMANDS
            .iter()
            .all(|command| !OWNER_COMMANDS.iter().any(|own| own.name == command.name))
    );
}

/// Keys and endpoints live in the document now (synced records); no command
/// that reads, writes or reports them is ever open to an agent.
#[test]
fn every_command_touching_a_key_or_an_endpoint_is_closed() {
    const TOUCHING: [&str; 6] = [
        "set_exchange_key",
        "clear_exchange_key",
        "exchange_key_status",
        "read_exchange_key_state",
        "crypto_network_settings",
        "crypto_set_network_settings",
    ];
    let touching: Vec<_> = TOUCHING
        .iter()
        .map(|name| {
            COMMANDS
                .iter()
                .find(|command| command.name == *name)
                .unwrap_or_else(|| panic!("`{name}` is no longer a command: update the list"))
        })
        .collect();
    for command in touching {
        assert!(
            command.closed.is_some(),
            "`{}` must be closed",
            command.name
        );
    }
}

#[test]
fn no_agent_write_may_change_an_attachment_key() {
    let open: Vec<_> = COMMANDS
        .iter()
        .filter(|command| command.closed.is_none() && command.touches.contains(&AttachmentKeys))
        .map(|command| command.name)
        .collect();
    assert!(
        open.is_empty(),
        "these commands may rewrite attachment keys: {open:?}"
    );
}
