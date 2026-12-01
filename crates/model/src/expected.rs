//! Planned and in-transit money (redesign v3.4, ADR 06): a transfer, an income, a refund or a deposit closing that is
//! promised but not booked yet. It lives in its own collection `VaultDoc.expected`; arrival books an ordinary
//! operation and links it (`settled_tx_id`). Data only: the commands live in `kopek-usecases`.

use serde::{Deserialize, Serialize};

use crate::store::AssetRef;
use crate::transaction::AccountRef;
use kopek_base::Amount;

/// What is expected.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum ExpectedKind {
    /// Between own accounts, or from a person to the user.
    Transfer,
    Income,
    Refund,
    /// The money of a deposit being closed, on its way to an account.
    DepositClose,
}

/// Where the item is in its life: Запланировано → В пути → Пришло (+ Отменено). «Просрочено» is derived
/// ([`ExpectedItem::overdue`]), never stored.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum ExpectedState {
    #[default]
    Planned,
    InTransit,
    Arrived,
    Cancelled,
}

impl ExpectedState {
    /// Planned or in transit: still waited for.
    pub fn open(self) -> bool {
        matches!(self, Self::Planned | Self::InTransit)
    }
}

/// The record that made the item, when a rule did (v34-q3: a rule-made transfer reserves by default).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum ExpectedSource {
    Automation { id: String },
    Distribution { income_id: String, part: u32 },
    Deposit { store_id: String },
}

/// One planned or in-transit item (ADR 06).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ExpectedItem {
    pub id: String,
    pub kind: ExpectedKind,
    /// Where the money comes from: an own store (own money, it stays in capital while in transit, v34-q2), a contact,
    /// or `None` (outside money, counted nowhere until it arrives).
    #[serde(default)]
    pub from: Option<AccountRef>,
    /// The own store the money arrives on.
    pub to_store_id: String,
    pub asset: AssetRef,
    pub amount: Amount,
    /// The window it is due in, plain dates `YYYY-MM-DD`, both inclusive.
    pub earliest: String,
    pub latest: String,
    #[serde(default)]
    pub state: ExpectedState,
    /// Keep the amount out of «Можно потратить» while it is open.
    #[serde(default)]
    pub reserve: bool,
    /// The operation it became on arrival.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub settled_tx_id: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub source: Option<ExpectedSource>,
    /// The purchase whose cashback this is while it is only expected (receipt-tax-cashback D8); the same link as
    /// `TxMeta.cashback_for`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub purchase_tx_id: Option<String>,
    #[serde(default)]
    pub note: String,
    pub created_at: String,
}

impl ExpectedItem {
    /// Own money: it comes from one of the user's stores.
    pub fn own_money(&self) -> bool {
        matches!(self.from, Some(AccountRef::Store(_)))
    }

    /// Still open after its last day (`today` is `YYYY-MM-DD`): «Просрочено».
    pub fn overdue(&self, today: &str) -> bool {
        self.state.open() && self.latest.as_str() < today
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item() -> ExpectedItem {
        ExpectedItem {
            id: "exp-1".into(),
            kind: ExpectedKind::DepositClose,
            from: Some(AccountRef::Store("deposit".into())),
            to_store_id: "card".into(),
            asset: AssetRef::default(),
            amount: Amount::parse("100000").unwrap(),
            earliest: "2026-12-02".into(),
            latest: "2026-12-05".into(),
            state: ExpectedState::InTransit,
            reserve: false,
            settled_tx_id: None,
            source: Some(ExpectedSource::Deposit {
                store_id: "deposit".into(),
            }),
            purchase_tx_id: None,
            note: String::new(),
            created_at: "2026-12-01T10:00:00Z".into(),
        }
    }

    #[test]
    fn expected_overdue_is_derived_from_the_last_day_and_an_open_state() {
        let open = item();
        assert!(
            !open.overdue("2026-12-05"),
            "the last day itself is not late"
        );
        assert!(open.overdue("2026-12-06"));
        let arrived = ExpectedItem {
            state: ExpectedState::Arrived,
            ..item()
        };
        assert!(
            !arrived.overdue("2026-12-30"),
            "an arrived item is never late"
        );
    }

    #[test]
    fn expected_own_money_comes_from_an_own_store_only() {
        assert!(item().own_money());
        let outside = ExpectedItem {
            from: Some(AccountRef::Contact {
                contact_id: "oleg".into(),
                account_id: None,
            }),
            ..item()
        };
        assert!(!outside.own_money());
        assert!(
            !ExpectedItem {
                from: None,
                ..item()
            }
            .own_money()
        );
    }

    #[test]
    fn expected_round_trips_in_json_and_messagepack_and_defaults_the_optional_fields() {
        let json = serde_json::to_value(item()).unwrap();
        assert_eq!(json["state"], serde_json::json!("in_transit"));
        assert_eq!(
            serde_json::from_value::<ExpectedItem>(json.clone()).unwrap(),
            item()
        );
        let packed = rmp_serde::to_vec_named(&item()).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<ExpectedItem>(&packed).unwrap(),
            item()
        );

        let mut bare = json;
        for field in [
            "from",
            "state",
            "reserve",
            "settled_tx_id",
            "source",
            "note",
        ] {
            bare.as_object_mut().unwrap().remove(field);
        }
        let read: ExpectedItem = serde_json::from_value(bare).unwrap();
        assert_eq!(read.state, ExpectedState::Planned);
        assert!(read.from.is_none() && read.source.is_none() && !read.reserve);
    }
}
