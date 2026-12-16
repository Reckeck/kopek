//! The user's own rules for notifications (spec push-rules), and a rule while it is being made. The rules sync;
//! which apps are read is each device's own (`BankPushSettings`).

use serde::{Deserialize, Serialize};

use crate::bank_inbox::{BankMove, BankOperation};

/// Most rules of one app.
pub const MAX_BANK_RULES: usize = 100;

/// What a matched notification means. The direction comes from here, never from a sign in the text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BankRuleKind {
    Expense,
    Income,
    Refund,
    TransferOut,
    TransferIn,
    /// No money moved: an advert, a login, a refused purchase.
    Ignore,
}

impl BankRuleKind {
    pub fn moves(self) -> Option<BankMove> {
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

/// One wording of an app, with placeholders: `Purchase {amount} {currency}. {merchant}`. `title` is checked
/// only when it is given. The template language is `kopek-bankpush`'s.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankRule {
    pub id: String,
    pub kind: BankRuleKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub text: String,
    /// The ISO code of a wording that names no currency.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub currency: Option<String>,
}

/// An app the user reads notifications of, with the user's own rules. It holds no notification.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankSource {
    /// The id of a built-in bank, or the Android package of an app the user added.
    pub id: String,
    pub name: String,
    /// Tried in this order, before the built-in ones; a new rule goes first.
    #[serde(default)]
    pub rules: Vec<BankRule>,
}

/// What a part of a notification is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BankField {
    Amount,
    Currency,
    Merchant,
    /// The digits that name a card or an account.
    Mask,
    Balance,
    /// Differs from one notification to the next and means nothing.
    Any,
}

impl BankField {
    pub const ALL: [Self; 6] = [
        Self::Amount,
        Self::Currency,
        Self::Merchant,
        Self::Mask,
        Self::Balance,
        Self::Any,
    ];

    /// Its placeholder in a template, without the braces.
    pub fn name(self) -> &'static str {
        match self {
            Self::Amount => "amount",
            Self::Currency => "currency",
            Self::Merchant => "merchant",
            Self::Mask => "mask",
            Self::Balance => "balance",
            Self::Any => "any",
        }
    }
}

/// A word, a number, a sign or the space between them. The pieces of a text joined give the text back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankPiece {
    pub text: String,
    #[serde(default)]
    pub field: Option<BankField>,
}

/// A rule while the user marks it on a notification.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankRuleDraft {
    pub kind: BankRuleKind,
    pub title: Vec<BankPiece>,
    pub text: Vec<BankPiece>,
    /// Counts when no piece is marked as the currency.
    #[serde(default)]
    pub currency: Option<String>,
}

/// Why a draft is not a rule yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BankRuleProblem {
    NoAmount,
    NoCurrency,
    /// It keeps no word of the notification, so it would read everything.
    NoWords,
    /// One mark in two places, or two free marks with nothing between them.
    Unclear,
    /// The rule does not read the notification it was made from.
    Unread,
    /// The notification carries a one-time code.
    Code,
}

/// What a draft does, shown while the user marks it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankRulePreview {
    pub problem: Option<BankRuleProblem>,
    /// The rule to save; none while there is a problem. Its `id` is empty.
    pub rule: Option<BankRule>,
    /// What it reads in the notification; none for a rule that skips it.
    pub operation: Option<BankOperation>,
    /// Waiting notifications of the app it reads, the marked one included.
    pub fits: u32,
}
