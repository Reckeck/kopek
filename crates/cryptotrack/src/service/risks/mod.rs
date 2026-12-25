//! Risk checks of the followed crypto accounts (spec crypto-risks, wave 1).
//!
//! A risk is a **finding**: a rule that fired, a severity, the numbers and one
//! action. There is no score: the user must be able to read why it fired.
//! Everything is computed here and now from what the vault already holds and
//! from what this device's last pass read ([`crate::protocols::RiskFacts`], in memory only) —
//! **derived, never stored, never synced** (AGENTS.md rule 5). No I/O and no
//! clock: the caller owns both ([`RiskInput::now`]).
//!
//! Absence of a finding must never read as "safe": every check reports a
//! [`CheckState`], and the two that need the chain say `NoData` on a device
//! that has not read it since unlock.
//!
//! The thresholds are all in [`limits`]; one file per check.

mod aave;
mod concentration;
mod depeg;
pub mod limits;
mod poisoning;
mod range;
mod spam;
#[cfg(test)]
mod test_support;

/// For the end-to-end test through `engine::normalize` (`sources::evm`).
#[cfg(test)]
pub(crate) fn poisoning_findings(
    doc: &VaultDoc,
    now: &str,
    price: &dyn Fn(&CryptoAsset) -> Option<kopek_base::Amount>,
) -> Vec<RiskFinding> {
    poisoning::findings(doc, now, price)
}

use std::collections::BTreeMap;

use sha2::{Digest, Sha256};

use kopek_model::{CryptoAsset, CryptoPosition, TokenId, VaultDoc, is_usd_stablecoin};
use kopek_money::books::Books;
use kopek_money::price_info::price_quote_for;

use super::positions::{crypto_account_counts, legs_value_usd, price_now_usd};
use super::totals::{capital, crypto_asset_ref};
use crate::protocols::{
    PositionReading, PositionStatus, aave_v3, is_closed, uniswap_v3, uniswap_v4,
};
use crate::tokens;

/// A number of a finding as a plain decimal without trailing zeros.
fn plain(value: kopek_base::Amount, places: u32) -> String {
    value.round(places).into_inner().normalize().to_string()
}

/// The first eight bytes of the SHA-256 of `text`, as 16 hex characters: how
/// a finding's subject is named where the subject itself must not be written.
pub(crate) fn digest16(text: &str) -> String {
    Sha256::digest(text.as_bytes())
        .iter()
        .take(8)
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Which rule fired. The name is the wire name and part of a finding's id.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum RiskCode {
    AaveHealth,
    SpamTokens,
    AddressPoisoning,
    StableDepeg,
    LpOutOfRange,
    Concentration,
}

impl RiskCode {
    pub const ALL: [RiskCode; 6] = [
        RiskCode::AaveHealth,
        RiskCode::LpOutOfRange,
        RiskCode::StableDepeg,
        RiskCode::AddressPoisoning,
        RiskCode::SpamTokens,
        RiskCode::Concentration,
    ];

    /// Whether the user may say "understood" to a finding of this rule (spec
    /// D8): only what one can knowingly live with, never a liquidation, a
    /// depeg or a poisoning while it holds.
    pub fn is_dismissible(self) -> bool {
        matches!(
            self,
            RiskCode::Concentration | RiskCode::SpamTokens | RiskCode::LpOutOfRange
        )
    }

    pub fn as_str(self) -> &'static str {
        match self {
            RiskCode::AaveHealth => "aave_health",
            RiskCode::SpamTokens => "spam_tokens",
            RiskCode::AddressPoisoning => "address_poisoning",
            RiskCode::StableDepeg => "stable_depeg",
            RiskCode::LpOutOfRange => "lp_out_of_range",
            RiskCode::Concentration => "concentration",
        }
    }
}

/// `info` is worth knowing, `warning` act soon, `danger` act now.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Severity {
    Info,
    Warning,
    Danger,
}

impl Severity {
    /// A `danger` is never dismissed.
    pub fn is_dismissible(self) -> bool {
        self != Severity::Danger
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Severity::Info => "info",
            Severity::Warning => "warning",
            Severity::Danger => "danger",
        }
    }
}

