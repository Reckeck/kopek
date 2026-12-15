//! What the everyday commands need from a connection: calls, and the areas the
//! agent may read. One connection serves every call of a command (the server
//! answers frame after frame, up to its 4-connection bound for all agents), so
//! a `month` of eight reads opens one connection, not eight.

use serde_json::Value;

use crate::client::Connection;
use crate::error::CliError;
use crate::localtime::Zone;

pub trait Calls {
    fn call(&mut self, command: &str, args: &Value) -> Result<Value, CliError>;
    /// The areas the agent may read now; empty when the app does not say.
    fn readable_areas(&mut self) -> Vec<String>;
    /// The zone days are cut in: the app's, else this computer's with a note.
    fn zone(&mut self) -> Zone;
}

impl Calls for Connection {
    fn call(&mut self, command: &str, args: &Value) -> Result<Value, CliError> {
        Connection::call(self, command, args)
    }

    fn zone(&mut self) -> Zone {
        Zone::from_app(self.zone.as_deref())
    }

    fn readable_areas(&mut self) -> Vec<String> {
        self.commands()
            .ok()
            .and_then(|answer| {
                answer["areas"]["read"].as_array().map(|areas| {
                    areas
                        .iter()
                        .filter_map(|area| area.as_str().map(str::to_owned))
                        .collect()
                })
            })
            .unwrap_or_default()
    }
}

/// The areas an app command needs read rights in: its own and the `also_reads`
/// of its row in `crates/app/src/agent_access/table.rs`. A test of the app keeps
/// this table equal to the rows.
pub const READ_AREAS: &[(&str, &[&str])] = &[
    ("list_stores", &["accounts"]),
    ("get_store_tree", &["accounts"]),
    ("get_net_worth", &["reports"]),
    ("list_categories", &["operations"]),
    ("list_transactions_page", &["operations"]),
    ("list_products", &["operations"]),
    ("get_product_detail", &["operations", "contacts"]),
    ("list_budgets", &["planning"]),
    ("get_budget_status", &["planning"]),
    ("get_upcoming", &["planning", "contacts"]),
    ("list_automations", &["automations"]),
    ("get_personal_inflation", &["planning"]),
    ("get_month_balance", &["reports"]),
    ("get_month_pace", &["reports"]),
    ("get_month_summary", &["planning"]),
    ("get_month_flow", &["reports", "contacts"]),
    ("get_report", &["reports", "contacts"]),
    ("get_report_overview", &["reports"]),
];

/// The write rows the client calls: area, with read rights in `also_reads`.
pub const WRITE_AREAS: &[(&str, &[&str])] = &[
    ("add_transaction", &["operations"]),
    ("set_transaction_categories", &["operations"]),
];

#[cfg(test)]
mod table_tests {
    use super::*;

    #[test]
    fn every_command_the_client_calls_is_in_the_table() {
        let sources = [
            include_str!("month.rs"),
            include_str!("reading.rs"),
            include_str!("catalog.rs"),
            include_str!("writing.rs"),
        ];
        let mut seen = 0;
        for source in sources {
            let production = source.split("#[cfg(test)]").next().unwrap_or(source);
            for quoted in production.split('"').skip(1).step_by(2) {
                let looks_like_command = ["get_", "list_", "add_", "set_"]
                    .iter()
                    .any(|prefix| quoted.starts_with(prefix))
                    && quoted
                        .chars()
                        .all(|symbol| symbol.is_ascii_lowercase() || symbol == '_');
                if looks_like_command {
                    seen += 1;
                    assert!(
                        READ_AREAS
                            .iter()
                            .chain(WRITE_AREAS)
                            .any(|(name, _)| *name == quoted),
                        "`{quoted}` is called by the client but is not in the area table"
                    );
                }
            }
        }
        assert!(seen > 10, "the scan found only {seen} commands");
    }
}

/// The areas of `command` the agent may not read, for the `missing` list.
pub fn areas_to_switch_on(command: &str, readable: &[String]) -> Vec<String> {
    READ_AREAS
        .iter()
        .chain(WRITE_AREAS)
        .find(|(name, _)| *name == command)
        .map(|(_, areas)| {
            areas
                .iter()
                .filter(|area| !readable.iter().any(|readable| readable == *area))
                .map(|area| (*area).to_owned())
                .collect()
        })
        .unwrap_or_default()
}

#[cfg(test)]
pub mod fake {
    use super::*;
    use std::collections::BTreeMap;

    /// Canned answers by command; a call is recorded with its arguments.
    #[derive(Default)]
    pub struct Script {
        pub answers: BTreeMap<String, Result<Value, CliError>>,
        pub readable: Vec<String>,
        pub calls: Vec<(String, Value)>,
        pub zone: Option<Zone>,
    }

    impl Script {
        pub fn answer(mut self, command: &str, value: Value) -> Self {
            self.answers.insert(command.into(), Ok(value));
            self
        }

        pub fn refuse(mut self, command: &str, code: &str) -> Self {
            self.answers
                .insert(command.into(), Err(CliError::new(code, "no")));
            self
        }
    }

    impl Calls for Script {
        fn call(&mut self, command: &str, args: &Value) -> Result<Value, CliError> {
            self.calls.push((command.to_owned(), args.clone()));
            self.answers
                .get(command)
                .cloned()
                .unwrap_or_else(|| Err(CliError::new("UNKNOWN_COMMAND", command.to_owned())))
        }

        fn readable_areas(&mut self) -> Vec<String> {
            self.readable.clone()
        }

        fn zone(&mut self) -> Zone {
            self.zone.clone().unwrap_or_else(Zone::os)
        }
    }
}
