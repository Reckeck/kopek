//! Scenarios of the crypto risk checks (spec crypto-risks, wave 1): the list
//! of findings as the screen reads it, and the user's «understood».
//!
//! The rules are in `cryptotrack::service::risks`; here they are run over the
//! books and this device's live readings, the dismissed findings are left
//! out and the report becomes the IPC view. Nothing derived is stored: the
//! only thing written is `Settings::dismissed_crypto_risks`.

use crate::cryptotrack::protocols::PositionReading;
use crate::cryptotrack::service::risks::{
    CheckStatus, RiskAction, RiskCode, RiskInput, Severity, assess, is_dismissal_key,
};
use crate::error::{Error, Result};
use crate::ipc_contract::cryptotrack::risks::{
    CryptoRiskAction, CryptoRiskCheckView, CryptoRiskCode, CryptoRiskFindingView,
    CryptoRiskSeverity, CryptoRisksView,
};
use crate::money::books::Books;
use crate::service::Session;

fn code_view(code: RiskCode) -> CryptoRiskCode {
    match code {
        RiskCode::AaveHealth => CryptoRiskCode::AaveHealth,
        RiskCode::SpamTokens => CryptoRiskCode::SpamTokens,
        RiskCode::AddressPoisoning => CryptoRiskCode::AddressPoisoning,
        RiskCode::StableDepeg => CryptoRiskCode::StableDepeg,
        RiskCode::LpOutOfRange => CryptoRiskCode::LpOutOfRange,
        RiskCode::Concentration => CryptoRiskCode::Concentration,
    }
}

fn severity_view(severity: Severity) -> CryptoRiskSeverity {
    match severity {
        Severity::Info => CryptoRiskSeverity::Info,
        Severity::Warning => CryptoRiskSeverity::Warning,
        Severity::Danger => CryptoRiskSeverity::Danger,
    }
}

fn action_view(action: RiskAction) -> CryptoRiskAction {
    match action {
        RiskAction::OpenPosition { position_id } => CryptoRiskAction::OpenPosition { position_id },
        RiskAction::ReviewTokens => CryptoRiskAction::ReviewTokens,
        RiskAction::OpenOperation { event_id } => CryptoRiskAction::OpenOperation { event_id },
        RiskAction::OpenAsset { asset_key } => CryptoRiskAction::OpenAsset { asset_key },
        RiskAction::FilterProtocol { protocol } => CryptoRiskAction::FilterProtocol { protocol },
    }
}

/// The findings of the followed accounts, worst first, without the ones the
/// user dismissed, and the state of every check. Read only.
///
/// `live` is what this device's own last pass read
/// (`crates/app/src/cryptotrack/jobs.rs`); `at` is the caller's clock
/// (RFC3339 UTC). The health-factor and the range checks have no data on a
/// device that has only synced, and say so (`checked_at` absent).
pub fn crypto_list_risks(books: &Books<'_>, live: &[PositionReading], at: &str) -> CryptoRisksView {
    let report = assess(&RiskInput {
        books,
        readings: live,
        now: at,
    });
    let dismissed_keys = &books.doc().settings.dismissed_crypto_risks;
    let mut dismissed = 0u32;
    let mut findings = Vec::with_capacity(report.findings.len());
    for finding in report.findings {
        let key = finding.dismissal_key();
        if key.as_ref().is_some_and(|key| dismissed_keys.contains(key)) {
            dismissed += 1;
            continue;
        }
        findings.push(CryptoRiskFindingView {
            id: finding.id(),
            code: code_view(finding.code),
            severity: severity_view(finding.severity),
            params: finding.params,
            at: finding.at,
            action: action_view(finding.action),
            dismissal_key: key,
        });
    }
    let checks = report
        .checks
        .into_iter()
        .map(|check| CryptoRiskCheckView {
            code: code_view(check.code),
            checked_at: match check.state {
                CheckStatus::Evaluated { at } => Some(at),
                CheckStatus::NoData => None,
            },
        })
        .collect();
    CryptoRisksView {
        findings,
        checks,
        dismissed,
    }
}

/// Hide a finding at the severity it has now (`CryptoRiskFindingView::dismissal_key`).
/// It comes back when it gets worse. Dismissing twice changes nothing.
pub fn crypto_dismiss_risk(vault: &mut Session, key: &str) -> Result<()> {
    if !is_dismissal_key(key) {
        return Err(Error::InvalidInput(
            "this finding cannot be dismissed".into(),
        ));
    }
    if vault
        .doc
        .settings
        .dismissed_crypto_risks
        .iter()
        .any(|have| have == key)
    {
        return Ok(());
    }
    vault.transact(|tx| {
        tx.doc_mut()
            .settings
            .dismissed_crypto_risks
            .push(key.to_string());
        Ok(())
    })
}

/// Take back one «understood», or with no key all of them.
pub fn crypto_restore_risk(vault: &mut Session, key: Option<&str>) -> Result<()> {
    let have = &vault.doc.settings.dismissed_crypto_risks;
    let changes = match key {
        Some(key) => have.iter().any(|entry| entry == key),
        None => !have.is_empty(),
    };
    if !changes {
        return Ok(());
    }
    vault.transact(|tx| {
        let list = &mut tx.doc_mut().settings.dismissed_crypto_risks;
        match key {
            Some(key) => list.retain(|entry| entry != key),
            None => list.clear(),
        }
        Ok(())
    })
}

#[cfg(test)]
#[path = "risks_tests.rs"]
mod tests;
