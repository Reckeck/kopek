//! Bank notifications (spec bank-push): what a notification of a bank app says about money.
//!
//! Pure: a captured text and the rules of its bank in, an [`Outcome`] out. The Android listener only
//! captures, the vault side decides what becomes of an operation, and nothing here logs a text.
//!
//! A rule is written with placeholders, `Purchase {amount} {currency}. {merchant}`, the same way for the
//! built-in rules and for the user's own (`template.rs`).
#![warn(unreachable_pub)]

mod builtin;
mod compose;
mod number;
mod parse;
mod rules;
mod secret;
mod suggest;
mod template;

pub use builtin::builtin;
pub use compose::{alone, compose, preview};
pub use kopek_model::{BankField as Field, BankRule as Rule, BankRuleKind as Kind};
pub use parse::{Capture, MAX_TEXT_BYTES, Outcome, names_sum, parse};
pub use rules::{Bank, BankRules, check_own};
pub use suggest::suggest;
pub use template::Template;
