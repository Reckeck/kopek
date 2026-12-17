//! A meter's consumption from what was paid: the inverse of the month's bill. With a plain tariff it
//! is `amount / tariff`; with a formula it is solved by bisection. Pure, Decimal only.

use rust_decimal::Decimal;

use kopek_base::Amount;
use kopek_base::utilities_formula::{self, FormulaInput, FormulaIssue, ZoneValues};
use kopek_model::{UtilityItem, UtilityKind};

use super::month::zones_of;

/// The most units the search looks at before it gives up.
const CAP: i64 = 10_000_000;

/// How close, in units, the bisection gets.
const PRECISION: Decimal = Decimal::from_parts(1, 0, 0, false, 3);

/// Why a reading cannot be derived from a sum.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case", tag = "kind", content = "issue")]
pub enum FromSumIssue {
    /// A fixed bill or the rent has no meter.
    NotMetered,
    /// One sum cannot be split between the zones of a multi-rate meter.
    Zones,
    /// There is no reading before the month to count from.
    NoPrevious,
    /// The price does not grow with the consumption (or the tariff is zero).
    NotIncreasing,
    /// The month's bill is already above the sum with no consumption.
    AboveAtZero,
    /// No consumption up to the limit reaches the sum.
    Unreachable,
    /// The formula is wrong.
    Formula(FormulaIssue),
    /// The derived reading breaks the meter's rules (below an earlier one, above a later one).
    Reading(String),
}

impl FromSumIssue {
    /// English wording, for an error message.
    pub fn text(&self) -> String {
        match self {
            Self::NotMetered => "only a metered bill has a meter".into(),
            Self::Zones => "a multi-rate meter cannot be derived from one sum".into(),
            Self::NoPrevious => "no earlier reading to count from".into(),
            Self::NotIncreasing => "the price does not grow with the consumption".into(),
            Self::AboveAtZero => "the bill is above the paid sum even with no consumption".into(),
            Self::Unreachable => "no consumption reaches the paid sum".into(),
            Self::Formula(issue) => issue.text_en.clone(),
            Self::Reading(text) => text.clone(),
        }
    }
}

/// The consumption that makes the month's bill equal to `amount`, in units rounded to 2 decimals.
/// `item` is the item as priced in the month (`rates::item_at`); `formula_override` (one operation's
/// formula) wins over the item's own; `days` is the month's days.
pub fn consumption_for_sum(
    item: &UtilityItem,
    previous: Amount,
    amount: Amount,
    days: Amount,
    formula_override: Option<&str>,
) -> Result<Amount, FromSumIssue> {
    let UtilityKind::Metered {
        tariff, formula, ..
    } = &item.kind
    else {
        return Err(FromSumIssue::NotMetered);
    };
    if !zones_of(item).is_empty() {
        return Err(FromSumIssue::Zones);
    }
    let text = formula_override
        .into_iter()
        .chain(formula.as_deref())
        .map(str::trim)
        .find(|text| !text.is_empty());
    let Some(text) = text else {
        if !tariff.is_positive() {
            return Err(FromSumIssue::NotIncreasing);
        }
        return Ok((amount / *tariff).round(2).max(Amount::ZERO));
    };
    let price = |used: Decimal| {
        utilities_formula::evaluate(
            text,
            &FormulaInput {
                total: ZoneValues {
                    current: previous + Amount::new(used),
                    previous,
                },
                zones: Vec::new(),
                tariff: *tariff,
                days,
            },
        )
        .map_err(FromSumIssue::Formula)
    };
    solve(price, amount.round(2)).map(|used| Amount::new(used).round(2))
}

/// The `used` where the non-decreasing `price` reaches `target`, to `PRECISION`.
fn solve(
    price: impl Fn(Decimal) -> Result<Amount, FromSumIssue>,
    target: Amount,
) -> Result<Decimal, FromSumIssue> {
    let at_zero = price(Decimal::ZERO)?;
    if at_zero > target {
        return Err(FromSumIssue::AboveAtZero);
    }
    if at_zero == target {
        return Ok(Decimal::ZERO);
    }
    let mut low = Decimal::ZERO;
    let mut high = Decimal::ONE;
    let mut last = at_zero;
    loop {
        let value = price(high)?;
        if value < last {
            return Err(FromSumIssue::NotIncreasing);
        }
        if value >= target {
            break;
        }
        if high >= Decimal::from(CAP) {
            return Err(if value <= at_zero {
                FromSumIssue::NotIncreasing
            } else {
                FromSumIssue::Unreachable
            });
        }
        last = value;
        low = high;
        high *= Decimal::TWO;
    }
    while high - low > PRECISION {
        let middle = (low + high) / Decimal::TWO;
        if price(middle)? < target {
            low = middle;
        } else {
            high = middle;
        }
    }
    Ok(high)
}
