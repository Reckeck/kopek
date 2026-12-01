//! The receipt amount (receipt-tax-cashback, module 1): what the receipt says when the money left the account in
//! another asset (36 USDT paid, «по чеку» 1 200 THB). An annotation on a payment, never money: legs, balances and
//! cost basis keep reading the paid amount. Data only: the valuation rule lives in `kopek-money`.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

/// The amount on the receipt and its currency (a lower-case fiat code or crypto symbol, as
/// `Leg::price_base_currency` writes it).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ReceiptAmount {
    pub amount: Amount,
    pub currency: String,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transaction::TxMeta;

    fn receipt() -> ReceiptAmount {
        ReceiptAmount {
            amount: Amount::parse("1200").unwrap(),
            currency: "thb".into(),
        }
    }

    #[test]
    fn receipt_is_not_written_when_empty() {
        let json = serde_json::to_value(TxMeta::new("lunch")).unwrap();
        assert!(json.get("receipt").is_none());
    }

    #[test]
    fn receipt_old_meta_without_the_field_opens_unchanged() {
        let mut json = serde_json::to_value(TxMeta::new("lunch")).unwrap();
        json.as_object_mut().unwrap().remove("receipt");
        let meta: TxMeta = serde_json::from_value(json).unwrap();
        assert_eq!(meta.receipt, None);
    }

    #[test]
    fn receipt_round_trips_through_json_and_messagepack() {
        let mut meta = TxMeta::new("lunch");
        meta.receipt = Some(receipt());
        let json = serde_json::to_value(&meta).unwrap();
        assert_eq!(json["receipt"]["currency"], "thb");
        assert_eq!(
            serde_json::from_value::<TxMeta>(json.clone()).unwrap(),
            meta
        );
        let packed = rmp_serde::to_vec_named(&json).unwrap();
        let unpacked: serde_json::Value = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(serde_json::from_value::<TxMeta>(unpacked).unwrap(), meta);
    }
}
