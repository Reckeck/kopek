//! The cashback rule of a card or account (receipt-tax-cashback, module 2, D6): how much of a purchase comes back,
//! with the caps and where it is paid. Data only: the proposal lives in `kopek-money::cashback`; the accrual itself
//! is an ordinary income linked to the purchase by `TxMeta.cashback_for`.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

use crate::store::AssetRef;

/// The minimal rule: tiered rates, rotating categories and merchant lists are out of scope.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct CashbackRule {
    /// Percent of the paid amount, 0..=100.
    pub percent: Amount,
    /// The most one purchase earns, in the card's paid asset (before conversion).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub per_operation_cap: Option<Amount>,
    /// The most a calendar month of purchases earns, in the card's paid asset.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub per_month_cap: Option<Amount>,
    /// A purchase under this earns nothing, in the paid asset.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub min_purchase: Option<Amount>,
    /// Category keys that earn nothing; a parent excludes its subcategories.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(feature = "ts", ts(as = "Option<Vec<String>>", optional))]
    pub excluded_categories: Vec<String>,
    /// The asset the cashback is paid in; `None` = the purchase's own asset.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub pay_asset: Option<AssetRef>,
    /// The account it is paid to; `None` = the card of the purchase.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub pay_store_id: Option<String>,
    /// Days after the purchase the accrual is expected; 0 = it is not waited for.
    #[serde(default, skip_serializing_if = "is_zero")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u32>", optional))]
    pub delay_days: u32,
}

/// Which cap cut a proposal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum CashbackCap {
    PerOperation,
    PerMonth,
}

/// The days an accrual is expected in, plain dates `YYYY-MM-DD`, both inclusive.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct CashbackWindow {
    pub earliest: String,
    pub latest: String,
}

/// What a rule proposes for one purchase (D7); computed, never stored. The user edits it per operation, 0 allowed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct CashbackProposal {
    /// The cashback in the purchase's own asset, after the caps.
    pub amount_in_paid_asset: Amount,
    /// The cashback in `asset` (converted when the rule pays in another asset).
    pub amount: Amount,
    pub asset: AssetRef,
    /// The account it is paid to.
    pub store_id: String,
    /// When the accrual is expected; `None` when the rule does not wait for it (`delay_days = 0`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub expected_window: Option<CashbackWindow>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub capped_by: Option<CashbackCap>,
    /// The pay asset has no rate for that day: the amount is shown in the paid asset instead.
    #[serde(default)]
    pub no_rate: bool,
}

fn is_zero(value: &u32) -> bool {
    *value == 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::expected::ExpectedItem;
    use crate::store::Store;
    use crate::transaction::TxMeta;

    fn rule() -> CashbackRule {
        CashbackRule {
            percent: Amount::parse("3").unwrap(),
            per_operation_cap: Some(Amount::parse("5").unwrap()),
            per_month_cap: None,
            min_purchase: None,
            excluded_categories: vec!["rent".into()],
            pay_asset: None,
            pay_store_id: Some("bonus".into()),
            delay_days: 30,
        }
    }

    #[test]
    fn cashback_new_fields_are_not_written_when_empty() {
        let meta = serde_json::to_value(TxMeta::new("lunch")).unwrap();
        assert!(meta.get("cashback_for").is_none());
        let store = serde_json::to_value(Store::default()).unwrap();
        assert!(store.get("cashback").is_none());
        let bare = CashbackRule {
            percent: Amount::parse("1").unwrap(),
            per_operation_cap: None,
            per_month_cap: None,
            min_purchase: None,
            excluded_categories: Vec::new(),
            pay_asset: None,
            pay_store_id: None,
            delay_days: 0,
        };
        let json = serde_json::to_value(&bare).unwrap();
        assert_eq!(
            json.as_object().unwrap().len(),
            1,
            "only the percent: {json}"
        );
    }

    #[test]
    fn cashback_old_records_without_the_fields_open_unchanged() {
        let mut store = serde_json::to_value(Store::default()).unwrap();
        store.as_object_mut().unwrap().remove("cashback");
        let read: Store = serde_json::from_value(store).unwrap();
        assert_eq!(read.cashback, None);
        let mut meta = serde_json::to_value(TxMeta::new("lunch")).unwrap();
        meta.as_object_mut().unwrap().remove("cashback_for");
        assert_eq!(
            serde_json::from_value::<TxMeta>(meta).unwrap().cashback_for,
            None
        );
    }

    #[test]
    fn cashback_rule_round_trips_through_json_and_messagepack() {
        let store = Store {
            cashback: Some(rule()),
            ..Store::default()
        };
        let json = serde_json::to_value(&store).unwrap();
        assert_eq!(json["cashback"]["delay_days"], 30);
        assert_eq!(
            serde_json::from_value::<Store>(json.clone()).unwrap(),
            store
        );
        let packed = rmp_serde::to_vec_named(&json).unwrap();
        let unpacked: serde_json::Value = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(serde_json::from_value::<Store>(unpacked).unwrap(), store);
    }

    #[test]
    fn cashback_link_round_trips_on_a_meta_and_an_expected_item() {
        let mut meta = TxMeta::new("cashback");
        meta.cashback_for = Some("purchase-1".into());
        let json = serde_json::to_value(&meta).unwrap();
        assert_eq!(json["cashback_for"], "purchase-1");
        assert_eq!(serde_json::from_value::<TxMeta>(json).unwrap(), meta);

        let mut item = serde_json::json!({
            "id": "exp", "kind": "income", "to_store_id": "card",
            "asset": serde_json::to_value(crate::store::AssetRef::default()).unwrap(),
            "amount": "1", "earliest": "2026-12-01", "latest": "2026-12-02",
            "created_at": "2026-12-01T10:00:00Z"
        });
        let old: ExpectedItem = serde_json::from_value(item.clone()).unwrap();
        assert_eq!(old.purchase_tx_id, None);
        item["purchase_tx_id"] = "purchase-1".into();
        let linked: ExpectedItem = serde_json::from_value(item).unwrap();
        assert_eq!(linked.purchase_tx_id.as_deref(), Some("purchase-1"));
        let back = serde_json::to_value(&linked).unwrap();
        assert_eq!(back["purchase_tx_id"], "purchase-1");
        assert!(
            serde_json::to_value(&old)
                .unwrap()
                .get("purchase_tx_id")
                .is_none()
        );
    }
}
