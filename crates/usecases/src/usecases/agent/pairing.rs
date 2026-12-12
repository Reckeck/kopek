//! Pairing an agent and the owner's agent settings (spec `vault-cli`, E4,
//! E5, E11). The pairing window lives in memory only (the app keeps one);
//! a confirmed agent goes to `VaultDoc::agents`, this device's own data,
//! with no rights. Everything here is pure or over `Session`: no Tauri, no
//! clock of its own (callers pass `Instant` and the time of day).

use std::time::{Duration, Instant};

use chrono::{DateTime, SecondsFormat, Utc};
use kopek_model::{AgentRights, CallKind, ChangeCounts, ChangeResult, PairedAgent};
use kopek_sync::transfer::new_code;

use crate::error::{Error, Result};
use crate::model::vault::VaultDoc;
use crate::service::Session;

use super::history::journal;

/// How long «Подключить агента» accepts a pair request.
pub const PAIRING_WINDOW: Duration = Duration::from_secs(120);
/// Bytes of an Ed25519 public key.
pub const PUBLIC_KEY_BYTES: usize = 32;
/// Longest agent name, in characters.
pub const MAX_AGENT_NAME: usize = 64;

/// Why a pair request or a confirmation was refused. Carries nothing of the input.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PairingRefusal {
    /// `AGENT_PAIRING_CLOSED`: the owner has not opened «Подключить агента», or it expired.
    Closed,
    /// `AGENT_PAIRING_BUSY`: another request already waits for the owner.
    Busy,
    /// `INVALID_INPUT`: the name or the key is not acceptable.
    Invalid,
    /// `AGENT_PAIRING_NONE`: nothing waits for a confirmation.
    NothingPending,
    /// `AGENT_PAIRING_CHANGED`: the owner answered a request that is no
    /// longer the one waiting (the code names the request the owner saw).
    Changed,
}

impl PairingRefusal {
    pub fn code(self) -> &'static str {
        match self {
            Self::Closed => "AGENT_PAIRING_CLOSED",
            Self::Busy => "AGENT_PAIRING_BUSY",
            Self::Invalid => "INVALID_INPUT",
            Self::NothingPending => "AGENT_PAIRING_NONE",
            Self::Changed => "AGENT_PAIRING_CHANGED",
        }
    }

    pub fn message(self) -> String {
        match self {
            Self::Closed => "pairing is not open in the app".into(),
            Self::Busy => "another agent is waiting for the owner".into(),
            Self::Invalid => "the name or the public key is not acceptable".into(),
            Self::NothingPending => "no agent is waiting to be paired".into(),
            Self::Changed => "the waiting request changed; look again".into(),
        }
    }
}

/// The process that sent a pair request, as the kernel names it: shown to
/// the owner under the agent's name so a squatter is told apart.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Requester {
    /// From `SO_PEERCRED`; `None` where the kernel does not say.
    pub pid: Option<u32>,
    /// The basename of `/proc/<pid>/exe`, or `unknown` (a sandbox, another OS).
    pub exe: String,
}

/// A pair request waiting for the owner.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PairingRequest {
    pub name: String,
    /// Lowercase hex of the 32-byte key.
    pub public_key: String,
    /// The six digits the agent prints and the app shows.
    pub code: String,
    pub process: Requester,
}

/// «Подключить агента» while it is open: at most one request at a time.
#[derive(Debug)]
pub struct PairingWindow {
    opened_at: Instant,
    pending: Option<PairingRequest>,
}

impl PairingWindow {
    /// The owner opened the window now.
    pub fn open(now: Instant) -> Self {
        Self {
            opened_at: now,
            pending: None,
        }
    }

    pub fn is_open(&self, now: Instant) -> bool {
        now.saturating_duration_since(self.opened_at) < PAIRING_WINDOW
    }

    /// Time left until the window closes.
    pub fn remaining(&self, now: Instant) -> Duration {
        PAIRING_WINDOW.saturating_sub(now.saturating_duration_since(self.opened_at))
    }

