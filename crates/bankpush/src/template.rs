//! The template language: literal text with placeholders. A template covers the whole text; what a rule does
//! not care about is `{any}`. Any run of spaces (the narrow and the no-break one too) matches any other, and
//! letter case does not matter.

use std::collections::BTreeMap;

use kopek_base::{Error, Result};
use regex::{Regex, RegexBuilder};

use crate::number::{AMOUNT, CURRENCY};

/// Longest template accepted, in bytes.
const MAX_TEMPLATE: usize = 512;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Field {
    Amount,
    Currency,
    Merchant,
    /// The digits that name a card or an account.
    Mask,
    Balance,
    Any,
}

impl Field {
    fn named(name: &str) -> Option<Self> {
        Some(match name {
            "amount" => Self::Amount,
            "currency" => Self::Currency,
            "merchant" => Self::Merchant,
            "mask" => Self::Mask,
            "balance" => Self::Balance,
            "any" => Self::Any,
            _ => return None,
        })
    }

    fn group(self) -> &'static str {
        match self {
            Self::Amount => "amount",
            Self::Currency => "currency",
            Self::Merchant => "merchant",
            Self::Mask => "mask",
            Self::Balance => "balance",
            Self::Any => "any",
        }
    }

    /// Takes whatever stands there, so something must mark where it ends.
    fn open(self) -> bool {
        matches!(self, Self::Merchant | Self::Any)
    }

    fn pattern(self) -> String {
        let name = self.group();
        match self {
            Self::Amount | Self::Balance => format!("(?P<{name}>{AMOUNT})"),
            Self::Currency => format!("(?P<{name}>{CURRENCY})"),
            Self::Merchant => format!("(?P<{name}>.+?)"),
            Self::Mask => format!(r"(?P<{name}>\d{{2,6}})"),
            Self::Any => ".*?".to_string(),
        }
    }
}

/// A compiled template.
#[derive(Debug, Clone)]
pub struct Template {
    regex: Regex,
    fields: Vec<Field>,
}

fn bad(reason: &str) -> Error {
    Error::InvalidInput(format!("template: {reason}"))
}

/// Literal text as a pattern: every run of spaces stands for any run of spaces.
fn literal(text: &str) -> String {
    let mut pattern = String::new();
    let mut rest = text;
    while let Some(start) = rest.find(char::is_whitespace) {
        pattern.push_str(&regex::escape(&rest[..start]));
        pattern.push_str(r"\s+");
        rest = rest[start..].trim_start();
    }
    pattern.push_str(&regex::escape(rest));
    pattern
}

impl Template {
    pub fn new(source: &str) -> Result<Self> {
        let source = source.trim();
        if source.is_empty() {
            return Err(bad("empty"));
        }
        if source.len() > MAX_TEMPLATE {
            return Err(bad("too long"));
        }
        let mut pattern = String::from(r"^\s*");
        let mut fields: Vec<Field> = Vec::new();
        let mut after_open = false;
        let mut rest = source;
        while let Some(start) = rest.find('{') {
            let text = &rest[..start];
            let end = rest[start..]
                .find('}')
                .ok_or_else(|| bad("a placeholder is not closed"))?;
            let name = &rest[start + 1..start + end];
            let field = Field::named(name)
                .ok_or_else(|| bad(&format!("unknown placeholder {{{name}}}")))?;
            if field != Field::Any && fields.contains(&field) {
                return Err(bad(&format!("{{{name}}} stands twice")));
            }
            if after_open && field.open() && text.trim().is_empty() {
                return Err(bad("nothing separates two free placeholders"));
            }
            // `500 ₽` and `500₽` are one wording, whichever way the template has it.
            let sum_then_currency = field == Field::Currency
                && text.trim().is_empty()
                && matches!(fields.last(), Some(Field::Amount | Field::Balance));
            if sum_then_currency {
                pattern.push_str(r"\s*");
            } else {
                pattern.push_str(&literal(text));
            }
            pattern.push_str(&field.pattern());
            fields.push(field);
            after_open = field.open();
            rest = &rest[start + end + 1..];
        }
        pattern.push_str(&literal(rest));
        pattern.push_str(r"\s*$");
        let regex = RegexBuilder::new(&pattern)
            .case_insensitive(true)
            .dot_matches_new_line(true)
            .size_limit(1 << 20)
            .build()
            .map_err(|_| bad("cannot be read"))?;
        Ok(Self { regex, fields })
    }

    pub fn has(&self, field: Field) -> bool {
        self.fields.contains(&field)
    }

    /// The placeholders' texts when the whole text fits.
    pub(crate) fn read<'text>(&self, text: &'text str) -> Option<BTreeMap<Field, &'text str>> {
        let found = self.regex.captures(text)?;
        Some(
            self.fields
                .iter()
                .filter_map(|&field| Some((field, found.name(field.group())?.as_str().trim())))
                .collect(),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_placeholder() {
        let template = Template::new(
            "Purchase {amount} {currency}. {merchant}. Card *{mask}. Balance {balance}{any}",
        )
        .unwrap();
        let read = template
            .read("purchase 1\u{a0}250,50  RUB. Test Cafe. No 1. Card *1111. Balance 10 000,00 RUB")
            .unwrap();
        assert_eq!(read[&Field::Amount], "1\u{a0}250,50");
        assert_eq!(read[&Field::Currency], "RUB");
        assert_eq!(read[&Field::Merchant], "Test Cafe. No 1");
        assert_eq!(read[&Field::Mask], "1111");
        assert_eq!(read[&Field::Balance], "10 000,00");
    }

    #[test]
    fn covers_the_whole_text() {
        let template = Template::new("Purchase {amount} {currency}").unwrap();
        assert!(template.read("Purchase 500 RUB").is_some());
        assert!(template.read("Purchase 500 RUB refused").is_none());
        assert!(template.read("Refused: Purchase 500 RUB").is_none());
    }

    #[test]
    fn the_space_before_a_currency_is_free() {
        for source in ["Paid {amount}{currency}", "Paid {amount} {currency}"] {
            let template = Template::new(source).unwrap();
            for text in ["Paid 500₽", "Paid 500 ₽", "Paid 500 RUB"] {
                assert!(template.read(text).is_some(), "{source}: {text}");
            }
        }
    }

    #[test]
    fn literal_text_is_not_a_pattern() {
        let template = Template::new("Paid (*.+) {amount}").unwrap();
        assert!(template.read("Paid (*.+) 5").is_some());
        assert!(template.read("Paid xxxx 5").is_none());
    }

    #[test]
    fn refuses_a_template_it_cannot_follow() {
        for source in [
            "",
            "Paid {amount",
            "Paid {sum}",
            "{amount} {amount}",
            "{amount} {merchant} {any}",
        ] {
            assert!(Template::new(source).is_err(), "{source}");
        }
        assert!(Template::new(&"x".repeat(MAX_TEMPLATE + 1)).is_err());
    }
}
