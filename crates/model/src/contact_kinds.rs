//! The own fields of a person and of an exchanger (owner 27.11, Q28): a person
//! gets only a birthday (the phone stays a requisite), an exchanger where it
//! trades. Both are additive: an older vault reads them as `None`.

use serde::{Deserialize, Serialize};

/// The own fields of a «Человек».
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct PersonProfile {
    /// `YYYY-MM-DD`; `None` = not known.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub birthday: Option<String>,
}

/// The own fields of an «Обменник».
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct ExchangerProfile {
    /// Where it trades: «Bybit P2P», «Telegram», «офис на Арбате».
    pub platform: String,
    /// A P2P trader (a person on a platform) rather than an exchange office.
    pub p2p: bool,
}