    /// An agent's `pair` hello: keep it and answer the code to print.
    pub fn offer(
        &mut self,
        name: &str,
        public_key: &str,
        process: Requester,
        now: Instant,
    ) -> std::result::Result<String, PairingRefusal> {
        if !self.is_open(now) {
            return Err(PairingRefusal::Closed);
        }
        if self.pending.is_some() {
            return Err(PairingRefusal::Busy);
        }
        let name = valid_name(name).ok_or(PairingRefusal::Invalid)?;
        let public_key = valid_public_key(public_key).ok_or(PairingRefusal::Invalid)?;
        let code = new_code();
        self.pending = Some(PairingRequest {
            name,
            public_key,
            code: code.clone(),
            process,
        });
        Ok(code)
    }

    /// What the app shows beside the name, while the window is open.
    pub fn pending(&self, now: Instant) -> Option<&PairingRequest> {
        self.pending.as_ref().filter(|_| self.is_open(now))
    }

    /// The owner confirms the request the window shows; `code` names it, so
    /// a confirmation never lands on a request that replaced it.
    pub fn confirm(
        &mut self,
        code: &str,
        now: Instant,
    ) -> std::result::Result<PairingRequest, PairingRefusal> {
        self.take(code, now)
    }

    /// «Отклонить запрос»: the owner drops the request the window shows and
    /// the window stays open for the next one, so a squatter never blocks it.
    pub fn reject(&mut self, code: &str, now: Instant) -> std::result::Result<(), PairingRefusal> {
        self.take(code, now).map(drop)
    }

    fn take(
        &mut self,
        code: &str,
        now: Instant,
    ) -> std::result::Result<PairingRequest, PairingRefusal> {
        if !self.is_open(now) {
            self.pending = None;
            return Err(PairingRefusal::Closed);
        }
        match self.pending.take() {
            None => Err(PairingRefusal::NothingPending),
            Some(pending) if pending.code == code.trim() => Ok(pending),
            Some(pending) => {
                self.pending = Some(pending);
                Err(PairingRefusal::Changed)
            }
        }
    }
}

/// Unicode format characters (category Cf): bidi overrides and isolates,
/// zero-width marks, the soft hyphen, tags. They make a name read as another.
fn is_format(character: char) -> bool {
    matches!(
        u32::from(character),
        0x00AD
            | 0x0600..=0x0605
            | 0x061C
            | 0x06DD
            | 0x070F
            | 0x0890..=0x0891
            | 0x08E2
            | 0x180E
            | 0x200B..=0x200F
            | 0x202A..=0x202E
            | 0x2060..=0x2064
            | 0x2066..=0x206F
            | 0xFEFF
            | 0xFFF9..=0xFFFB
            | 0x110BD
            | 0x110CD
            | 0x13430..=0x1343F
            | 0x1BCA0..=0x1BCA3
            | 0x1D173..=0x1D17A
            | 0xE0001
            | 0xE0020..=0xE007F
    )
}

fn valid_name(name: &str) -> Option<String> {
    let name = name.trim();
    let length = name.chars().count();
    ((1..=MAX_AGENT_NAME).contains(&length)
        && !name
            .chars()
            .any(|character| character.is_control() || is_format(character)))
    .then(|| name.to_string())
}

/// The key as stored: 64 lowercase hex digits, or `None`.
pub fn valid_public_key(public_key: &str) -> Option<String> {
    let key = public_key.trim().to_ascii_lowercase();
    (key.len() == PUBLIC_KEY_BYTES * 2 && key.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .then_some(key)
}

fn stamp(now: DateTime<Utc>) -> String {
    now.to_rfc3339_opts(SecondsFormat::Secs, true)
}

/// The agents of this device, revoked ones included (the journal names them).
pub fn agents_on<'doc>(doc: &'doc VaultDoc, device_id: &str) -> Vec<&'doc PairedAgent> {
    doc.agents
        .iter()
        .filter(|agent| agent.device_id == device_id)
        .collect()
}

