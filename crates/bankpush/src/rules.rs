//! The rules of one bank: data (serde), then compiled and checked as a whole.

use kopek_base::{Error, Result};
use kopek_model::BankMove;
use serde::{Deserialize, Serialize};

use crate::number;
use crate::template::{Field, Template};

/// What a matched notification means. The direction comes from here, never from a sign in the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    Expense,
    Income,
    Refund,
    TransferOut,
    TransferIn,
    /// No money moved: an advert, a login, a refused purchase.
    Ignore,
}

impl Kind {
    pub(crate) fn moves(self) -> Option<BankMove> {
        Some(match self {
            Self::Expense => BankMove::Expense,
            Self::Income => BankMove::Income,
            Self::Refund => BankMove::Refund,
            Self::TransferOut => BankMove::TransferOut,
            Self::TransferIn => BankMove::TransferIn,
            Self::Ignore => return None,
        })
    }
}

/// One wording of a bank. `title` is checked only when it is given.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rule {
    pub id: String,
    pub kind: Kind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub text: String,
    /// The ISO code of a wording that names no currency.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub currency: Option<String>,
}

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

impl Rule {
    fn compile(&self) -> Result<Compiled> {
        let bad = |reason: &str| Error::InvalidInput(format!("rule {}: {reason}", self.id));
        let title = self.title.as_deref().map(Template::new).transpose()?;
        let text = Template::new(&self.text)?;
        let in_title = |field| title.as_ref().is_some_and(|template| template.has(field));
        if ALL_FIELDS
            .into_iter()
            .any(|field| in_title(field) && text.has(field))
        {
            return Err(bad("one placeholder stands in the title and in the text"));
        }
        let has = |field| in_title(field) || text.has(field);
        if self.kind.moves().is_some() {
            if !has(Field::Amount) {
                return Err(bad("no {amount}"));
            }
            if has(Field::Currency) == self.currency.is_some() {
                return Err(bad("needs either {currency} or a fixed currency"));
            }
        }
        let currency = match &self.currency {
            Some(code) => Some(
                number::currency(code)
                    .filter(|known| known == code)
                    .ok_or_else(|| bad("the currency is not an ISO code"))?,
            ),
            None => None,
        };
        Ok(Compiled {
            id: self.id.clone(),
            kind: self.kind,
            title,
            text,
            currency,
        })
    }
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
            rules: bank
                .rules
                .iter()
                .map(Rule::compile)
                .collect::<Result<_>>()?,
        })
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
