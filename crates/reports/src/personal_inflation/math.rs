//! Checked arithmetic of the personal index: an overflow is an error, never a panic and never a wrong figure.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};

pub(super) fn ok(value: Option<Amount>) -> Result<Amount> {
    value.ok_or_else(|| Error::InvalidInput("the prices are too large to compare".into()))
}

pub(super) fn sum(values: impl Iterator<Item = Result<Amount>>) -> Result<Amount> {
    let mut total = Amount::ZERO;
    for value in values {
        total = ok(total.checked_add(value?))?;
    }
    Ok(total)
}

/// `value · part / whole`, multiplied first so that a ratio of equal sums is exactly one.
pub(super) fn scaled(value: Amount, part: Amount, whole: Amount) -> Result<Amount> {
    ok(value
        .checked_mul(part)
        .and_then(|product| product.checked_div(whole)))
}