/// The agent `id` if it may connect on this device: paired here, not revoked.
pub fn active_agent<'doc>(
    doc: &'doc VaultDoc,
    device_id: &str,
    id: &str,
) -> Option<&'doc PairedAgent> {
    doc.agents
        .iter()
        .find(|agent| agent.id == id && agent.active_on(device_id))
}

/// Whether any agent may connect on this device.
pub fn any_agent_paired(doc: &VaultDoc, device_id: &str) -> bool {
    doc.agents.iter().any(|agent| agent.active_on(device_id))
}

/// Whether the owner turned agent access on.
pub fn access_enabled(doc: &VaultDoc) -> bool {
    doc.agent_access.enabled
}

/// Turn agent access on or off.
pub fn set_access_enabled(vault: &mut Session, enabled: bool) -> Result<()> {
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        let changed = doc.agent_access.enabled != enabled;
        doc.agent_access.enabled = enabled;
        tx.touch_if(changed);
        Ok(())
    })
}

/// Store a confirmed request as an agent of this device, with no rights.
pub fn add_agent(
    vault: &mut Session,
    device_id: &str,
    request: &PairingRequest,
    now: DateTime<Utc>,
) -> Result<PairedAgent> {
    let public_key = valid_public_key(&request.public_key)
        .ok_or_else(|| Error::InvalidInput("agent public key".into()))?;
    if vault
        .doc
        .agents
        .iter()
        .any(|agent| agent.active_on(device_id) && agent.public_key == public_key)
    {
        return Err(Error::AlreadyExists(
            "an agent with this key is paired".into(),
        ));
    }
    let agent = PairedAgent {
        id: format!("agent-{}", uuid::Uuid::new_v4().simple()),
        name: valid_name(&request.name).ok_or_else(|| Error::InvalidInput("agent name".into()))?,
        public_key,
        device_id: device_id.to_string(),
        created_at: stamp(now),
        last_seen: None,
        rights: AgentRights::default(),
        ask_every_change: false,
        revoked_at: None,
    };
    vault.transact(|tx| {
        tx.doc_mut().agents.push(agent.clone());
        tx.touch();
        Ok(())
    })?;
    Ok(agent)
}

/// Change one active agent of this device.
fn update_agent(
    vault: &mut Session,
    device_id: &str,
    id: &str,
    change: impl FnOnce(&mut PairedAgent),
) -> Result<PairedAgent> {
    vault.transact(|tx| {
        let agent = tx
            .doc_mut()
            .agents
            .iter_mut()
            .find(|agent| agent.id == id && agent.active_on(device_id))
            .ok_or_else(|| Error::NotFound(format!("agent {id}")))?;
        change(agent);
        let updated = agent.clone();
        tx.touch();
        Ok(updated)
    })
}

/// Set the agent's rights per area.
pub fn set_rights(
    vault: &mut Session,
    device_id: &str,
    id: &str,
    rights: AgentRights,
) -> Result<PairedAgent> {
    update_agent(vault, device_id, id, |agent| agent.rights = rights)
}

/// «Спрашивать каждое изменение».
pub fn set_ask_every_change(
    vault: &mut Session,
    device_id: &str,
    id: &str,
    ask: bool,
) -> Result<PairedAgent> {
    update_agent(vault, device_id, id, |agent| agent.ask_every_change = ask)
}

/// Give the agent another name.
pub fn rename_agent(
    vault: &mut Session,
    device_id: &str,
    id: &str,
    name: &str,
) -> Result<PairedAgent> {
    let name = valid_name(name).ok_or_else(|| Error::InvalidInput("agent name".into()))?;
    update_agent(vault, device_id, id, |agent| agent.name = name)
}

/// Revoke the agent: it never connects again; its rights are dropped and it
/// stays for the journal.
pub fn revoke_agent(
    vault: &mut Session,
    device_id: &str,
    id: &str,
    now: DateTime<Utc>,
) -> Result<PairedAgent> {
    update_agent(vault, device_id, id, |agent| {
        agent.revoked_at = Some(stamp(now));
        agent.rights = AgentRights::default();
    })
}

