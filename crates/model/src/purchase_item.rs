//! What was bought (purchase-items W1.1): the price tags of a payment, one line each, in the price currency (the
//! receipt's when the payment carries one, else the paid asset). An annotation like the receipt: the lines never move
//! money and never change a budget. Data only: the rules live in `kopek-money::purchase_items`.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

/// One line of a purchase: an optional name, what the line cost in all and, when picked, its product.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct PurchaseItem {
    /// What it is («Рис 5 кг»); empty for a bare price tag.
    #[serde(default)]
    pub title: String,
    /// The sum of the line in the price currency.
    pub price: Amount,
    /// How many of it, when the user said so.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub quantity: Option<Amount>,
    /// The product of the directory this line is (purchase-items W2.1); the title stays as typed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub product_id: Option<String>,
    /// What came off this line (item-discount): an amount in the price currency, at most the price. The line paid
    /// `price - discount`; none for a line without a discount.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub discount: Option<Amount>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::receipt::ReceiptAmount;
    use crate::transaction::TxMeta;

    fn tag(title: &str, price: &str) -> PurchaseItem {
        PurchaseItem {
            title: title.into(),
            price: Amount::parse(price).unwrap(),
            quantity: None,
            product_id: None,
            discount: None,
        }
    }

    #[test]
    fn a_line_discount_round_trips_and_an_old_line_reads_without_one() {
        let line = PurchaseItem {
            discount: Some(Amount::parse("50").unwrap()),
            ..tag("Rice", "800")
        };
        let json = serde_json::to_value(&line).unwrap();
        assert_eq!(json["discount"], "50");
        assert_eq!(serde_json::from_value::<PurchaseItem>(json).unwrap(), line);
        let packed = rmp_serde::to_vec_named(&line).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<PurchaseItem>(&packed).unwrap(),
            line
        );
        let plain = serde_json::to_value(tag("Rice", "800")).unwrap();
        assert!(plain.get("discount").is_none());
        let old = rmp_serde::to_vec_named(&tag("Rice", "800")).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<PurchaseItem>(&old)
                .unwrap()
                .discount,
            None
        );
    }

    #[test]
    fn a_receipt_discount_round_trips_and_is_not_written_when_absent() {
        let plain = serde_json::to_value(TxMeta::new("lunch")).unwrap();
        assert!(plain.get("items_discount").is_none());
        let mut meta = TxMeta::new("market");
        meta.items = vec![tag("Rice", "800")];
        meta.items_discount = Some(Amount::parse("80").unwrap());
        let json = serde_json::to_value(&meta).unwrap();
        assert_eq!(json["items_discount"], "80");
        assert_eq!(serde_json::from_value::<TxMeta>(json).unwrap(), meta);
        let packed = rmp_serde::to_vec_named(&meta).unwrap();
        assert_eq!(rmp_serde::from_slice::<TxMeta>(&packed).unwrap(), meta);
    }

    #[test]
    fn items_are_not_written_when_empty_and_old_meta_reads_none() {
        let json = serde_json::to_value(TxMeta::new("lunch")).unwrap();
        assert!(json.get("items").is_none());
        let meta: TxMeta = serde_json::from_value(json).unwrap();
        assert!(meta.items.is_empty());
    }

    #[test]
    fn a_bare_price_tag_reads_without_a_title_or_a_quantity() {
        let line: PurchaseItem =
            serde_json::from_value(serde_json::json!({ "price": "800" })).unwrap();
        assert_eq!(line, tag("", "800"));
        let written = serde_json::to_value(&line).unwrap();
        assert!(written.get("quantity").is_none());
        assert!(written.get("product_id").is_none());
    }

    #[test]
    fn a_product_link_round_trips_through_json_and_messagepack() {
        let line = PurchaseItem {
            product_id: Some("p1".into()),
            ..tag("Rice", "800")
        };
        let json = serde_json::to_value(&line).unwrap();
        assert_eq!(json["product_id"], "p1");
        assert_eq!(serde_json::from_value::<PurchaseItem>(json).unwrap(), line);
        let packed = rmp_serde::to_vec_named(&line).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<PurchaseItem>(&packed).unwrap(),
            line
        );
        let old = rmp_serde::to_vec_named(&tag("Rice", "800")).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<PurchaseItem>(&old)
                .unwrap()
                .product_id,
            None
        );
    }

    #[test]
    fn items_round_trip_through_json_and_messagepack() {
        let mut meta = TxMeta::new("market");
        meta.receipt = Some(ReceiptAmount {
            amount: Amount::parse("1200").unwrap(),
            currency: "thb".into(),
            estimated: false,
        });
        meta.items = vec![
            tag("Rice", "800"),
            PurchaseItem {
                quantity: Some(Amount::parse("2").unwrap()),
                ..tag("", "400")
            },
        ];
        let json = serde_json::to_value(&meta).unwrap();
        assert_eq!(json["items"][0]["title"], "Rice");
        assert_eq!(
            serde_json::from_value::<TxMeta>(json.clone()).unwrap(),
            meta
        );
        let packed = rmp_serde::to_vec_named(&meta).unwrap();
        assert_eq!(rmp_serde::from_slice::<TxMeta>(&packed).unwrap(), meta);
        let packed_old = rmp_serde::to_vec_named(&TxMeta::new("old")).unwrap();
        assert!(
            rmp_serde::from_slice::<TxMeta>(&packed_old)
                .unwrap()
                .items
                .is_empty()
        );
    }
}
