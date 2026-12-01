//! A tax on a purchase (receipt-tax-cashback, module 3, D13): VAT, sales tax or a service charge that the receipt
//! shows, as an amount or a percent, inside the price or added on top. An annotation on a payment, never money: the
//! paid amount and the category stay as they are. Data only: the percent → amount rule lives in
//! `kopek-money::purchase_tax`, the report in `kopek-reports::taxes::paid`.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

/// What the receipt line is. A service charge is not a tax by law, so the report keeps it on its own line.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum PurchaseTaxKind {
    Vat,
    SalesTax,
    ServiceCharge,
    Other,
}

/// Whether the price on the receipt already contains the tax or the tax is added to it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum TaxBasis {
    Included,
    OnTop,
}

/// One tax line of a purchase. `amount` is always stored (editable); `percent` is kept only to show and recompute.
/// The currency is the receipt's when `TxMeta.receipt` is set, else the paid asset.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct PurchaseTax {
    pub kind: PurchaseTaxKind,
    /// What the receipt calls it («НДС 20 %», «Service charge»); may be empty.
    #[serde(default)]
    pub label: String,
    /// Whole percent (`7` is 7 %) when the user entered one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub percent: Option<Amount>,
    pub amount: Amount,
    pub basis: TaxBasis,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::taxes::TxTax;
    use crate::transaction::TxMeta;

    fn vat() -> PurchaseTax {
        PurchaseTax {
            kind: PurchaseTaxKind::Vat,
            label: "VAT".into(),
            percent: Some(Amount::parse("7").unwrap()),
            amount: Amount::parse("2.34").unwrap(),
            basis: TaxBasis::Included,
        }
    }

    #[test]
    fn taxes_purchase_is_not_written_when_empty() {
        assert_eq!(serde_json::to_string(&TxTax::default()).unwrap(), "{}");
    }

    #[test]
    fn taxes_purchase_old_tax_without_the_field_opens_unchanged() {
        let tax: TxTax = serde_json::from_str(r#"{"business":true}"#).unwrap();
        assert!(tax.purchase.is_empty());
        assert_eq!(tax.business, Some(true));
    }

    #[test]
    fn taxes_purchase_round_trips_through_json_and_messagepack() {
        let mut meta = TxMeta::new("lunch");
        meta.tax = Some(TxTax {
            purchase: vec![vat()],
            ..TxTax::default()
        });
        let json = serde_json::to_value(&meta).unwrap();
        assert_eq!(json["tax"]["purchase"][0]["kind"], "vat");
        assert_eq!(json["tax"]["purchase"][0]["basis"], "included");
        assert_eq!(
            serde_json::from_value::<TxMeta>(json.clone()).unwrap(),
            meta
        );
        let packed = rmp_serde::to_vec_named(&json).unwrap();
        let unpacked: serde_json::Value = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(serde_json::from_value::<TxMeta>(unpacked).unwrap(), meta);
    }

    #[test]
    fn taxes_purchase_percent_is_skipped_when_the_user_typed_an_amount() {
        let mut line = vat();
        line.percent = None;
        let json = serde_json::to_value(&line).unwrap();
        assert!(json.get("percent").is_none());
    }
}
