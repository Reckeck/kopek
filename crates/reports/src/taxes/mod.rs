//! Tax estimates (redesign v3.5, ADR 07, decision 7): pure functions of the year's values and the operations, never
//! stored. The amounts are in the tax currency; the caller converts and sorts the operations.

pub mod crypto;
pub mod crypto_files;
pub mod export;
pub mod files;
pub mod npd;
pub mod paid;
pub mod personal;
pub mod reserve;
pub mod usn_expense;
pub mod usn_income;

use kopek_base::Amount;

/// `rate` percent of `base` as a tax amount: whole roubles, half up (п.6 ст.52 НК РФ). The one home of the rule for
/// the УСН, НПД and contribution estimates.
pub(crate) fn tax_percent(rate: Amount, base: Amount) -> Amount {
    (base * rate / Amount::from(100)).round_tax()
}
