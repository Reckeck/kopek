//! The journal of agents' reads and refused calls (E11, owner 2026-12-13):
//! one line per call, folded within a minute, bounded apart from the
//! changes, saved with the next save and never stamped for sync. Invented
//! data only.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use chrono::{DateTime, Duration, TimeZone, Utc};
use kopek_model::{AGENT_CHANGE_DAYS, CallKind, MAX_AGENT_CALLS};

use super::calls::{CallNote, MAX_AGENT_CALLS_PER_AGENT, note_call};
use super::pairing::{JournalKind, owner_journal};
use crate::service::{SaveHook, Session};

fn vault(dir: &tempfile::TempDir) -> Session {
    Session::create_with(dir.path().join("calls.wallet"), None).expect("vault")
}

fn now() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 12, 13, 10, 0, 0).unwrap()
}

const ALSO: &[&str] = &["Accounts"];

fn read(code: &'static str) -> CallNote<'static> {
    CallNote {
        kind: CallKind::Read,
        agent: "agent-1",
        command: "list_contacts",
        area: "Contacts",
        also_reads: ALSO,
        code,
    }
}

#[test]
fn a_read_is_one_line_with_who_what_and_the_code() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(&mut vault, &read("ok"), now());
    let lines = &vault.doc.agent_calls;
    assert_eq!(lines.len(), 1);
    let line = &lines[0];
    assert_eq!(line.kind, CallKind::Read);
    assert_eq!(line.agent, "agent-1");
    assert_eq!(line.command, "list_contacts");
    assert_eq!(line.area, "Contacts");
    assert_eq!(line.also_reads, vec!["Accounts".to_owned()]);
    assert_eq!(line.code, "ok");
    assert_eq!(line.count, 1);
    assert_eq!(line.at, line.last_at);
}

#[test]
fn reads_within_a_minute_fold_and_a_later_one_starts_a_line() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(&mut vault, &read("ok"), now());
    note_call(&mut vault, &read("ok"), now() + Duration::seconds(30));
    note_call(&mut vault, &read("ok"), now() + Duration::seconds(59));
    assert_eq!(vault.doc.agent_calls.len(), 1);
    let line = &vault.doc.agent_calls[0];
    assert_eq!(line.count, 3);
    assert_eq!(line.at, now().to_rfc3339());
    assert_eq!(line.last_at, (now() + Duration::seconds(59)).to_rfc3339());

    note_call(&mut vault, &read("ok"), now() + Duration::seconds(60));
    assert_eq!(
        vault.doc.agent_calls.len(),
        2,
        "a minute after the line's first call"
    );
    assert_eq!(vault.doc.agent_calls[1].count, 1);
}

#[test]
fn another_code_another_agent_or_another_command_is_its_own_line() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(&mut vault, &read("ok"), now());
    note_call(&mut vault, &read("NOT_FOUND"), now());
    note_call(
        &mut vault,
        &CallNote {
            agent: "agent-2",
            ..read("ok")
        },
        now(),
    );
    note_call(
        &mut vault,
        &CallNote {
            command: "get_contact",
            ..read("ok")
        },
        now(),
    );
    assert_eq!(vault.doc.agent_calls.len(), 4);
}

#[test]
fn a_refused_call_is_journaled_with_its_code() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(
        &mut vault,
        &CallNote {
            kind: CallKind::Refused,
            command: "create_contact",
            also_reads: &[],
            ..read("AGENT_FORBIDDEN")
        },
        now(),
    );
    let line = &vault.doc.agent_calls[0];
    assert_eq!(line.kind, CallKind::Refused);
    assert_eq!(line.code, "AGENT_FORBIDDEN");
    let journal = owner_journal(&vault.doc);
    assert_eq!(journal[0].kind, JournalKind::Refused);
    assert_eq!(journal[0].result, "AGENT_FORBIDDEN");
}

#[test]
fn the_lines_keep_the_newest_and_the_last_thirty_days() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    let old = now() - Duration::days(AGENT_CHANGE_DAYS + 1);
    note_call(&mut vault, &read("OLD"), old);
    let agents = ["agent-1", "agent-2", "agent-3"];
    for index in 0..MAX_AGENT_CALLS + 5 {
        let code: &'static str = Box::leak(format!("C{index}").into_boxed_str());
        let agent = agents[index % agents.len()];
        note_call(
            &mut vault,
            &CallNote {
                agent,
                ..read(code)
            },
            now(),
        );
    }
    let lines = &vault.doc.agent_calls;
    assert_eq!(lines.len(), MAX_AGENT_CALLS);
    assert!(lines.iter().all(|line| line.code != "OLD"));
    assert_eq!(lines[0].code, "C5", "the oldest go first");
    assert!(
        vault.doc.agent_changes.is_empty(),
        "the changes are bounded apart"
    );
}

#[test]
fn a_call_line_makes_no_undo_entry_and_no_mark() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(&mut vault, &read("ok"), now());
    assert!(vault.doc.agent_changes.is_empty());
    let journal = owner_journal(&vault.doc);
    assert_eq!(journal.len(), 1);
    assert_eq!(journal[0].kind, JournalKind::Read);
    assert!(!journal[0].undone);
    assert!(journal[0].change_id.is_none(), "nothing to undo");
}

#[derive(Default)]
struct Wakes(AtomicUsize);

