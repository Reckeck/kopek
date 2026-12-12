//! Pairing an agent and the owner's agent settings (spec `vault-cli`, E4,
//! E5, E11). The pairing window lives in memory only (the app keeps one);
//! a confirmed agent goes to `VaultDoc::agents`, this device's own data,
//! with no rights. Everything here is pure or over `Session`: no Tauri, no
//! clock of its own (callers pass `Instant` and the time of day).

use std::time::{Duration, Instant};

use chrono::{DateTime, SecondsFormat, Utc};
use kopek_model::{AgentRights, ChangeCounts, ChangeResult, PairedAgent};
use kopek_sync::transfer::{CODE_ATTEMPTS, new_code};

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
    /// `AGENT_PAIRING_CODE`: the code does not match; the request is dropped at zero.
    WrongCode { attempts_left: u32 },
}

impl PairingRefusal {
    pub fn code(self) -> &'static str {
        match self {
            Self::Closed => "AGENT_PAIRING_CLOSED",
            Self::Busy => "AGENT_PAIRING_BUSY",
            Self::Invalid => "INVALID_INPUT",
            Self::NothingPending => "AGENT_PAIRING_NONE",
            Self::WrongCode { .. } => "AGENT_PAIRING_CODE",
        }
    }

    pub fn message(self) -> String {
        match self {
            Self::Closed => "pairing is not open in the app".into(),
            Self::Busy => "another agent is waiting for the owner".into(),
            Self::Invalid => "the name or the public key is not acceptable".into(),
            Self::NothingPending => "no agent is waiting to be paired".into(),
            Self::WrongCode { attempts_left } => {
                format!("the code does not match; {attempts_left} attempts left")
            }
        }
    }
}

/// A pair request waiting for the owner.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PairingRequest {
    pub name: String,
    /// Lowercase hex of the 32-byte key.
    pub public_key: String,
    /// The six digits the agent prints and the app shows.
    pub code: String,
}

/// «Подключить агента» while it is open: at most one request at a time.
#[derive(Debug)]
pub struct PairingWindow {
    opened_at: Instant,
    pending: Option<PairingRequest>,
    attempts_left: u32,
}

impl PairingWindow {
    /// The owner opened the window now.
    pub fn open(now: Instant) -> Self {
        Self {
            opened_at: now,
            pending: None,
            attempts_left: CODE_ATTEMPTS,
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
        });
        Ok(code)
    }

    /// What the app shows beside the name, while the window is open.
    pub fn pending(&self, now: Instant) -> Option<&PairingRequest> {
        self.pending.as_ref().filter(|_| self.is_open(now))
    }

    /// The owner confirms with the code: the request, ready to be stored.
    /// A wrong code spends an attempt; the last one drops the request.
    pub fn confirm(
        &mut self,
        code: &str,
        now: Instant,
    ) -> std::result::Result<PairingRequest, PairingRefusal> {
        if !self.is_open(now) {
            self.pending = None;
            return Err(PairingRefusal::Closed);
        }
        let Some(pending) = self.pending.as_ref() else {
            return Err(PairingRefusal::NothingPending);
        };
        if !constant_time_eq(pending.code.as_bytes(), code.trim().as_bytes()) {
            let attempts_left = self.attempts_left.saturating_sub(1);
            self.attempts_left = attempts_left;
            if attempts_left == 0 {
                self.pending = None;
                self.attempts_left = CODE_ATTEMPTS;
            }
            return Err(PairingRefusal::WrongCode { attempts_left });
        }
        self.pending.take().ok_or(PairingRefusal::NothingPending)
    }
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    left.len() == right.len()
        && left
            .iter()
            .zip(right)
            .fold(0u8, |acc, (one, other)| acc | (one ^ other))
            == 0
}

fn valid_name(name: &str) -> Option<String> {
    let name = name.trim();
    let length = name.chars().count();
    ((1..=MAX_AGENT_NAME).contains(&length) && !name.chars().any(char::is_control))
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

/// One line of the owner's journal (E11): no names of records, no values.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OwnerJournalEntry {
    pub at: String,
    /// The agent's name; `None` for the owner's own undo.
    pub agent_name: Option<String>,
    pub agent_id: Option<String>,
    pub command: String,
    pub area: String,
    pub counts: ChangeCounts,
    pub result: ChangeResult,
    pub undone: bool,
}

/// The journal of agents' changes, newest first, with the agents' names.
pub fn owner_journal(doc: &VaultDoc) -> Vec<OwnerJournalEntry> {
    journal(doc)
        .into_iter()
        .map(|entry| OwnerJournalEntry {
            at: entry.at,
            agent_name: entry.agent.as_ref().map(|id| {
                doc.agents
                    .iter()
                    .find(|agent| &agent.id == id)
                    .map_or_else(|| id.clone(), |agent| agent.name.clone())
            }),
            agent_id: entry.agent,
            command: entry.command,
            area: entry.area,
            counts: entry.counts,
            result: entry.result,
            undone: entry.undone,
        })
        .collect()
}
