//! An agent's rights against a row of the table (spec `vault-cli`, C4, E5,
//! E7): a read row needs read in its area and in every `also_reads` area, a
//! write row needs read and write in its area (and read in `also_reads`), a
//! closed row or a closed area never passes. Which writes wait for the owner.

use kopek_model::{AccessLevel, AgentArea, PairedAgent};
use kopek_usecases::usecases::agent::pairing;
use tauri::{AppHandle, Manager, Runtime};

use super::seams::{AgentId, AgentRights, AskReason};
use crate::agent_access::{Access, Area, Command};

/// The stored area of a table area; `None` for the areas no right reaches.
pub fn stored_area(area: Area) -> Option<AgentArea> {
    match area {
        Area::Operations => Some(AgentArea::Operations),
        Area::Accounts => Some(AgentArea::Accounts),
        Area::Planning => Some(AgentArea::Planning),
        Area::Automations => Some(AgentArea::Automations),
        Area::Contacts => Some(AgentArea::Contacts),
        Area::Documents => Some(AgentArea::Documents),
        Area::Property => Some(AgentArea::Property),
        Area::Taxes => Some(AgentArea::Taxes),
        Area::Investments => Some(AgentArea::Investments),
        Area::Crypto => Some(AgentArea::Crypto),
        Area::Reports => Some(AgentArea::Reports),
        Area::Settings => Some(AgentArea::Settings),
        Area::Security | Area::DevicesSync | Area::VaultLifecycle | Area::Development => None,
    }
}

fn level(agent: &PairedAgent, area: Area) -> AccessLevel {
    stored_area(area).map_or(AccessLevel::None, |area| agent.rights.level(area))
}

/// Whether `agent` may call `command`.
pub fn permits(agent: &PairedAgent, command: &Command) -> bool {
    if command.closed.is_some() || agent.revoked_at.is_some() {
        return false;
    }
    let own = level(agent, command.area);
    let own_ok = match command.access {
        Access::Read => own.reads(),
        Access::Write => own.writes(),
    };
    own_ok
        && command
            .also_reads
            .iter()
            .all(|area| level(agent, *area).reads())
        && command
            .also_writes
            .iter()
            .all(|area| level(agent, *area).writes())
}

/// Why a write of `command` by `agent` waits for the owner before it runs,
/// as far as the row and the agent tell (the size is known after the run).
pub fn ask_reason(agent: &PairedAgent, command: &Command) -> Option<AskReason> {
    if command.access != Access::Write {
        return None;
    }
    if command.flags.delete {
        Some(AskReason::Delete)
    } else if command.flags.bulk {
        Some(AskReason::Bulk)
    } else if command.flags.runs_later {
        Some(AskReason::RunsLater)
    } else if agent.ask_every_change {
        Some(AskReason::EveryChange)
    } else {
        None
    }
}

/// The rights stored in the open vault, read at every call (a change by
/// the owner or a revoke counts at once).
pub struct VaultRights<R: Runtime> {
    pub app: AppHandle<R>,
    pub device_id: String,
}

impl<R: Runtime> VaultRights<R> {
    fn with_agent<T>(&self, agent: &AgentId, read: impl FnOnce(&PairedAgent) -> T) -> Option<T> {
        let state = self.app.try_state::<crate::commands::AppState>()?;
        let guard = state.vault.lock().ok()?;
        let vault = guard.as_ref()?;
        pairing::active_agent(&vault.doc, &self.device_id, &agent.0).map(read)
    }
}

impl<R: Runtime> AgentRights for VaultRights<R> {
    fn allows(&self, agent: &AgentId, command: &Command) -> bool {
        self.with_agent(agent, |stored| permits(stored, command))
            .unwrap_or(false)
    }

    fn asks(&self, agent: &AgentId, command: &Command) -> Option<AskReason> {
        self.with_agent(agent, |stored| ask_reason(stored, command))
            .flatten()
    }

    fn name(&self, agent: &AgentId) -> String {
        self.with_agent(agent, |stored| stored.name.clone())
            .unwrap_or_else(|| agent.0.clone())
    }

    fn zone(&self) -> Option<String> {
        let dir = self
            .app
            .path()
            .app_config_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("kopek"));
        Some(
            crate::commands::app_settings::load(&dir)
                .zone_or(iana_time_zone::get_timezone().ok().as_deref()),
        )
    }
}

