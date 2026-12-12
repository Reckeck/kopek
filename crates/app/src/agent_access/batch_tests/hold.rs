//! The guard that every open write row's handler runs inside the agent hold.

use super::super::{Access, COMMANDS};

/// Words in a handler's body that reach the vault outside the agent hold: a
/// spawned task or thread, the state found again by type, the main thread,
/// a runtime blocked on, the writer flushed and waited for.
const OUTSIDE_THE_HOLD: &[&str] = &[
    "spawn",
    ".state::<",
    "try_state",
    "run_on_main_thread",
    "block_on",
    "flush_now",
];

/// Each command handler under `src/commands`: its name, whether `#[ipc(` is
/// on it, and its text (signature and body up to the closing `}` at the
/// start of a line).
fn handlers() -> std::collections::BTreeMap<String, (bool, String)> {
    fn collect(dir: &std::path::Path, files: &mut Vec<std::path::PathBuf>) {
        for entry in std::fs::read_dir(dir).expect("read a directory") {
            let path = entry.expect("an entry").path();
            if path.is_dir() {
                collect(&path, files);
            } else if path.extension().is_some_and(|extension| extension == "rs") {
                files.push(path);
            }
        }
    }
    let mut files = Vec::new();
    collect(
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/commands"),
        &mut files,
    );
    let mut handlers = std::collections::BTreeMap::new();
    for file in files {
        let source = std::fs::read_to_string(&file).expect("read a command file");
        let mut current: Option<(String, bool, String)> = None;
        let mut previous = "";
        for line in source.lines() {
            let declared = line
                .strip_prefix("pub async fn ")
                .or_else(|| line.strip_prefix("pub fn "));
            if let Some(rest) = declared {
                let name = rest.split('(').next().unwrap_or_default().to_string();
                current = Some((name, previous.starts_with("#[ipc("), String::new()));
            }
            if let Some((_, _, text)) = current.as_mut() {
                text.push_str(line);
                text.push('\n');
            }
            if line.starts_with('}')
                && let Some((name, ipc, text)) = current.take()
            {
                handlers.insert(name, (ipc, text));
            }
            previous = line;
        }
    }
    handlers
}

/// Whether `name`'s handler runs its vault work inside the agent hold, or why not.
fn outside_the_hold(
    handlers: &std::collections::BTreeMap<String, (bool, String)>,
    name: &str,
) -> Option<String> {
    let Some((ipc, text)) = handlers.get(name) else {
        return Some("no handler found under src/commands".into());
    };
    if !ipc && !text.contains("State<'_, AppState>") {
        return Some("takes no `State<'_, AppState>` (the claim is made there)".into());
    }
    OUTSIDE_THE_HOLD
        .iter()
        .find(|word| text.contains(*word))
        .map(|word| format!("its body has `{word}`"))
}

/// The agent hold covers a command only when the command's own task claims
/// it (`crate::commands::State`, or `#[ipc]` whose `ipc::run` carries the
/// claim into its blocking step). An open write row whose handler reaches the
/// vault another way would wait for the hold, or write outside the batch:
/// such rows are closed with "writes outside the agent batch path".
#[test]
fn every_open_write_row_runs_inside_the_agent_hold() {
    let handlers = handlers();
    let mut outside = Vec::new();
    for row in COMMANDS {
        if row.access == Access::Write
            && row.closed.is_none()
            && let Some(why) = outside_the_hold(&handlers, row.name)
        {
            outside.push(format!("{}: {why}", row.name));
        }
    }
    assert!(
        outside.is_empty(),
        "open write rows outside the agent hold (close them with \
         \"writes outside the agent batch path\" or route them through State): {outside:#?}"
    );
}

#[test]
fn the_hold_guard_reads_handlers_right() {
    let handlers = handlers();
    assert_eq!(outside_the_hold(&handlers, "create_contact"), None);
    assert_eq!(outside_the_hold(&handlers, "save_workflow"), None, "#[ipc]");
    assert!(outside_the_hold(&handlers, "no_such_command").is_some());
    let spawning = handlers
        .keys()
        .find(|name| outside_the_hold(&handlers, name).is_some_and(|why| why.contains("spawn")))
        .cloned();
    assert!(
        spawning.is_some(),
        "at least one handler spawns: the scan sees bodies"
    );
}
