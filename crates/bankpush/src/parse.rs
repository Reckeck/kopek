//! A captured notification against the rules of its bank.

use std::collections::BTreeMap;

use kopek_base::Amount;

use crate::number;
use crate::rules::{BankRules, Compiled, Kind};
use crate::secret::has_code;
use crate::template::Field;

/// Longest title and text looked at, in bytes; the listener cuts at the same length.
pub const MAX_TEXT_BYTES: usize = 2048;

/// What the listener saw. `big_text` is the expanded form, empty when the bank sent none.
///
/// It has no `Debug`: a notification must not reach a log by accident.
#[derive(Clone, Default)]
pub struct Capture {
    pub title: String,
    pub text: String,
    pub big_text: String,
}

/// Money moved, as the bank told it. The account is not known here, only the digits that name it.
#[derive(Clone, PartialEq, Eq)]
#[cfg_attr(test, derive(Debug))]
pub struct Operation {
    pub bank: String,
    pub rule: String,
    pub rules_version: u32,
    pub kind: Kind,
    /// Always positive; `kind` says the direction.
    pub amount: Amount,
    pub currency: String,
    pub merchant: Option<String>,
    pub mask: Option<String>,
    pub balance: Option<Amount>,
}

#[derive(Clone, PartialEq, Eq)]
#[cfg_attr(test, derive(Debug))]
pub enum Outcome {
    Operation(Box<Operation>),
    /// A rule says no money moved, or the amount is zero (a card check).
    Ignored,
    /// A one-time code: the text must be dropped at once.
    Secret,
    /// No rule fits, or one fits and its number cannot be read for sure.
    Unparsed,
}

fn cut(text: &str) -> &str {
    let mut end = text.len().min(MAX_TEXT_BYTES);
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    text[..end].trim()
}

fn fields<'text>(
    rule: &Compiled,
    title: &'text str,
    text: &'text str,
) -> Option<BTreeMap<Field, &'text str>> {
    let mut found = rule.text.read(text)?;
    if let Some(template) = &rule.title {
        found.extend(template.read(title)?);
    }
    Some(found)
}

fn outcome(rules: &BankRules, rule: &Compiled, found: &BTreeMap<Field, &str>) -> Outcome {
    if rule.kind == Kind::Ignore {
        return Outcome::Ignored;
    }
    let read = |field| found.get(&field).copied().filter(|text| !text.is_empty());
    let Some(amount) = read(Field::Amount).and_then(number::amount) else {
        return Outcome::Unparsed;
    };
    if amount.is_zero() {
        return Outcome::Ignored;
    }
    let currency = match read(Field::Currency) {
        Some(text) => number::currency(text),
        None => rule.currency.clone(),
    };
    let Some(currency) = currency else {
        return Outcome::Unparsed;
    };
    Outcome::Operation(Box::new(Operation {
        bank: rules.bank.clone(),
        rule: rule.id.clone(),
        rules_version: rules.version,
        kind: rule.kind,
        amount,
        currency,
        merchant: read(Field::Merchant).map(str::to_string),
        mask: read(Field::Mask).map(str::to_string),
        balance: read(Field::Balance).and_then(number::amount),
    }))
}

/// Reads a notification. The expanded text is tried before the short one, rule by rule.
pub fn parse(rules: &BankRules, capture: &Capture) -> Outcome {
    let title = cut(&capture.title);
    let texts = [cut(&capture.big_text), cut(&capture.text)];
    if std::iter::once(title).chain(texts).any(has_code) {
        return Outcome::Secret;
    }
    for rule in &rules.rules {
        for text in texts.into_iter().filter(|text| !text.is_empty()) {
            if let Some(found) = fields(rule, title, text) {
                return outcome(rules, rule, &found);
            }
        }
    }
    Outcome::Unparsed
}

#[cfg(test)]
#[path = "parse_tests.rs"]
mod tests;
