//! IPC types of the crypto risk checks (spec crypto-risks, wave 1).
//!
//! A risk is a finding: a rule that fired, a severity, the numbers and one
//! action. Everything here is computed on the call and stored nowhere; the
//! one thing the vault keeps is the list of findings the user said
//! «understood» to (`Settings::dismissed_crypto_risks`).
//!
//! Commands: `crates/app/src/commands/cryptotrack/risks.rs`.
//! Computed in: `kopek_cryptotrack::service::risks`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// Which rule fired.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum CryptoRiskCode {
    /// An Aave v3 health factor close to liquidation.
    AaveHealth,
    /// Unknown tokens that only ever arrived.
    SpamTokens,
    /// Incoming dust from a lookalike of an address the user sent to.
    AddressPoisoning,
    /// A held dollar stablecoin priced away from 1 USD.
    StableDepeg,
    /// A Uniswap v3/v4 position out of its range, or about to be.
    LpOutOfRange,
    /// One token or one protocol above a share of the crypto capital.
    Concentration,
}

/// `info` is worth knowing, `warning` act soon, `danger` act now.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum CryptoRiskSeverity {
    Info,
    Warning,
    Danger,
}

/// The one thing a finding offers to do: where the screen goes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum CryptoRiskAction {
    /// The position's own screen (`CryptoPositionView::id`).
    OpenPosition { position_id: String },
    /// The token review list.
    ReviewTokens,
    /// The operation, with both addresses in full.
    OpenOperation { event_id: String },
    /// The asset screen (`AssetRef::key()`).
    OpenAsset { asset_key: String },
    /// The positions list narrowed to one protocol.
    FilterProtocol { protocol: String },
}

/// One rule that fired.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoRiskFindingView {
    /// `code|subject`: stable across calls, the list key.
    pub id: String,
    pub code: CryptoRiskCode,
    pub severity: CryptoRiskSeverity,
    /// The numbers and names of the text, as plain decimals and strings.
    pub params: BTreeMap<String, String>,
    /// The moment the fact behind it is from (RFC3339 UTC).
    pub at: String,
    pub action: CryptoRiskAction,
    /// What `crypto_dismiss_risk` takes; absent for a finding that cannot be
    /// dismissed (a `danger`, a liquidation, a depeg, a poisoning).
    #[cfg_attr(feature = "ts", ts(optional))]
    pub dismissal_key: Option<String>,
}

/// Whether a check could look at all: no finding is not "safe" by itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoRiskCheckView {
    pub code: CryptoRiskCode,
    /// The moment of the data it looked at (RFC3339 UTC); absent when it had
    /// nothing to look at — this device has not read the chain since unlock.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub checked_at: Option<String>,
}

/// What `crypto_list_risks` answers.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoRisksView {
    /// Worst first; without the dismissed ones.
    pub findings: Vec<CryptoRiskFindingView>,
    /// One per check.
    pub checks: Vec<CryptoRiskCheckView>,
    /// How many findings that still hold are hidden by an «understood».
    pub dismissed: u32,
}

/// Which finding to hide (`CryptoRiskFindingView::dismissal_key`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoDismissRiskInput {
    pub key: String,
}

/// Which «understood» to take back; with no key, all of them.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CryptoRestoreRiskInput {
    #[cfg_attr(feature = "ts", ts(optional))]
    pub key: Option<String>,
}
