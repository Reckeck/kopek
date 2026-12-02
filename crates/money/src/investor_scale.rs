//! The НДФЛ scale of the п.6 ст.210 НК РФ bases (п.1.1 ст.224): 13 % while the year's sum of those bases is at most
//! 2 400 000 ₽, 15 % on the excess. Deposit interest and the crypto gain are such bases; the caller passes what the
//! earlier bases of the year already took.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

pub const SCALE_THRESHOLD: u32 = 2_400_000;
pub const SCALE_LOW_PCT: u32 = 13;
pub const SCALE_HIGH_PCT: u32 = 15;

/// One base taxed by the scale: the parts at 13 % and at 15 % and the exact tax of each; only the total is rounded
/// (п.6 ст.52 НК РФ: the whole tax to roubles, half up).
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ScaleTax {
    pub base_low: Amount,
    pub base_high: Amount,
    pub tax_low: Amount,
    pub tax_high: Amount,
}

impl ScaleTax {
    pub fn total(&self) -> Amount {
        (self.tax_low + self.tax_high).round_tax()
    }
}

/// The tax of `base` (≥ 0 is taxed, a loss is not) when `earlier` of the year's п.6 bases is already counted.
pub fn scale_tax(earlier: Amount, base: Amount) -> ScaleTax {
    let base = base.max(Amount::ZERO);
    let room = (Amount::from(SCALE_THRESHOLD) - earlier.max(Amount::ZERO)).max(Amount::ZERO);
    let base_low = base.min(room);
    let base_high = base - base_low;
    let pct = |rate: u32, part: Amount| part * Amount::from(rate) / Amount::from(100);
    ScaleTax {
        base_low,
        base_high,
        tax_low: pct(SCALE_LOW_PCT, base_low),
        tax_high: pct(SCALE_HIGH_PCT, base_high),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scale_tax_is_13_percent_up_to_the_threshold() {
        assert_eq!(
            scale_tax(Amount::ZERO, Amount::from(2_000_000)).total(),
            Amount::from(260_000)
        );
    }

    #[test]
    fn scale_tax_takes_15_percent_of_the_excess() {
        let tax = scale_tax(Amount::ZERO, Amount::from(3_000_000));
        assert_eq!(
            (tax.tax_low, tax.tax_high),
            (Amount::from(312_000), Amount::from(90_000))
        );
        assert_eq!(tax.total(), Amount::from(402_000));
    }

    #[test]
    fn scale_tax_shares_the_threshold_with_the_earlier_bases() {
        let tax = scale_tax(Amount::from(1_000_000), Amount::from(2_000_000));
        assert_eq!(
            (tax.base_low, tax.base_high),
            (Amount::from(1_400_000), Amount::from(600_000))
        );
        assert_eq!(tax.total(), Amount::from(272_000));
        let above = scale_tax(Amount::from(2_500_000), Amount::from(100_000));
        assert_eq!(above.total(), Amount::from(15_000));
    }

    #[test]
    fn scale_tax_rounds_the_total_once_not_each_part() {
        let tax = scale_tax(Amount::from(2_399_950), Amount::from(60));
        assert_eq!(
            (tax.tax_low, tax.tax_high),
            (Amount::parse("6.5").unwrap(), Amount::parse("1.5").unwrap())
        );
        assert_eq!(tax.total(), Amount::from(8), "6.5 + 1.5, not 7 + 2");
    }

    #[test]
    fn scale_tax_of_a_loss_is_zero() {
        assert_eq!(
            scale_tax(Amount::ZERO, Amount::parse("-5").unwrap()),
            ScaleTax::default()
        );
    }
}