#[cfg(test)]
mod tests {
    use kopek_model::AgentRights as StoredRights;

    use super::*;
    use crate::agent_access::find;

    fn agent(grant: &[(AgentArea, AccessLevel)]) -> PairedAgent {
        let mut rights = StoredRights::default();
        for (area, level) in grant {
            rights.set(*area, *level);
        }
        PairedAgent {
            id: "agent-1".into(),
            name: "helper".into(),
            public_key: "00".repeat(32),
            device_id: "device-a".into(),
            created_at: "2026-12-12T10:00:00Z".into(),
            last_seen: None,
            rights,
            ask_every_change: false,
            revoked_at: None,
        }
    }

    fn row(name: &str) -> &'static Command {
        find(name).unwrap_or_else(|| panic!("no row {name}"))
    }

    /// A read row of `area` with no `also_reads`, from the table.
    fn plain_read(area: Area) -> &'static Command {
        crate::agent_access::COMMANDS
            .iter()
            .find(|command| {
                command.area == area
                    && command.access == Access::Read
                    && command.closed.is_none()
                    && command.also_reads.is_empty()
            })
            .unwrap_or_else(|| panic!("a plain read row of {area:?}"))
    }

    /// An open write row of `area` with no `also_reads` and no asking flag.
    fn plain_write(area: Area) -> &'static Command {
        crate::agent_access::COMMANDS
            .iter()
            .find(|command| {
                command.area == area
                    && command.access == Access::Write
                    && command.closed.is_none()
                    && command.also_reads.is_empty()
                    && !command.asks_owner()
            })
            .unwrap_or_else(|| panic!("a plain write row of {area:?}"))
    }

    #[test]
    fn agent_with_no_rights_reaches_nothing_contacts_and_documents_included() {
        let fresh = agent(&[]);
        for command in crate::agent_access::COMMANDS {
            assert!(!permits(&fresh, command), "{}", command.name);
        }
        assert!(!permits(&fresh, plain_read(Area::Contacts)));
        assert!(!permits(&fresh, plain_read(Area::Documents)));
    }

    #[test]
    fn agent_read_right_opens_reads_of_its_area_only() {
        let reader = agent(&[(AgentArea::Contacts, AccessLevel::Read)]);
        assert!(permits(&reader, plain_read(Area::Contacts)));
        assert!(!permits(&reader, plain_write(Area::Contacts)));
        assert!(!permits(&reader, plain_read(Area::Operations)));
    }

    #[test]
    fn agent_write_needs_read_write() {
        let writer = agent(&[(AgentArea::Operations, AccessLevel::ReadWrite)]);
        assert!(permits(&writer, plain_read(Area::Operations)));
        assert!(permits(&writer, plain_write(Area::Operations)));
        assert!(!permits(&writer, plain_write(Area::Planning)));
    }

    #[test]
    fn agent_needs_read_in_every_also_reads_area() {
        let command = crate::agent_access::COMMANDS
            .iter()
            .find(|command| {
                command.closed.is_none()
                    && command.access == Access::Read
                    && !command.also_reads.is_empty()
            })
            .expect("a read row with also_reads");
        let own = stored_area(command.area).expect("open area");
        let only_own = agent(&[(own, AccessLevel::Read)]);
        assert!(!permits(&only_own, command), "{}", command.name);
        let mut grant = vec![(own, AccessLevel::Read)];
        for area in command.also_reads {
            grant.push((stored_area(*area).expect("open area"), AccessLevel::Read));
        }
        assert!(permits(&agent(&grant), command), "{}", command.name);
    }

    /// Card purchases are the crypto module's: an agent of operations alone never gets them.
    #[test]
    fn agent_needs_the_rights_of_what_an_argument_adds() {
        use serde_json::json;
        struct Of(PairedAgent);
        impl AgentRights for Of {
            fn allows(&self, _: &AgentId, command: &Command) -> bool {
                permits(&self.0, command)
            }
            fn asks(&self, _: &AgentId, _: &Command) -> Option<AskReason> {
                None
            }
            fn name(&self, _: &AgentId) -> String {
                String::new()
            }
        }
        let page = row("list_transactions_page");
        let id = AgentId("agent".into());
        let check = |grant: &[(AgentArea, AccessLevel)], args: serde_json::Value| {
            super::super::dispatch::allowed_with(&Of(agent(grant)), &id, page, &args)
                .map_err(|error| error.code)
        };
        let operations = [(AgentArea::Operations, AccessLevel::Read)];
        let both = [operations[0], (AgentArea::Crypto, AccessLevel::Read)];
        assert!(check(&operations, json!({ "offset": 0 })).is_ok());
        assert!(check(&operations, json!({ "offset": 0, "purchases": false })).is_ok());
        assert_eq!(
            check(&operations, json!({ "offset": 0, "purchases": true })),
            Err("AGENT_FORBIDDEN".into())
        );
        assert!(check(&both, json!({ "offset": 0, "purchases": true })).is_ok());
        for command in crate::agent_access::COMMANDS {
            for (_, same_as) in command.widened_by {
                assert!(crate::agent_access::find(same_as).is_some(), "{same_as}");
            }
        }
    }

    #[test]
    fn agent_needs_write_in_every_also_writes_area() {
        let command = crate::agent_access::COMMANDS
            .iter()
            .find(|command| command.name == "crypto_set_override")
            .expect("crypto_set_override");
        assert_eq!(command.also_writes, &[Area::Contacts]);
        let own = stored_area(command.area).expect("open area");
        let crypto_only = agent(&[(own, AccessLevel::ReadWrite)]);
        assert!(!permits(&crypto_only, command));
        let contacts_read = agent(&[
            (own, AccessLevel::ReadWrite),
            (AgentArea::Contacts, AccessLevel::Read),
        ]);
        assert!(!permits(&contacts_read, command));
        let both = agent(&[
            (own, AccessLevel::ReadWrite),
            (AgentArea::Contacts, AccessLevel::ReadWrite),
        ]);
        assert!(permits(&both, command));
    }

    #[test]
    fn agent_never_reaches_a_closed_row_whatever_the_rights() {
        let all: Vec<_> = AgentArea::ALL
            .iter()
            .map(|area| (*area, AccessLevel::ReadWrite))
            .collect();
        let everything = agent(&all);
        for name in [
            "change_password",
            "pair_qr_start",
            "list_agents",
            "set_agent_rights",
        ] {
            assert!(!permits(&everything, row(name)), "{name}");
        }
        for command in crate::agent_access::COMMANDS {
            if command.closed.is_some() || stored_area(command.area).is_none() {
                assert!(!permits(&everything, command), "{}", command.name);
            }
        }
    }

    #[test]
    fn agent_revoked_reaches_nothing() {
        let mut revoked = agent(&[(AgentArea::Operations, AccessLevel::ReadWrite)]);
        revoked.revoked_at = Some("2026-12-12T11:00:00Z".into());
        assert!(!permits(&revoked, plain_read(Area::Operations)));
    }

    #[test]
    fn agent_asking_triggers() {
        let writer = agent(&[]);
        let flagged = |test: fn(&Command) -> bool| {
            crate::agent_access::COMMANDS
                .iter()
                .find(|command| {
                    command.closed.is_none() && command.access == Access::Write && test(command)
                })
                .expect("a flagged open write row")
        };
        assert_eq!(
            ask_reason(&writer, flagged(|command| command.flags.delete)),
            Some(AskReason::Delete)
        );
        assert_eq!(
            ask_reason(
                &writer,
                flagged(|command| command.flags.bulk && !command.flags.delete)
            ),
            Some(AskReason::Bulk)
        );
        assert_eq!(
            ask_reason(
                &writer,
                flagged(|command| {
                    command.flags.runs_later && !command.flags.bulk && !command.flags.delete
                })
            ),
            Some(AskReason::RunsLater)
        );
        let plain = plain_write(Area::Operations);
        assert_eq!(ask_reason(&writer, plain), None);
        assert_eq!(ask_reason(&writer, plain_read(Area::Operations)), None);
        let mut careful = writer.clone();
        careful.ask_every_change = true;
        assert_eq!(ask_reason(&careful, plain), Some(AskReason::EveryChange));
        assert_eq!(ask_reason(&careful, plain_read(Area::Operations)), None);
    }
}
