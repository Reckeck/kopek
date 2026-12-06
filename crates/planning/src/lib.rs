//! Pure planning rules (no vault, no I/O).
#![warn(unreachable_pub)]

pub mod agenda;
pub mod allocation;
#[cfg(test)]
mod allocation_props;
pub mod auto_reminders;
pub mod automation_card;
pub mod automation_plan;
pub mod automations;
pub mod budget;
#[cfg(test)]
mod budget_props;
pub mod daily_budget;
pub mod datasources;
pub mod debt_load;
pub mod distribution;
pub mod emergency;
pub mod envelopes;
pub mod flows;
#[cfg(test)]
mod flows_basis_tests;
pub mod flows_cashback;
#[cfg(test)]
mod flows_cashback_tests;
pub mod flows_withheld;
#[cfg(test)]
mod flows_withheld_tests;
pub mod goals;
pub mod health;
pub mod my_automations;
pub mod notifications;
pub mod passive;
pub mod period;
#[cfg(test)]
mod period_props;
pub mod period_rule;
pub mod plan_items;
pub mod plan_preview;
pub mod recurring;
pub mod recurring_detect;
#[cfg(test)]
mod recurring_detect_tests;
pub mod run_problem;
pub mod savings;
pub mod scenarios;
pub mod schedule;
pub mod templates;
pub mod upcoming;
