//! Operations bank notifications proposed (spec bank-push). An item waits until the user confirms or ignores
//! it; nothing is booked by itself. The inbox and the switches are this device's own (`registry::LOCAL`),
//! which card belongs to which account syncs.

use kopek_base::Amount;
use serde::{Deserialize, Serialize};

/// Days the text of an item nobody reviewed is kept, and days a reviewed item is remembered, so a
/// notification delivered again is recognised.
pub const BANK_INBOX_DAYS: i64 = 30;
/// Most items kept; the oldest reviewed ones go first.
pub const MAX_BANK_INBOX: usize = 1000;

/// Which way the money went, as the bank told it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BankMove {
    Expense,
    Income,
    Refund,
    TransferOut,
    TransferIn,
}

/// Money moved, as a notification told it. The account is not known here, only the digits that name it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankOperation {
    /// The rule that read it and the version of the bank's rules.
    pub rule: String,
    pub rules_version: u32,
    pub kind: BankMove,
    /// Always positive; `kind` says the direction.
    pub amount: Amount,
    pub currency: String,
    #[serde(default)]
    pub merchant: Option<String>,
    #[serde(default)]
    pub mask: Option<String>,
    /// What the bank said was left. A hint: it never changes a balance.
    #[serde(default)]
    pub balance: Option<Amount>,
}

/// The notification itself. Kept only while its item waits, then deleted.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankText {
    pub title: String,
    pub text: String,
    #[serde(default)]
    pub big_text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BankItemState {
    Pending,
    Booked,
    Ignored,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankInboxItem {
    /// A digest of the package, the notification's key and its time: the same delivery has the same id.
    pub id: String,
    pub bank: String,
    /// When the bank posted it, RFC 3339.
    pub posted_at: String,
    pub state: BankItemState,
    /// `None`: no rule of the bank reads the text.
    #[serde(default)]
    pub operation: Option<BankOperation>,
    #[serde(default)]
    pub text: Option<BankText>,
    /// The operation booked from the item.
    #[serde(default)]
    pub tx_id: Option<String>,
}

/// The account a card of a bank pays from. An empty `mask` is the bank's account for notifications that
/// name no card.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankCard {
    pub bank: String,
    pub mask: String,
    pub store_id: String,
}

/// What the user switched on, on this device.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct BankPushSettings {
    /// Banks whose notifications are read. Empty: the feature is off.
    #[serde(default)]
    pub banks: Vec<String>,
    /// Kopek's own «N operations to review», without amounts and names.
    #[serde(default = "on")]
    pub review_notice: bool,
}

fn on() -> bool {
    true
}

impl Default for BankPushSettings {
    fn default() -> Self {
        Self {
            banks: Vec::new(),
            review_notice: on(),
        }
    }
}