/// The one thing a finding offers to do: where the screen goes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RiskAction {
    /// The position's own screen ([`CryptoPosition::id`]).
    OpenPosition { position_id: String },
    /// The token review list (quarantine and verdicts).
    ReviewTokens,
    /// The operation, with both addresses in full ([`kopek_model::CryptoTx::id`]).
    OpenOperation { event_id: String },
    /// The asset screen, where the price, its source and time are shown.
    OpenAsset { asset_key: String },
    /// The positions list narrowed to one protocol.
    FilterProtocol { protocol: String },
}

/// One rule that fired.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RiskFinding {
    pub code: RiskCode,
    pub severity: Severity,
    /// What it is about, as a stable key: an account and market, a position,
    /// a token, a protocol, an address.
    pub subject: String,
    /// The numbers and names of the text, as plain decimals and strings;
    /// the screen formats them.
    pub params: BTreeMap<String, String>,
    /// The moment the fact behind it is from (RFC3339 UTC).
    pub at: String,
    pub action: RiskAction,
}

impl RiskFinding {
    /// Stable across runs: the list key of the finding.
    pub fn id(&self) -> String {
        format!("{}|{}", self.code.as_str(), self.subject)
    }

    /// Whether the user may say "understood" (spec D8).
    pub fn dismissible(&self) -> bool {
        self.code.is_dismissible() && self.severity.is_dismissible()
    }

    /// What a dismissal remembers: the code, a digest of the subject and the
    /// severity the finding has now, so a dismissed finding comes back when
    /// it gets worse. The subject of a position names an account and the
    /// position's id on the chain; settings sync to every device of the
    /// household, also to one below level 3, so the subject itself is never
    /// written. `None` for a finding that cannot be dismissed.
    pub fn dismissal_key(&self) -> Option<String> {
        self.dismissible().then(|| {
            format!(
                "{}|{}|{}",
                self.code.as_str(),
                digest16(&self.subject),
                self.severity.as_str()
            )
        })
    }
}

/// Whether `key` has the shape of one [`RiskFinding::dismissal_key`] gives:
/// a dismissible code, a digest, and a dismissible severity.
pub fn is_dismissal_key(key: &str) -> bool {
    let parts: Vec<&str> = key.split('|').collect();
    let [code, digest, severity] = parts.as_slice() else {
        return false;
    };
    RiskCode::ALL
        .iter()
        .any(|known| known.is_dismissible() && known.as_str() == *code)
        && digest.len() == 16
        && digest.chars().all(|letter| letter.is_ascii_hexdigit())
        && [Severity::Info, Severity::Warning, Severity::Danger]
            .iter()
            .any(|known| known.is_dismissible() && known.as_str() == *severity)
}

/// Whether a check could look at all.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CheckStatus {
    /// It looked, on data of this moment (RFC3339 UTC).
    Evaluated { at: String },
    /// It had nothing to look at: this device has not read the chain since
    /// unlock, or no account is followed. Not "safe".
    NoData,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CheckState {
    pub code: RiskCode,
    pub state: CheckStatus,
}

