//! A captured notification against the rules of its bank.

use std::collections::BTreeMap;
use std::sync::LazyLock;

use kopek_model::BankOperation;
use regex::Regex;

use crate::number;
use crate::rules::{BankRules, Compiled};
use crate::secret::has_code;
use kopek_model::BankField as Field;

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

#[derive(Clone, PartialEq, Eq)]
#[cfg_attr(test, derive(Debug))]
pub enum Outcome {
    Operation(Box<BankOperation>),
    /// A rule says no money moved, or the amount is zero (a card check).
    Ignored,
    /// A one-time code: the text must be dropped at once.
    Secret,
    /// No rule fits, or one fits and its number cannot be read for sure.
    Unparsed,
}

pub(crate) fn cut(text: &str) -> &str {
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
    let Some(kind) = rule.kind.moves() else {
        return Outcome::Ignored;
    };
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
    Outcome::Operation(Box::new(BankOperation {
        rule: rule.id.clone(),
        rules_version: rules.version,
        kind,
        amount,
        currency,
        merchant: read(Field::Merchant).map(str::to_string),
        mask: read(Field::Mask).map(str::to_string),
        balance: read(Field::Balance).and_then(number::amount),
    }))
}

/// A sum with its currency, in either order.
static SUM: LazyLock<Option<Regex>> = LazyLock::new(|| {
    Regex::new(&format!(
        r"(?i)\d\s?{0}|(?:^|[^\p{{L}}\p{{N}}]){0}\s?\d",
        number::CURRENCY
    ))
    .ok()
});

/// Whether a notification tells of a sum at all. One that does not is never an operation.
pub fn names_sum(capture: &Capture) -> bool {
    [&capture.title, &capture.text, &capture.big_text]
        .into_iter()
        .any(|text| {
            SUM.as_ref()
                .is_none_or(|pattern| pattern.is_match(cut(text)))
        })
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
