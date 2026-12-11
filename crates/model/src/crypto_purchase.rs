//! The facts of a card purchase an operation of the crypto module may carry (card-fx).
//!
//! General on purpose: any provider that pays a shop in one currency from coins held in another
//! can fill it. Nothing here names Bybit. Every fact a source cannot tell is `None`; the field of
//! [`crate::CryptoTx`] is optional with `serde(default)`, so a vault written before it opens unchanged.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

/// Where a purchase stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum PurchaseState {
    /// Authorised: the money is held, the shop has not cleared it yet.
    Pending,
    /// Cleared by the shop.
    Cleared,
    /// Money given back by the shop; the conversion fee is not.
    Refund,
}

/// What a card purchase cost, in the currencies it went through. Its `Debug` shows the state only:
/// the shop, the city and the amounts are the owner's own business.
#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct CryptoPurchase {
    /// The shop's price, in `price_currency`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price: Option<Amount>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price_currency: Option<String>,
    /// The price at the card network's rate, in `charged_currency`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub network_amount: Option<Amount>,
    /// The card's own fee, in `charged_currency`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub fee: Option<Amount>,
    /// The total taken from the account's balance, in `charged_currency`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub charged: Option<Amount>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub charged_currency: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub shop: Option<String>,
    /// ISO country of the shop.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub country: Option<String>,
    /// City of the shop, as the card network states it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub city: Option<String>,
    /// Merchant category code.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub mcc: Option<String>,
    /// Reward points the purchase earned.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub points: Option<Amount>,
    pub state: PurchaseState,
}

impl std::fmt::Debug for CryptoPurchase {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("CryptoPurchase")
            .field("state", &self.state)
            .finish_non_exhaustive()
    }
}

/// What the user says about an outgoing move of the module that paid a shop (card-fx D18): the price, its currency and
/// the shop. Kept on [`crate::CryptoOverride`], so a refetch of the event keeps it.
#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct AttachedPurchase {
    /// The shop's price, positive, in `price_currency`.
    pub price: Amount,
    pub price_currency: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub shop: Option<String>,
}

impl std::fmt::Debug for AttachedPurchase {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("AttachedPurchase")
            .finish_non_exhaustive()
    }
}

impl CryptoPurchase {
    /// Every amount the purchase states.
    pub fn amounts(&self) -> [Option<Amount>; 5] {
        [
            self.price,
            self.network_amount,
            self.fee,
            self.charged,
            self.points,
        ]
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Chain, CryptoTx, CryptoTxKind, TrackingRef};

    fn event(purchase: Option<CryptoPurchase>) -> CryptoTx {
        CryptoTx {
            id: "card:L-1".into(),
            chain: Chain::Fiat,
            account_id: "acc-1".into(),
            time: "2026-11-10T10:00:00Z".into(),
            block: None,
            from: String::new(),
            to: String::new(),
            legs: Vec::new(),
            gas: None,
            protocol: None,
            method: None,
            kind: CryptoTxKind::Transfer,
            raw: None,
            purchase,
            tracking: TrackingRef::ExchangeHistory {
                exchange: "bybit".into(),
                exec_id: "card:L-1".into(),
            },
        }
    }

    fn purchase() -> CryptoPurchase {
        CryptoPurchase {
            price: Some(Amount::parse("56").unwrap()),
            price_currency: Some("THB".into()),
            network_amount: Some(Amount::parse("1.57").unwrap()),
            fee: Some(Amount::parse("0.03").unwrap()),
            charged: Some(Amount::parse("1.60").unwrap()),
            charged_currency: Some("USD".into()),
            shop: Some("Invented Cafe".into()),
            country: None,
            city: None,
            mcc: None,
            points: None,
            state: PurchaseState::Cleared,
        }
    }

    #[test]
    fn an_event_written_before_the_purchase_field_still_reads() {
        let mut json = serde_json::to_value(event(None)).unwrap();
        assert!(json.as_object().unwrap().get("purchase").is_none());
        json.as_object_mut().unwrap().remove("purchase");
        let read: CryptoTx = serde_json::from_value(json.clone()).unwrap();
        assert_eq!(read.purchase, None);
        let packed = rmp_serde::to_vec_named(&json).unwrap();
        let unpacked: serde_json::Value = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(
            serde_json::from_value::<CryptoTx>(unpacked)
                .unwrap()
                .purchase,
            None
        );
    }

    #[test]
    fn a_purchase_round_trips_through_json_and_messagepack() {
        let tx = event(Some(purchase()));
        let json = serde_json::to_value(&tx).unwrap();
        assert_eq!(json["purchase"]["state"], "cleared");
        assert!(json["purchase"].get("points").is_none());
        assert_eq!(serde_json::from_value::<CryptoTx>(json).unwrap(), tx);
        let packed = rmp_serde::to_vec_named(&tx).unwrap();
        assert_eq!(rmp_serde::from_slice::<CryptoTx>(&packed).unwrap(), tx);
    }
}