impl SaveHook for Wakes {
    fn dirty(&self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

#[test]
fn a_call_line_waits_for_the_next_save_and_is_never_stamped_for_sync() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    vault.persist_now().unwrap();
    let wakes = Arc::new(Wakes::default());
    vault.set_write_behind(Some(wakes.clone()));
    let file = std::fs::read(&vault.path).unwrap();
    let sync = vault.doc.sync.clone();

    note_call(&mut vault, &read("ok"), now());
    assert_eq!(wakes.0.load(Ordering::SeqCst), 0, "the writer is not woken");
    assert_eq!(
        std::fs::read(&vault.path).unwrap(),
        file,
        "no write per read"
    );
    assert!(
        vault.has_unsaved_changes(),
        "saved with the next save or on close"
    );

    vault.flush_pending().unwrap();
    assert!(vault.doc.sync == sync, "local: no sync stamp");
    let path = vault.path.clone();
    drop(vault);
    let reopened = Session::open(path, "").unwrap();
    assert_eq!(reopened.doc.agent_calls.len(), 1);
}

#[test]
fn a_sandbox_keeps_no_call_line_on_disk() {
    let dir = tempfile::tempdir().unwrap();
    let vault = vault(&dir);
    let file = std::fs::read(&vault.path).unwrap();
    let mut copy = vault.sandbox();
    note_call(&mut copy, &read("ok"), now());
    assert!(!copy.has_unsaved_changes());
    drop(copy);
    assert_eq!(std::fs::read(&vault.path).unwrap(), file);
}

#[test]
fn the_owner_journal_mixes_changes_and_calls_newest_first() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(&mut vault, &read("ok"), now());
    vault.doc.agent_changes.push(kopek_model::AgentChange {
        id: "achange-1".into(),
        author: kopek_model::ChangeAuthor::Agent("agent-1".into()),
        command: "update_contact".into(),
        area: "Contacts".into(),
        at: (now() + Duration::seconds(10)).to_rfc3339(),
        result: kopek_model::ChangeResult::Applied,
        counts: kopek_model::ChangeCounts::default(),
        records: Vec::new(),
        undoes: None,
        undone_by: None,
    });
    note_call(&mut vault, &read("ok"), now() + Duration::seconds(20));
    let journal = owner_journal(&vault.doc);
    assert_eq!(journal.len(), 2);
    assert_eq!(
        journal[0].kind,
        JournalKind::Read,
        "folded; last call at +20 s"
    );
    assert_eq!(journal[0].count, 2);
    assert_eq!(journal[0].also_reads, vec!["Accounts".to_owned()]);
    assert_eq!(journal[1].kind, JournalKind::Change);
    assert_eq!(journal[1].result, "applied");
    assert_eq!(journal[1].count, 1);
    assert_eq!(journal[1].last_at, journal[1].at);
}

fn leaked(text: String) -> &'static str {
    Box::leak(text.into_boxed_str())
}

#[test]
fn one_agent_spraying_refusals_never_pushes_out_others_or_its_own_reads() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    for index in 0..10 {
        let command = leaked(format!("read_{index}"));
        note_call(
            &mut vault,
            &CallNote {
                command,
                ..read("ok")
            },
            now(),
        );
        note_call(
            &mut vault,
            &CallNote {
                agent: "agent-2",
                command,
                ..read("ok")
            },
            now(),
        );
    }
    for index in 0..600 {
        note_call(
            &mut vault,
            &CallNote {
                kind: CallKind::Refused,
                command: leaked(format!("closed_{index}")),
                ..read("AGENT_CLOSED")
            },
            now() + Duration::seconds(1),
        );
    }
    let lines = &vault.doc.agent_calls;
    let of = |agent: &str, kind: CallKind| {
        lines
            .iter()
            .filter(|line| line.agent == agent && line.kind == kind)
            .count()
    };
    assert_eq!(
        of("agent-2", CallKind::Read),
        10,
        "another agent's lines stay"
    );
    assert_eq!(of("agent-1", CallKind::Read), 10, "its own reads stay");
    assert_eq!(
        of("agent-1", CallKind::Read) + of("agent-1", CallKind::Refused),
        MAX_AGENT_CALLS_PER_AGENT,
        "one agent holds at most its share"
    );
    const { assert!(MAX_AGENT_CALLS_PER_AGENT < MAX_AGENT_CALLS) };
    assert!(
        lines.iter().any(|line| line.command == "closed_599"),
        "the newest refusal is kept"
    );
}

#[test]
fn over_the_total_refused_lines_go_before_reads() {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = vault(&dir);
    note_call(
        &mut vault,
        &CallNote {
            command: "first_read",
            ..read("ok")
        },
        now(),
    );
    let agents: Vec<&'static str> = (0..4)
        .map(|index| leaked(format!("spray-{index}")))
        .collect();
    for index in 0..MAX_AGENT_CALLS {
        note_call(
            &mut vault,
            &CallNote {
                kind: CallKind::Refused,
                agent: agents[index % agents.len()],
                command: leaked(format!("closed_{index}")),
                ..read("AGENT_CLOSED")
            },
            now() + Duration::seconds(1),
        );
    }
    let lines = &vault.doc.agent_calls;
    assert_eq!(lines.len(), MAX_AGENT_CALLS);
    assert!(lines.iter().any(|line| line.command == "first_read"));
}
