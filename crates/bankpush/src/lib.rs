//! Bank notifications (spec bank-push): what a notification of a bank app says about money.
//!
//! Pure: a captured text and the rules of its bank in, an [`Outcome`] out. The Android listener only
//! captures, the vault side decides what becomes of an operation, and nothing here logs a text.
//!
//! A rule is written with placeholders, `Purchase {amount} {currency}. {merchant}`, the same way for the
//! built-in rules and for the user's own (`template.rs`).
#![warn(unreachable_pub)]

mod builtin;
mod number;
mod parse;
mod rules;
mod secret;
mod template;

pub use builtin::banks;
pub use parse::{Capture, MAX_TEXT_BYTES, Outcome, parse};
pub use rules::{Bank, BankRules, Kind, Rule};
pub use template::{Field, Template};
