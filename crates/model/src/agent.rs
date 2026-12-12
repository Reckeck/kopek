//! Paired agents and the owner's switch for agent access (spec `vault-cli`,
//! E4, E5). Kept in the vault as this device's own data: `agents` and
//! `agent_access` are in `registry::LOCAL` and never sync. Every agent is
//! bound to the device that paired it; a copy of the vault opened on another
//! device ignores it.

use serde::{Deserialize, Serialize};

/// What an agent may do in one area.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum AccessLevel {
    #[default]
    None,
    Read,
    ReadWrite,
}

impl AccessLevel {
    /// Whether this level lets the agent read the area.
    pub fn reads(self) -> bool {
        matches!(self, Self::Read | Self::ReadWrite)
    }

    /// Whether this level lets the agent change the area.
    pub fn writes(self) -> bool {
        matches!(self, Self::ReadWrite)
    }
}

/// The areas an owner opens to an agent. The closed areas of the command
/// table (security, devices and sync, vault files, development) are not here:
/// no right reaches them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum AgentArea {
    Operations,
    Accounts,
    Planning,
    Automations,
    Contacts,
    Documents,
    Property,
    Taxes,
    Investments,
    Crypto,
    Reports,
    Settings,
}

impl AgentArea {
    pub const ALL: [Self; 12] = [
        Self::Operations,
        Self::Accounts,
        Self::Planning,
        Self::Automations,
        Self::Contacts,
        Self::Documents,
        Self::Property,
        Self::Taxes,
        Self::Investments,
        Self::Crypto,
        Self::Reports,
        Self::Settings,
    ];
}

/// An agent's level per area. Every area starts at `None`; contacts and
/// documents in particular stay closed to reading until the owner opens them
/// (E5, C8). A field per area, each defaulted: an area added later reads as
/// `None` from an older vault.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AgentRights {
    #[serde(default)]
    pub operations: AccessLevel,
    #[serde(default)]
    pub accounts: AccessLevel,
    #[serde(default)]
    pub planning: AccessLevel,
    #[serde(default)]
    pub automations: AccessLevel,
    #[serde(default)]
    pub contacts: AccessLevel,
    #[serde(default)]
    pub documents: AccessLevel,
    #[serde(default)]
    pub property: AccessLevel,
    #[serde(default)]
    pub taxes: AccessLevel,
    #[serde(default)]
    pub investments: AccessLevel,
    #[serde(default)]
    pub crypto: AccessLevel,
    #[serde(default)]
    pub reports: AccessLevel,
    #[serde(default)]
    pub settings: AccessLevel,
}

impl AgentRights {
    /// The level of `area`.
    pub fn level(&self, area: AgentArea) -> AccessLevel {
        *self.slot(area)
    }

    /// Set the level of `area`.
    pub fn set(&mut self, area: AgentArea, level: AccessLevel) {
        *self.slot_mut(area) = level;
    }

    fn slot(&self, area: AgentArea) -> &AccessLevel {
        match area {
            AgentArea::Operations => &self.operations,
            AgentArea::Accounts => &self.accounts,
            AgentArea::Planning => &self.planning,
            AgentArea::Automations => &self.automations,
            AgentArea::Contacts => &self.contacts,
            AgentArea::Documents => &self.documents,
            AgentArea::Property => &self.property,
            AgentArea::Taxes => &self.taxes,
            AgentArea::Investments => &self.investments,
            AgentArea::Crypto => &self.crypto,
            AgentArea::Reports => &self.reports,
            AgentArea::Settings => &self.settings,
        }
    }

    fn slot_mut(&mut self, area: AgentArea) -> &mut AccessLevel {
        match area {
            AgentArea::Operations => &mut self.operations,
            AgentArea::Accounts => &mut self.accounts,
            AgentArea::Planning => &mut self.planning,
            AgentArea::Automations => &mut self.automations,
            AgentArea::Contacts => &mut self.contacts,
            AgentArea::Documents => &mut self.documents,
            AgentArea::Property => &mut self.property,
            AgentArea::Taxes => &mut self.taxes,
            AgentArea::Investments => &mut self.investments,
            AgentArea::Crypto => &mut self.crypto,
            AgentArea::Reports => &mut self.reports,
            AgentArea::Settings => &mut self.settings,
        }
    }
}

