//! Taxes and reporting (redesign v3.5, ADR 07).

pub mod board;
pub mod business;
pub mod export;
pub mod paid;
pub mod personal;
pub mod reminders;
pub mod settings;

#[cfg(test)]
mod tx_fields_tests;
#[cfg(test)]
mod withheld_tests;
