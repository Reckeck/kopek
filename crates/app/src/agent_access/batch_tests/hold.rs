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

/// Words that put the vault on disk at once, past the write-behind writer,
/// or write a file directly: the file then carries the change (with its sync
/// stamps and tombstones), and a put-back (a rollback, a change over the
/// size limit, an allowed change that came out different) could only add
/// another save on top.
const SAVES_AT_ONCE: &[&str] = &[
    "transact_now",
    "persist_now",
    "flush_pending",
    "write_now",
    "WriteNow",
    "prepare_flush",
    "VaultFile::",
    "fs::write",
    "File::create",
];

/// Calls not followed: the commit plumbing every write goes through (in the
/// app a write-behind hook is installed, so it only marks the vault dirty;
/// its `WriteNow` branch is for a vault with no hook: tests and tools), and
/// `drop` (the vault's `Drop` saves what is left when it closes, never
/// inside a command; every `drop(guard)` would reach it).
const NOT_FOLLOWED: &[&str] = &["transact", "persist", "apply_commit", "run", "drop"];

/// How many calls deep the scan follows a handler into the functions it
/// calls. Deeper, a name shared by many functions (`new`, `default`) leads
/// to unrelated file writes (price caches), so the scan stops here.
const CALL_DEPTH: usize = 3;

/// Every function of the non-test sources of `crates/usecases` and
/// `crates/app`: its name and its text (a name defined more than once keeps
/// every body: the scan cannot tell which one a call reaches).
fn functions() -> std::collections::BTreeMap<String, Vec<String>> {
    fn collect(dir: &std::path::Path, files: &mut Vec<std::path::PathBuf>) {
        for entry in std::fs::read_dir(dir).expect("read a directory") {
            let path = entry.expect("an entry").path();
            let name = path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or_default()
                .to_owned();
            if name.contains("test") || name == "testkit" || name == "bin" {
                continue;
            }
            if path.is_dir() {
                collect(&path, files);
            } else if path.extension().is_some_and(|extension| extension == "rs") {
                files.push(path);
            }
        }
    }
    let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut files = Vec::new();
    collect(&manifest.join("src"), &mut files);
    collect(&manifest.join("../usecases/src"), &mut files);
    let mut functions: std::collections::BTreeMap<String, Vec<String>> =
        std::collections::BTreeMap::new();
    for file in files {
        let source = std::fs::read_to_string(&file).expect("read a source file");
        let lines: Vec<&str> = source.lines().collect();
        let mut index = 0;
        while index < lines.len() {
            let line = lines[index];
            if line.trim() == "#[cfg(test)]"
                && lines
                    .get(index + 1)
                    .is_some_and(|next| next.trim_start().starts_with("mod "))
            {
                break;
            }
            let Some((indent, name)) = declared_fn(line) else {
                index += 1;
                continue;
            };
            let mut text = String::new();
            let closing = format!("{indent}}}");
            let mut end = index;
            while end < lines.len() {
                text.push_str(lines[end]);
                text.push('\n');
                let current = lines[end];
                let one_line = end == index
                    && current.trim_end().ends_with('}')
                    && current.matches('{').count() == current.matches('}').count();
                if one_line || current.trim_end().ends_with(';') && end == index {
                    break;
                }
                if end > index && current.trim_end() == closing {
                    break;
                }
                end += 1;
            }
            functions.entry(name).or_default().push(text);
            index = end + 1;
        }
    }
    functions
}

/// `(indent, name)` when `line` declares a function.
fn declared_fn(line: &str) -> Option<(String, String)> {
    let trimmed = line.trim_start();
    let indent = line[..line.len() - trimmed.len()].to_owned();
    let mut rest = trimmed;
    for prefix in [
        "pub(crate) ",
        "pub(super) ",
        "pub ",
        "const ",
        "async ",
        "unsafe ",
    ] {
        rest = rest.strip_prefix(prefix).unwrap_or(rest);
    }
    let rest = rest.strip_prefix("fn ")?;
    let name: String = rest
        .chars()
        .take_while(|symbol| symbol.is_ascii_alphanumeric() || *symbol == '_')
        .collect();
    (!name.is_empty()).then_some((indent, name))
}

/// The names `text` calls: an identifier followed by `(` (or by a turbofish
/// and `(`), other than the function's own name in its signature. A call to
/// the same name in the body counts: a handler usually calls the usecase it
/// is named after.
fn calls(text: &str) -> std::collections::BTreeSet<String> {
    let mut own = text
        .lines()
        .next()
        .and_then(declared_fn)
        .map(|(_, name)| name);
    let symbols: Vec<char> = text.chars().collect();
    let mut found = std::collections::BTreeSet::new();
    let mut index = 0;
    while index < symbols.len() {
        let starts = (symbols[index].is_ascii_lowercase() || symbols[index] == '_')
            && (index == 0
                || !(symbols[index - 1].is_ascii_alphanumeric() || symbols[index - 1] == '_'));
        if !starts {
            index += 1;
            continue;
        }
        let begin = index;
        while index < symbols.len()
            && (symbols[index].is_ascii_alphanumeric() || symbols[index] == '_')
        {
            index += 1;
        }
        let name: String = symbols[begin..index].iter().collect();
        let mut next = index;
        if symbols.get(next) == Some(&':') && symbols.get(next + 2) == Some(&'<') {
            let mut depth = 0;
            next += 2;
            while next < symbols.len() {
                match symbols[next] {
                    '<' => depth += 1,
                    '>' => {
                        depth -= 1;
                        if depth == 0 {
                            next += 1;
                            break;
                        }
                    }
                    _ => {}
                }
                next += 1;
            }
        }
        if symbols.get(next) == Some(&'(') {
            if own.as_deref() == Some(name.as_str()) {
                own = None;
            } else {
                found.insert(name);
            }
        }
    }
    found
}

