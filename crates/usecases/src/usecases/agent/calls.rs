//! Agents' calls that changed nothing, for the journal (spec `vault-cli`
//! E11, owner 2026-12-13): a read, or a read or write refused before it ran.
//! One line per call: who, which command, its areas and the result code;
//! never an argument, a value or a count of what was returned. Calls of one
//! agent to one command with one result within [`AGENT_CALL_FOLD_SECS`] of
//! a line's first call fold into it. Kept in `VaultDoc::agent_calls`, this
//! device's own, bounded apart from the changes so a polling agent never
//! pushes an undoable change out.

use chrono::{DateTime, Duration, Utc};
use kopek_model::{
    AGENT_CALL_FOLD_SECS, AGENT_CHANGE_DAYS, AgentCallLine, CallKind, MAX_AGENT_CALLS,
};

use crate::model::vault::VaultDoc;
use crate::service::Session;

/// One call to journal. `command`, `area` and `also_reads` come from the
/// agent table, never from the agent's own text.
#[derive(Debug, Clone, Copy)]
pub struct CallNote<'call> {
    pub kind: CallKind,
    pub agent: &'call str,
    pub command: &'call str,
    /// The row's area (its debug name, as the changes name it).
    pub area: &'call str,
    pub also_reads: &'call [&'call str],
    /// `ok` or the error code.
    pub code: &'call str,
}

/// Add the call to the journal. The line waits for the next save of the
/// vault (or its close): the vault is marked dirty without waking the
/// writer, so reading costs no disk write of its own, and the field is
/// local, so no sync stamp. A sandbox keeps nothing.
pub fn note_call(vault: &mut Session, call: &CallNote<'_>, now: DateTime<Utc>) {
    if vault.sandbox {
        return;
    }
    add(&mut vault.doc, call, now);
    vault.persist_later();
}

fn parsed(at: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(at)
        .ok()
        .map(|at| at.with_timezone(&Utc))
}

fn add(doc: &mut VaultDoc, call: &CallNote<'_>, now: DateTime<Utc>) {
    let last = doc
        .agent_calls
        .iter_mut()
        .rev()
        .find(|line| line.agent == call.agent && line.command == call.command);
    if let Some(line) = last
        && line.kind == call.kind
        && line.code == call.code
        && parsed(&line.at).is_some_and(|at| now - at < Duration::seconds(AGENT_CALL_FOLD_SECS))
    {
        line.count = line.count.saturating_add(1);
        line.last_at = now.to_rfc3339();
    } else {
        doc.agent_calls.push(AgentCallLine {
            kind: call.kind,
            agent: call.agent.into(),
            command: call.command.into(),
            area: call.area.into(),
            also_reads: call.also_reads.iter().map(|&area| area.into()).collect(),
            code: call.code.into(),
            at: now.to_rfc3339(),
            last_at: now.to_rfc3339(),
            count: 1,
        });
    }
    prune_calls(doc, now);
}

/// Lines one agent may hold of the [`MAX_AGENT_CALLS`], so an agent that
/// sprays refused calls never pushes out another agent's lines.
pub const MAX_AGENT_CALLS_PER_AGENT: usize = 200;

/// Keep the lines whose last call is within the last [`AGENT_CHANGE_DAYS`]
/// days, at most [`MAX_AGENT_CALLS_PER_AGENT`] per agent and
/// [`MAX_AGENT_CALLS`] in all. Over a bound the oldest refused line goes
/// first, then the oldest read, so refusals never push out reads. A line
/// with an unreadable time is kept by age.
pub fn prune_calls(doc: &mut VaultDoc, now: DateTime<Utc>) {
    let oldest = now - Duration::days(AGENT_CHANGE_DAYS);
    doc.agent_calls
        .retain(|line| parsed(&line.last_at).is_none_or(|at| at >= oldest));
    let mut agents: Vec<String> = doc
        .agent_calls
        .iter()
        .map(|line| line.agent.clone())
        .collect();
    agents.sort();
    agents.dedup();
    for agent in agents {
        trim(&mut doc.agent_calls, MAX_AGENT_CALLS_PER_AGENT, |line| {
            line.agent == agent
        });
    }
    trim(&mut doc.agent_calls, MAX_AGENT_CALLS, |_| true);
}

fn trim(lines: &mut Vec<AgentCallLine>, cap: usize, counted: impl Fn(&AgentCallLine) -> bool) {
    let mut over = lines
        .iter()
        .filter(|line| counted(line))
        .count()
        .saturating_sub(cap);
    while over > 0 {
        let refused = lines
            .iter()
            .position(|line| counted(line) && line.kind == CallKind::Refused);
        let Some(index) = refused.or_else(|| lines.iter().position(&counted)) else {
            return;
        };
        lines.remove(index);
        over -= 1;
    }
}