/// Note an accepted connection. Not written at once: it rides the next save.
pub fn note_seen(vault: &mut Session, device_id: &str, id: &str, now: DateTime<Utc>) {
    if let Some(agent) = vault
        .doc
        .agents
        .iter_mut()
        .find(|agent| agent.id == id && agent.active_on(device_id))
    {
        agent.last_seen = Some(stamp(now));
    }
}

/// What a line of the owner's journal records.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JournalKind {
    /// A change (an agent's write, or the owner's undo of one).
    Change,
    /// A read that ran.
    Read,
    /// A read or a write refused before it ran.
    Refused,
}

/// One line of the owner's journal (E11): no names of records, no values,
/// no arguments.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OwnerJournalEntry {
    pub kind: JournalKind,
    /// The change to undo; `None` for a read or a refusal.
    pub change_id: Option<String>,
    pub at: String,
    /// The last call folded into the line; `at` for a change.
    pub last_at: String,
    /// The agent's name; `None` for the owner's own undo.
    pub agent_name: Option<String>,
    pub agent_id: Option<String>,
    pub command: String,
    pub area: String,
    /// The row's other areas a read sees; empty for a change.
    pub also_reads: Vec<String>,
    /// What a change touched; zero for a call.
    pub counts: ChangeCounts,
    /// `applied`, `rolled_back` or `refused` for a change; `ok` or the error
    /// code for a call.
    pub result: String,
    /// Calls folded into the line; 1 for a change.
    pub count: u32,
    pub undone: bool,
}

impl OwnerJournalEntry {
    /// The change the owner may offer to undo: an agent's applied change not
    /// undone yet. Whether its records still allow it is told by the undo.
    pub fn undoable_change(&self) -> Option<&str> {
        let undoable = self.kind == JournalKind::Change
            && self.agent_id.is_some()
            && self.result == result_name(ChangeResult::Applied)
            && !self.undone;
        self.change_id.as_deref().filter(|_| undoable)
    }
}

/// The name of a change's result in the journal.
pub fn result_name(result: ChangeResult) -> &'static str {
    match result {
        ChangeResult::Applied => "applied",
        ChangeResult::RolledBack => "rolled_back",
        ChangeResult::Refused => "refused",
    }
}

/// The journal of agents' changes, reads and refused calls, newest first
/// (by a line's last call), with the agents' names.
pub fn owner_journal(doc: &VaultDoc) -> Vec<OwnerJournalEntry> {
    let name = |id: &String| {
        doc.agents
            .iter()
            .find(|agent| &agent.id == id)
            .map_or_else(|| id.clone(), |agent| agent.name.clone())
    };
    let changes = journal(doc).into_iter().map(|entry| OwnerJournalEntry {
        kind: JournalKind::Change,
        // A change too big to keep its records has no undo: no id to offer.
        change_id: entry.records_kept.then_some(entry.change_id),
        last_at: entry.at.clone(),
        at: entry.at,
        agent_name: entry.agent.as_ref().map(name),
        agent_id: entry.agent,
        command: entry.command,
        area: entry.area,
        also_reads: Vec::new(),
        counts: entry.counts,
        result: result_name(entry.result).into(),
        count: 1,
        undone: entry.undone,
    });
    let calls = doc.agent_calls.iter().map(|line| OwnerJournalEntry {
        kind: match line.kind {
            CallKind::Read => JournalKind::Read,
            CallKind::Refused => JournalKind::Refused,
        },
        change_id: None,
        at: line.at.clone(),
        last_at: line.last_at.clone(),
        agent_name: Some(name(&line.agent)),
        agent_id: Some(line.agent.clone()),
        command: line.command.clone(),
        area: line.area.clone(),
        also_reads: line.also_reads.clone(),
        counts: ChangeCounts::default(),
        result: line.code.clone(),
        count: line.count,
        undone: false,
    });
    let mut entries: Vec<OwnerJournalEntry> = changes.chain(calls).collect();
    // Stable: entries of one moment keep changes before calls, newest change first.
    entries.sort_by_cached_key(|entry| {
        std::cmp::Reverse(DateTime::parse_from_rfc3339(&entry.last_at).ok())
    });
    entries
}