/// The first call path from `text` (a handler's body) down to a word of
/// [`SAVES_AT_ONCE`], at most [`CALL_DEPTH`] calls deep.
fn saves_at_once(
    functions: &std::collections::BTreeMap<String, Vec<String>>,
    text: &str,
) -> Option<String> {
    reaches(functions, text, SAVES_AT_ONCE)
}

/// The first call path from `text` down to one of `words`, at most
/// [`CALL_DEPTH`] calls deep, past [`NOT_FOLLOWED`].
fn reaches(
    functions: &std::collections::BTreeMap<String, Vec<String>>,
    text: &str,
    words: &[&str],
) -> Option<String> {
    fn walk(
        functions: &std::collections::BTreeMap<String, Vec<String>>,
        words: &[&str],
        text: &str,
        path: &str,
        depth: usize,
        seen: &mut std::collections::BTreeSet<String>,
    ) -> Option<String> {
        if let Some(word) = words.iter().find(|word| text.contains(*word)) {
            return Some(format!("{path} has `{word}`"));
        }
        if depth == CALL_DEPTH {
            return None;
        }
        for name in calls(text) {
            if NOT_FOLLOWED.contains(&name.as_str()) || !seen.insert(name.clone()) {
                continue;
            }
            for body in functions.get(&name).into_iter().flatten() {
                let deeper = format!("{path} -> {name}");
                if let Some(found) = walk(functions, words, body, &deeper, depth + 1, seen) {
                    return Some(found);
                }
            }
        }
        None
    }
    walk(
        functions,
        words,
        text,
        "the handler",
        0,
        &mut std::collections::BTreeSet::new(),
    )
}

/// A put-back is clean only while the command's save waits for the writer
/// (which waits for the agent hold). An open write row whose handler, or a
/// function it calls up to [`CALL_DEPTH`] deep, saves at once would leave
/// sync stamps or tombstones before the put-back: such rows are closed with
/// "saves at once; a put-back would leave a trace for sync".
#[test]
fn no_open_write_row_saves_at_once() {
    let handlers = handlers();
    let functions = functions();
    let mut at_once = Vec::new();
    for row in COMMANDS {
        if row.access == Access::Write
            && row.closed.is_none()
            && let Some((_, text)) = handlers.get(row.name)
            && let Some(path) = saves_at_once(&functions, text)
        {
            at_once.push(format!("{}: {path}", row.name));
        }
    }
    assert!(
        at_once.is_empty(),
        "open write rows that save at once (close them with \
         \"saves at once; a put-back would leave a trace for sync\"): {at_once:#?}"
    );
}

/// Words that stamp sync or tell a live sync session. The commit plumbing
/// (`run`, which hands a deleted capped-log record to
/// `sync_forget_log_record`) is not followed: the batch covers that path
/// (`agent::begin_call` takes the tracker and the keys to announce out,
/// the put-back restores them with `doc.sync`; tested by
/// `a_put_back_leaves_no_sync_stamp_or_tombstone`). Any other way in is
/// untested against a put-back, and a key told to a live peer cannot be
/// taken back at all.
const STAMPS_SYNC: &[&str] = &[
    "sync_forget_log_record",
    "track_changes",
    "announce_to_tap",
    "announce_changes",
];

/// The sibling of `no_open_write_row_saves_at_once` for sync: no open write
/// row reaches [`STAMPS_SYNC`] except through `transact`/`run`, which the
/// batch protects.
#[test]
fn no_open_write_row_stamps_sync_past_the_batch() {
    let handlers = handlers();
    let functions = functions();
    let mut stamping = Vec::new();
    for row in COMMANDS {
        if row.access == Access::Write
            && row.closed.is_none()
            && let Some((_, text)) = handlers.get(row.name)
            && let Some(path) = reaches(&functions, text, STAMPS_SYNC)
        {
            stamping.push(format!("{}: {path}", row.name));
        }
    }
    assert!(
        stamping.is_empty(),
        "open write rows that stamp sync past the batch's protection: {stamping:#?}"
    );
    let direct = reaches(
        &functions,
        "fn x() {\n    peer_sync::track_changes(vault)?;\n}\n",
        STAMPS_SYNC,
    );
    assert!(direct.is_some(), "the guard sees a direct stamp");
}

#[test]
fn the_save_guard_follows_calls() {
    let functions = functions();
    assert!(functions.contains_key("create_backup"), "usecases are read");
    let direct = saves_at_once(&functions, "fn x() {\n    vault.persist_now()?;\n}\n");
    assert!(direct.is_some_and(|path| path.contains("persist_now")));
    let through = saves_at_once(&functions, "fn x() {\n    vault.create_backup()?;\n}\n")
        .expect("create_backup flushes");
    assert!(through.contains("create_backup"), "{through}");
    assert_eq!(
        saves_at_once(&functions, "fn x() {\n    vault.persist()?;\n}\n"),
        None,
        "the write-behind save is not an immediate one"
    );
    let (_, attach) = &handlers()["attach_store_to_bank"];
    let closed = saves_at_once(&functions, attach).expect("closed for its flush");
    assert!(closed.contains("flush_pending"), "{closed}");
    let (_, apply) = &handlers()["apply_store_change"];
    let same_name = saves_at_once(&functions, apply).expect("its usecase flushes");
    assert!(
        same_name.contains("-> apply_store_change"),
        "the usecase of the handler's own name is followed: {same_name}"
    );
}