/// Everything the checks read.
pub struct RiskInput<'input, 'vault> {
    pub books: &'input Books<'vault>,
    /// What this device's last pass read; empty on a device that only synced.
    pub readings: &'input [PositionReading],
    /// The caller's clock (RFC3339 UTC).
    pub now: &'input str,
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct RiskReport {
    /// Worst first, then by code and subject.
    pub findings: Vec<RiskFinding>,
    /// One per [`RiskCode`], in [`RiskCode::ALL`] order.
    pub checks: Vec<CheckState>,
}

/// Run every check. Pure: the same input gives the same report.
pub fn assess(input: &RiskInput<'_, '_>) -> RiskReport {
    let doc = input.books.doc();
    if doc.crypto_accounts.is_empty() {
        return RiskReport {
            findings: Vec::new(),
            checks: RiskCode::ALL
                .into_iter()
                .map(|code| CheckState {
                    code,
                    state: CheckStatus::NoData,
                })
                .collect(),
        };
    }
    let readings: Vec<PositionReading> = input
        .readings
        .iter()
        .filter(|reading| crypto_account_counts(doc, &reading.account_id))
        .cloned()
        .collect();
    let symbol_of = |asset: &CryptoAsset| crypto_asset_ref(doc, asset).symbol;
    let price = |asset: &CryptoAsset| price_now_usd(input.books, asset);
    let (stables, slices) = holdings(input.books);

    let mut findings = aave::findings(&readings);
    findings.extend(range::findings(&readings, &symbol_of));
    findings.extend(depeg::findings(&stables, input.now));
    findings.extend(poisoning::findings(doc, input.now, &price));
    findings.extend(spam::findings(doc, input.now));
    findings.extend(concentration::findings(
        &slices,
        &protocol_values(input.books),
        input.now,
    ));
    findings.sort_by(|left, right| {
        right
            .severity
            .cmp(&left.severity)
            .then_with(|| left.code.cmp(&right.code))
            .then_with(|| left.subject.cmp(&right.subject))
    });

    let evaluated = || CheckStatus::Evaluated {
        at: input.now.to_string(),
    };
    let checks = RiskCode::ALL
        .into_iter()
        .map(|code| CheckState {
            code,
            state: match code {
                RiskCode::AaveHealth => {
                    chain_check(doc, &readings, input.now, &[aave_v3::PROTOCOL])
                }
                RiskCode::LpOutOfRange => chain_check(
                    doc,
                    &readings,
                    input.now,
                    &[uniswap_v3::PROTOCOL, uniswap_v4::PROTOCOL],
                ),
                _ => evaluated(),
            },
        })
        .collect();
    RiskReport { findings, checks }
}

/// The state of a check that needs this device's own reading of the chain.
///
/// With no open position of these protocols in the vault there is nothing to
/// read and the check has looked. Otherwise every such position needs a
/// reading that carries the fact; the check is as old as the oldest of them.
fn chain_check(
    doc: &VaultDoc,
    readings: &[PositionReading],
    now: &str,
    protocols: &[&str],
) -> CheckStatus {
    let open: Vec<&CryptoPosition> = doc
        .crypto_positions
        .iter()
        .filter(|record| {
            protocols.contains(&record.protocol.as_str())
                && !is_closed(&record.legs)
                && crypto_account_counts(doc, &record.account_id)
        })
        .collect();
    let mut oldest: Option<&str> = None;
    for record in &open {
        let read = readings.iter().find(|reading| {
            reading.record_id() == record.id
                && (reading.risk.is_some() || reading.status == PositionStatus::Closed)
        });
        let Some(read) = read else {
            return CheckStatus::NoData;
        };
        if oldest.is_none_or(|at| read.read_at.as_str() < at) {
            oldest = Some(&read.read_at);
        }
    }
    CheckStatus::Evaluated {
        at: oldest.unwrap_or(now).to_string(),
    }
}

/// The capital's holdings as the depeg and the concentration rules see them.
fn holdings(books: &Books<'_>) -> (Vec<depeg::Held>, Vec<concentration::Slice>) {
    let doc = books.doc();
    let mut stables = Vec::new();
    let mut slices = Vec::new();
    for holding in capital(books).holdings {
        let asset_key = holding.asset.key();
        let asset = match (holding.asset.chain, &holding.asset.contract) {
            (Some(chain), Some(contract)) => {
                Some(CryptoAsset::Token(TokenId::new(chain, contract)))
            }
            (Some(chain), None) => Some(CryptoAsset::Native { chain }),
            _ => None,
        };
        let counted = match &asset {
            Some(CryptoAsset::Token(token)) => tokens::counts_in_totals(doc, token),
            Some(CryptoAsset::Native { .. }) => true,
            None => false,
        };
        let stable = is_usd_stablecoin(&asset_key);
        if stable {
            stables.push(depeg::Held {
                asset_key: asset_key.clone(),
                symbol: holding.asset.symbol.clone(),
                quantity: holding.quantity,
                quote: price_quote_for(books, &asset_key),
                counted,
            });
        }
        let usd = asset
            .as_ref()
            .and_then(|asset| price_now_usd(books, asset))
            .and_then(|unit| holding.quantity.checked_mul(unit));
        slices.push(concentration::Slice {
            asset_key,
            symbol: holding.asset.symbol,
            usd,
            stable,
        });
    }
    (stables, slices)
}

/// What each protocol's open positions are worth now; a position with an
/// unpriced leg, or worth nothing after its debt, adds nothing.
fn protocol_values(books: &Books<'_>) -> Vec<(String, kopek_base::Amount)> {
    let doc = books.doc();
    doc.crypto_positions
        .iter()
        .filter(|record| !is_closed(&record.legs) && crypto_account_counts(doc, &record.account_id))
        .filter_map(|record| {
            let worth = legs_value_usd(books, &record.legs)?;
            worth
                .is_positive()
                .then(|| (record.protocol.clone(), worth))
        })
        .collect()
}
