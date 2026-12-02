//! The tax an income had withheld before it arrived (receipt-tax-cashback, module 4, D16): salary before and after
//! НДФЛ, a dividend with its withholding. An annotation on an income, never money: the booked amount stays what
//! **arrived** (net). Gross, rate and the report lines are derived (`kopek-money::withheld`,
//! `kopek-reports::taxes::paid`).

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

/// What was withheld. The report keeps the kinds on their own lines.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum WithheldKind {
    IncomeTax,
    DividendTax,
    Other,
}

/// The tax withheld from one income, in the income's asset.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Withheld {
    pub amount: Amount,
    pub kind: WithheldKind,
    /// Whole percent of the gross, kept only when the user typed a percent (so the form can show it back).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub rate: Option<Amount>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::taxes::TxTax;
    use crate::transaction::TxMeta;

    fn salary_tax() -> Withheld {
        Withheld {
            amount: Amount::parse("13000").unwrap(),
            kind: WithheldKind::IncomeTax,
            rate: Some(Amount::parse("13").unwrap()),
        }
    }

    #[test]
    fn taxes_withheld_is_not_written_when_absent() {
        assert_eq!(serde_json::to_string(&TxTax::default()).unwrap(), "{}");
    }

    #[test]
    fn taxes_withheld_old_tax_without_the_field_opens_unchanged() {
        let tax: TxTax = serde_json::from_str(r#"{"business":true}"#).unwrap();
        assert!(tax.withheld.is_none());
        assert_eq!(tax.business, Some(true));
    }

    #[test]
    fn taxes_withheld_round_trips_through_json_and_messagepack() {
        let mut meta = TxMeta::new("salary");
        meta.tax = Some(TxTax {
            withheld: Some(salary_tax()),
            ..TxTax::default()
        });
        let json = serde_json::to_value(&meta).unwrap();
        assert_eq!(json["tax"]["withheld"]["kind"], "income_tax");
        assert_eq!(
            serde_json::from_value::<TxMeta>(json.clone()).unwrap(),
            meta
        );
        let packed = rmp_serde::to_vec_named(&json).unwrap();
        let unpacked: serde_json::Value = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(serde_json::from_value::<TxMeta>(unpacked).unwrap(), meta);
    }

    #[test]
    fn taxes_withheld_rate_is_skipped_when_the_user_typed_an_amount() {
        let mut line = salary_tax();
        line.rate = None;
        let json = serde_json::to_value(&line).unwrap();
        assert!(json.get("rate").is_none());
    }
}
