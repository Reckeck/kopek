//! The `usecases` module group (spec core-strangler, D1).

pub mod agent;
pub mod bank_push;
pub mod bank_rules;
pub mod cryptotrack;
pub mod documents;
pub mod household;
pub mod money;
pub mod planning;
pub mod react;
pub mod reports;
pub mod sync;
pub mod taxes;
pub mod workflow;

#[cfg(test)]
mod react_tests;
