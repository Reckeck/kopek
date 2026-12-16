//! The rules of one bank: data (serde), then compiled and checked as a whole.

use kopek_base::{Error, Result};
use kopek_model::{BankRule as Rule, BankRuleKind as Kind};
use serde::{Deserialize, Serialize};

use crate::number;
use crate::template::Template;
use kopek_model::BankField as Field;

/// The rules of a bank as they are written down. The first rule that fits wins.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Bank {
    pub id: String,
    /// As the user knows it.
    pub name: String,
    /// Grows with every change of the rules.
    pub version: u32,
    /// Android packages the notifications come from.
    pub packages: Vec<String>,
    pub rules: Vec<Rule>,
}

#[derive(Debug, Clone)]
pub(crate) struct Compiled {
    pub(crate) id: String,
    pub(crate) kind: Kind,
    pub(crate) title: Option<Template>,
    pub(crate) text: Template,
    pub(crate) currency: Option<String>,
}

/// A bank whose every rule was checked.
#[derive(Debug, Clone)]
pub struct BankRules {
    pub(crate) bank: String,
    name: String,
    pub(crate) version: u32,
    packages: Vec<String>,
    pub(crate) rules: Vec<Compiled>,
}

const ALL_FIELDS: [Field; 5] = [
    Field::Amount,
    Field::Currency,
    Field::Merchant,
    Field::Mask,
    Field::Balance,
];

fn compile(rule: &Rule) -> Result<Compiled> {
    let bad = |reason: &str| Error::InvalidInput(format!("rule {}: {reason}", rule.id));
    let title = rule.title.as_deref().map(Template::new).transpose()?;
    let text = Template::new(&rule.text)?;
    let in_title = |field| title.as_ref().is_some_and(|template| template.has(field));
    if ALL_FIELDS
        .into_iter()
        .any(|field| in_title(field) && text.has(field))
    {
        return Err(bad("one placeholder stands in the title and in the text"));
    }
    let has = |field| in_title(field) || text.has(field);
    if rule.kind.moves().is_some() {
        if !has(Field::Amount) {
            return Err(bad("no {amount}"));
        }
        if has(Field::Currency) == rule.currency.is_some() {
            return Err(bad("needs either {currency} or a fixed currency"));
        }
    }
    let currency = match &rule.currency {
        Some(code) => Some(
            number::currency(code)
                .filter(|known| known == code)
                .ok_or_else(|| bad("the currency is not an ISO code"))?,
        ),
        None => None,
    };
    Ok(Compiled {
        id: rule.id.clone(),
        kind: rule.kind,
        title,
        text,
        currency,
    })
}

impl BankRules {
    pub fn new(bank: &Bank) -> Result<Self> {
        let bad = |reason: &str| Error::InvalidInput(format!("bank {}: {reason}", bank.id));
        if bank.packages.is_empty() {
            return Err(bad("no packages"));
        }
        for (index, rule) in bank.rules.iter().enumerate() {
            if bank.rules[..index].iter().any(|other| other.id == rule.id) {
                return Err(bad("two rules share an id"));
            }
        }
        Ok(Self {
            bank: bank.id.clone(),
            name: bank.name.clone(),
            version: bank.version,
            packages: bank.packages.clone(),
            rules: bank.rules.iter().map(compile).collect::<Result<_>>()?,
        })
    }

    /// Puts the user's own rules before the bank's. One this version cannot read is left out: it may come from a
    /// newer app through the sync.
    #[must_use]
    pub fn with_own(mut self, own: &[Rule]) -> Self {
        let mut rules: Vec<_> = own.iter().filter_map(|rule| compile(rule).ok()).collect();
        rules.append(&mut self.rules);
        self.rules = rules;
        self
    }

    pub fn bank(&self) -> &str {
        &self.bank
    }

    pub fn name(&self) -> &str {
        &self.name
    }

    /// Whether the bank has any rule yet.
    pub fn reads(&self) -> bool {
        !self.rules.is_empty()
    }

    pub fn packages(&self) -> &[String] {
        &self.packages
    }

    /// Whether a notification of this Android package belongs to the bank.
    pub fn owns(&self, package: &str) -> bool {
        self.packages.iter().any(|own| own == package)
    }
}

/// Whether a rule keeps a word of the notification. One of placeholders only would read every text of the app.
pub(crate) fn has_word(rule: &Rule) -> bool {
    let worded = |template: &str| {
        let mut inside = false;
        template.chars().any(|symbol| {
            match symbol {
                '{' => inside = true,
                '}' => inside = false,
                _ => {}
            }
            !inside && symbol.is_alphabetic()
        })
    };
    worded(&rule.text) || rule.title.as_deref().is_some_and(worded)
}

/// Checks a rule of the user: what every rule needs, and [`has_word`].
pub fn check_own(rule: &Rule) -> Result<()> {
    compile(rule)?;
    if has_word(rule) {
        return Ok(());
    }
    Err(Error::InvalidInput(
        "the rule keeps no word of the notification".into(),
    ))
}
