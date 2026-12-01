//! Interest-bearing money: savings accounts, term deposits and the
//! long-term savings programme (ПДС) with its state co-financing.
//!
//! Rates are entered by the user — no public source publishes a bank's own
//! rate — and kept as a history, so a rate change does not rewrite what was
//! earned before it.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

/// A rate in force from a day on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct RatePeriod {
    /// `YYYY-MM-DD`.
    pub from: String,
    /// Annual rate, percent.
    pub rate: Amount,
}

/// When earned interest joins the balance.
#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Capitalization {
    /// Paid out, never compounded.
    None,
    Daily,
    #[default]
    Monthly,
    /// Once, when a term deposit ends.
    AtEnd,
}

/// Monthly income bracket of the ПДС co-financing ratio.
#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum IncomeBracket {
    /// Up to 80 000 ₽ a month: the state adds 1 ₽ per 1 ₽.
    #[default]
    Low,
    /// 80 000 – 150 000 ₽: 1 ₽ per 2 ₽.
    Mid,
    /// Above 150 000 ₽: 1 ₽ per 4 ₽.
    High,
}

/// The long-term savings programme (ПДС): state co-financing of
/// contributions for ten years from the first one.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct PdsTerms {
    /// `YYYY-MM-DD` of the first contribution; the ten years run from it.
    pub first_contribution_at: String,
    pub income_bracket: IncomeBracket,
}

/// Q110: the day of the month the bank pays the interest in; the app books
/// it that day for the period from the previous payout up to the day before.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum InterestDay {
    /// This day number, 1–31, moved to the month's last day when it is shorter.
    Day(u8),
    /// The number of the day the deposit was opened (`opened_at`), the 1st without it.
    Opening,
    /// The month's last day.
    LastDay,
}

/// Q110: the last interest the app booked by itself and whether the user said
/// it matches the bank.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct InterestCheck {
    /// The top-up that booked it.
    pub tx_id: String,
    /// What the app worked out; the operation holds the real sum once corrected.
    pub booked: Amount,
    pub confirmed: bool,
}

/// Terms of a savings account or a term deposit.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct DepositTerms {
    /// Oldest first; the last one with `from` ≤ a day is that day's rate.
    pub rates: Vec<RatePeriod>,
    #[serde(default)]
    pub capitalization: Capitalization,
    /// Term deposits: `YYYY-MM-DD` it was opened and how long it runs.
    #[serde(default)]
    pub opened_at: Option<String>,
    #[serde(default)]
    pub term_months: Option<u32>,
    /// Q99: how many months from `opened_at` the deposit takes money in;
    /// `Some(0)` — only on the day it opens, `None` — no limit. Interest and
    /// the payout are never limited.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub topup_months: Option<u32>,
    /// Book the interest as a top-up on the payout day (`interest_day`).
    #[serde(default)]
    pub auto_accrue: bool,
    /// Q110: when the bank pays the interest; `None` — the 1st, for the month before.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub interest_day: Option<InterestDay>,
    /// Q110: the last interest booked by the app, kept by the core: terms
    /// saved from a form leave it as it was.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub interest_check: Option<InterestCheck>,
    #[serde(default)]
    pub pds: Option<PdsTerms>,
    /// v34-q7: the bank lets part of the money out without closing the deposit.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub partial_withdrawal: bool,
}

impl DepositTerms {
    /// Q99: the last day (`YYYY-MM-DD`) the deposit takes money in, or `None`
    /// when it has no window (or no opening day to count it from).
    pub fn topup_until(&self) -> Option<String> {
        let months = self.topup_months?;
        let opened =
            chrono::NaiveDate::parse_from_str(self.opened_at.as_deref()?, "%Y-%m-%d").ok()?;
        let until = opened.checked_add_months(chrono::Months::new(months))?;
        Some(until.format("%Y-%m-%d").to_string())
    }

    /// The rate in force on `day` (`YYYY-MM-DD`), percent.
    pub fn rate_on(&self, day: &str) -> Option<Amount> {
        self.rates
            .iter()
            .filter(|period| period.from.as_str() <= day)
            .max_by(|left, right| left.from.cmp(&right.from))
            .map(|period| period.rate)
    }
}

/// The Bank of Russia key rate from a day on, percent.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct KeyRatePoint {
    /// `YYYY-MM-DD`.
    pub date: String,
    pub rate: Amount,
}
