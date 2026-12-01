//! Cashback (receipt-tax-cashback, module 2): the DTOs of the card rule, the proposal, the booking of an accrual
//! linked to its purchase, and what a purchase's card shows.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::{AssetRef, CashbackRule, ExpectedItem, Transaction};

use crate::{ExpectedView, TransactionInput};

/// A purchase to propose the cashback for: the account it is paid from, what it costs and what it is for.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProposeCashbackInput {
    pub store_id: String,
    pub asset: AssetRef,
    pub amount: Amount,
    #[serde(default)]
    pub categories: Vec<String>,
    /// RFC3339; none = now.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub timestamp: Option<String>,
    /// The purchase being edited: its own cashback does not use up the month's cap.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub editing_tx_id: Option<String>,
}

/// Set (`Some`) or remove (`None`) the cashback rule of an account.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SetCashbackRuleInput {
    pub store_id: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub rule: Option<CashbackRule>,
}

/// The cashback line of a purchase as the user confirmed it: arrived now, or expected in a window.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CashbackBooking {
    pub amount: Amount,
    pub asset: AssetRef,
    /// The account it arrives on.
    pub store_id: String,
    /// «Уже пришёл»: book the income now; otherwise an expected item waits for it.
    pub arrived: bool,
    /// The window an expected accrual is due in (`YYYY-MM-DD`); none = the card rule's delay ± 5 days.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub earliest: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub latest: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BookCashbackInput {
    pub purchase_id: String,
    pub booking: CashbackBooking,
}

/// A purchase with the cashback line of the same Quick add save: both are written, or none.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AddPurchaseWithCashbackInput {
    pub transaction: TransactionInput,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub cashback: Option<CashbackBooking>,
}

/// What a booking wrote, for the undo: the income or the expected item, and whether the purchase was made with it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CashbackBooked {
    pub purchase_id: String,
    /// The purchase was saved by the same action: an undo removes it too.
    pub purchase_created: bool,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub transaction: Option<Transaction>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub expected: Option<ExpectedItem>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PurchaseWithCashback {
    pub purchase: Transaction,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub booked: Option<CashbackBooked>,
}

/// One arrived accrual of a purchase and what it is worth in the report currency at its own day.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CashbackIncome {
    pub tx_id: String,
    pub amount: Amount,
    pub asset: AssetRef,
    /// `None` without a rate.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub value: Option<Amount>,
}

/// The cashback of one purchase for its card and list row: both numbers, spent and net.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PurchaseCashbackView {
    pub tx_id: String,
    /// The currency of `spent`, `back` and `net` (the base currency).
    pub currency: String,
    /// What the purchase is worth (the receipt amount when it is in `currency`).
    pub spent: Amount,
    /// The arrived cashback in `currency`.
    pub back: Amount,
    /// `spent − back`, never below zero: what budgets count.
    pub net: Amount,
    pub confirmed: Vec<CashbackIncome>,
    pub expected: Vec<ExpectedView>,
}
