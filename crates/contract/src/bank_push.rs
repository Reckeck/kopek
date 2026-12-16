//! Bank notifications (spec bank-push): the state of the access, the switches and the inbox.

use kopek_model::{BankCard, BankInboxItem, BankRule, BankRuleDraft, BankText, Transaction};
use serde::{Deserialize, Serialize};

use crate::TransactionInput;

/// An app whose notifications can be read: a built-in bank or one the user added.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BankPushBank {
    pub id: String,
    pub name: String,
    pub on: bool,
    /// Whether there are rules for it; without them its notifications come as texts.
    pub reads: bool,
    /// The user added it and can remove it.
    pub own: bool,
    /// The user's rules, as they are tried.
    pub rules: Vec<BankRule>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BankPushState {
    /// Only Android gives an app access to notifications.
    pub supported: bool,
    /// The user gave the access in the system settings.
    pub granted: bool,
    /// The system keeps the listener running.
    pub connected: bool,
    /// Notifications waiting outside the vault.
    pub waiting: u32,
    /// Notifications lost since the last collection.
    pub dropped: u32,
    /// When the last one was captured, RFC 3339; `None` when nothing was yet.
    pub last_capture: Option<String>,
    pub banks: Vec<BankPushBank>,
    pub review_notice: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SetBankPushInput {
    /// Ids of the banks to read; none switches the feature off.
    pub banks: Vec<String>,
    pub review_notice: bool,
}

/// What a collection brought.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CollectBankPushOutput {
    /// New items that wait for review, texts without an operation included.
    pub added: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BankInboxEntry {
    pub item: BankInboxItem,
    pub bank_name: String,
    /// The account its card pays from; `None`: the user has not said yet.
    pub store_id: Option<String>,
    /// The categories the user always gives this shop; empty when they vary or it is new.
    pub categories: Vec<String>,
    /// The operation already in the vault that looks like this one; only for an item that waits.
    pub recorded: Option<Transaction>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BankInboxOutput {
    /// Newest first.
    pub entries: Vec<BankInboxEntry>,
    pub cards: Vec<BankCard>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConfirmBankItemInput {
    pub id: String,
    /// The operation as the user left it.
    pub transaction: TransactionInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AttachBankItemInput {
    pub id: String,
    /// The operation already in the vault.
    pub tx_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BankItemInput {
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ReopenBankItemInput {
    pub id: String,
    /// The text the review deleted, while the window that shows «Undo» still has it.
    pub text: Option<BankText>,
    /// Undo of a link: the operation was in the vault before and stays there.
    #[serde(default)]
    pub detach: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SetBankCardInput {
    pub bank: String,
    /// Empty: the account for notifications that name no card.
    pub mask: String,
    /// `None` forgets the card.
    pub store_id: Option<String>,
}

/// An app installed on the phone.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BankApp {
    pub package: String,
    pub name: String,
    /// It has a notification on the screen now.
    pub notifies: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AddBankAppInput {
    pub package: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RemoveBankAppInput {
    pub bank: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SuggestBankRuleInput {
    pub bank: String,
    /// The notification to make a rule of.
    pub text: BankText,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PreviewBankRuleInput {
    pub bank: String,
    pub text: BankText,
    pub draft: BankRuleDraft,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SaveBankRuleInput {
    pub bank: String,
    /// An empty `id` makes a new rule.
    pub rule: BankRule,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct DeleteBankRuleInput {
    pub bank: String,
    pub rule_id: String,
}
