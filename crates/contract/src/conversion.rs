//! Paying in another currency (card-fx): the inputs of the conversion report and of the account setting.

use serde::{Deserialize, Serialize};

use kopek_model::ForeignSpend;

/// The period of the report, both days inclusive (`YYYY-MM-DD`), and an optional account (with its sub-accounts).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionReportInput {
    pub from: String,
    pub to: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub store_id: Option<String>,
}

/// Set (`Some`) or remove (`None`) the «payment in another currency» setting of an account.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SetForeignSpendInput {
    pub store_id: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub setting: Option<ForeignSpend>,
}
