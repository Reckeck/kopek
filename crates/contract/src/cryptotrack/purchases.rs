//! IPC types of the card purchases of the crypto module (card-fx D12-D20): what a row and the card of an operation
//! tell about the purchase it is, the attaching of a purchase by the user, and the rows a drill-down lists.
//!
//! The rules are `kopek_money::crypto_attach` and `kopek_money::crypto_purchases`; the commands are in
//! `crates/app/src/commands/cryptotrack/purchases.rs`.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::{AttachedPurchase, PurchaseState};
use kopek_money::crypto_purchases::Counted;
use kopek_money::payment_cost::PaymentCost;

/// What a row of the operations list says about a purchase.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoOpPurchase {
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub shop: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price: Option<Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price_currency: Option<String>,
    pub state: PurchaseState,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub city: Option<String>,
    /// The row's categories were guessed (the shop's last one, the MCC), not given by the user.
    pub categories_guessed: bool,
    /// The user attached the purchase, or corrected the one the source described: it can be taken off.
    #[serde(default)]
    pub attached: bool,
}

/// Where a fact of the purchase comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum PurchaseSource {
    /// What the source (the exchange) reported.
    Source,
    /// What the user attached.
    User,
}

/// The whole purchase an operation is, on its card.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoPurchaseDetail {
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price: Option<Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price_currency: Option<String>,
    /// The price and its currency come from the source or from the user.
    pub price_source: PurchaseSource,
    /// The price at the card network's rate, in `charged_currency`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub network_amount: Option<Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub fee: Option<Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub charged: Option<Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub charged_currency: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub shop: Option<String>,
    pub shop_source: PurchaseSource,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub country: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub city: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub mcc: Option<String>,
    /// Reward points: a number, outside every sum.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub points: Option<Amount>,
    pub state: PurchaseState,
    /// What it cost in the end; `None` when the purchase is not counted or has no price in another currency.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub cost: Option<PaymentCost>,
    /// The categories the budget uses for it.
    pub categories: Vec<String>,
    pub categories_guessed: bool,
    /// Whether the budget counts it, or why not.
    pub counted: Counted,
}

/// Attach a purchase to an outgoing move of the module, or take it off (`null`). The event is never edited.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoSetPurchaseInput {
    pub event_id: String,
    #[serde(default)]
    pub purchase: Option<AttachedPurchase>,
}

/// The card purchases a budget category or a report row counts, for a drill-down. Days are `YYYY-MM-DD` of the
/// vault's zone, both inclusive.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ListCardPurchasesInput {
    pub from: String,
    pub to: String,
    /// A category key; its subcategories count with it, as in the budget. Empty string: purchases without one.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub category: Option<String>,
    /// A wallet, with its sub-accounts.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub store_id: Option<String>,
    /// Only these events (the ids a budget row lists).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub ids: Option<Vec<String>>,
}

/// One purchase of a drill-down.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CardPurchaseRow {
    /// The id of the operation of the module: a tap opens it.
    pub event_id: String,
    /// RFC3339 UTC.
    pub time: String,
    /// The day in the vault's zone, `YYYY-MM-DD`.
    pub day: String,
    pub store_id: String,
    pub store_name: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub shop: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub city: Option<String>,
    pub categories: Vec<String>,
    pub categories_guessed: bool,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price: Option<Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price_currency: Option<String>,
    /// What the budget counts for it, in `currency`: negative for a refund, net of cashback, by the same valuation as
    /// the budget's flows. `None` when a coin or a currency has no rate.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub value: Option<Amount>,
    /// The budget currency `value` is in.
    pub currency: String,
    /// The same value in the base currency, by the same rates: what a list's day sums and result head add up.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub value_base: Option<Amount>,
    pub refund: bool,
    pub state: PurchaseState,
}

/// A card purchase among the rows of a page of the journal (purchases-journal J1): `at` is its place among the page's
/// rows, the vault's operations (`TxPage::items`) and the purchases together, newest first.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PagePurchase {
    pub at: u32,
    pub row: CardPurchaseRow,
}
