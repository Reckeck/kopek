//! The «payment in another currency» setting of an account (card-fx D4): the currency Quick add opens in for this
//! account and the card's conversion fee that feeds the proposal of what was charged. Data only: the checks live in
//! `kopek-money::foreign_spend`, the proposal in the frontend and the loss in `kopek-money::payment_cost`.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ForeignSpend {
    /// The currency the account is paid in while travelling (a lower-case code); `None` = Quick add opens in the
    /// account's own currency.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub currency: Option<String>,
    /// The card's conversion fee in percent, 0..=100; feeds only the proposal of what is charged.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub fee_percent: Option<Amount>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;

    fn setting() -> ForeignSpend {
        ForeignSpend {
            currency: Some("thb".into()),
            fee_percent: Some(Amount::parse("1.5").unwrap()),
        }
    }

    #[test]
    fn foreign_spend_is_not_written_when_empty() {
        let store = serde_json::to_value(Store::default()).unwrap();
        assert!(store.get("foreign_spend").is_none());
        let bare = ForeignSpend {
            currency: None,
            fee_percent: None,
        };
        assert_eq!(serde_json::to_value(bare).unwrap().to_string(), "{}");
    }

    #[test]
    fn foreign_spend_old_store_without_the_field_opens_unchanged() {
        let mut store = serde_json::to_value(Store::default()).unwrap();
        store.as_object_mut().unwrap().remove("foreign_spend");
        let read: Store = serde_json::from_value(store).unwrap();
        assert_eq!(read.foreign_spend, None);
    }

    #[test]
    fn foreign_spend_round_trips_through_json_and_messagepack() {
        let store = Store {
            foreign_spend: Some(setting()),
            ..Store::default()
        };
        let json = serde_json::to_value(&store).unwrap();
        assert_eq!(json["foreign_spend"]["currency"], "thb");
        assert_eq!(
            serde_json::from_value::<Store>(json.clone()).unwrap(),
            store
        );
        let packed = rmp_serde::to_vec_named(&json).unwrap();
        let unpacked: serde_json::Value = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(serde_json::from_value::<Store>(unpacked).unwrap(), store);
    }
}