/// One agent the owner paired on this device.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PairedAgent {
    pub id: String,
    /// The name the agent gave and the owner may change.
    pub name: String,
    /// The agent's Ed25519 public key, 32 bytes as lowercase hex.
    pub public_key: String,
    /// The device that paired it; another device ignores the agent.
    pub device_id: String,
    /// RFC 3339.
    pub created_at: String,
    /// RFC 3339 of the last accepted connection.
    #[serde(default)]
    pub last_seen: Option<String>,
    #[serde(default)]
    pub rights: AgentRights,
    /// «Спрашивать каждое изменение»: every change waits for the owner.
    #[serde(default)]
    pub ask_every_change: bool,
    /// RFC 3339; a revoked agent never connects again and stays for the journal.
    #[serde(default)]
    pub revoked_at: Option<String>,
}

impl PairedAgent {
    /// Whether the agent may connect on `device_id`.
    pub fn active_on(&self, device_id: &str) -> bool {
        self.revoked_at.is_none() && self.device_id == device_id
    }
}

/// The owner's switch (Settings › Security): off until turned on.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentAccessSettings {
    #[serde(default)]
    pub enabled: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn agent() -> PairedAgent {
        let mut rights = AgentRights::default();
        rights.set(AgentArea::Operations, AccessLevel::ReadWrite);
        rights.set(AgentArea::Reports, AccessLevel::Read);
        PairedAgent {
            id: "agent-1".into(),
            name: "helper".into(),
            public_key: "00".repeat(32),
            device_id: "device-a".into(),
            created_at: "2026-12-01T00:00:00Z".into(),
            last_seen: Some("2026-12-02T00:00:00Z".into()),
            rights,
            ask_every_change: true,
            revoked_at: None,
        }
    }

    #[test]
    fn every_area_starts_closed_contacts_and_documents_included() {
        let rights = AgentRights::default();
        for area in AgentArea::ALL {
            assert_eq!(rights.level(area), AccessLevel::None, "{area:?}");
        }
        assert!(!rights.level(AgentArea::Contacts).reads());
        assert!(!rights.level(AgentArea::Documents).reads());
    }

    #[test]
    fn levels_read_and_write_apart() {
        assert!(!AccessLevel::None.reads());
        assert!(AccessLevel::Read.reads() && !AccessLevel::Read.writes());
        assert!(AccessLevel::ReadWrite.reads() && AccessLevel::ReadWrite.writes());
    }

    #[test]
    fn an_agent_round_trips_in_json_and_messagepack() {
        let agent = agent();
        let json = serde_json::to_string(&agent).unwrap();
        assert_eq!(serde_json::from_str::<PairedAgent>(&json).unwrap(), agent);
        let pack = rmp_serde::to_vec_named(&agent).unwrap();
        assert_eq!(rmp_serde::from_slice::<PairedAgent>(&pack).unwrap(), agent);
    }

    #[test]
    fn an_agent_without_the_later_fields_opens_with_nothing_granted() {
        let old = serde_json::json!({
            "id": "agent-1",
            "name": "helper",
            "public_key": "ab",
            "device_id": "device-a",
            "created_at": "2026-12-01T00:00:00Z",
        });
        let agent: PairedAgent = serde_json::from_value(old.clone()).unwrap();
        assert_eq!(agent.rights, AgentRights::default());
        assert!(!agent.ask_every_change && agent.revoked_at.is_none());
        let pack = rmp_serde::to_vec_named(&old).unwrap();
        let agent: PairedAgent = rmp_serde::from_slice(&pack).unwrap();
        assert_eq!(agent.rights, AgentRights::default());
    }

    #[test]
    fn an_agent_of_another_device_or_revoked_is_not_active() {
        let mut agent = agent();
        assert!(agent.active_on("device-a"));
        assert!(!agent.active_on("device-b"));
        agent.revoked_at = Some("2026-12-03T00:00:00Z".into());
        assert!(!agent.active_on("device-a"));
    }
}
