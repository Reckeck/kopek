//! `aave_health`: the health factor of an Aave v3 account close to
//! liquidation. One finding per account and market (network): the factor is
//! account-wide, every open reserve of the account carries the same figure.

use std::collections::BTreeMap;

use kopek_base::Amount;
use kopek_model::chain_slug;

use super::limits;
use super::{RiskAction, RiskCode, RiskFinding, Severity, plain};
use crate::protocols::{PositionReading, PositionStatus, RiskFacts, aave_v3};

/// What a health factor means; `None` at or above the `info` line.
pub(super) fn severity_of(health_factor: Amount) -> Option<Severity> {
    if health_factor < limits::health_danger() {
        Some(Severity::Danger)
    } else if health_factor < limits::health_warning() {
        Some(Severity::Warning)
    } else if health_factor < limits::health_info() {
        Some(Severity::Info)
    } else {
        None
    }
}

pub(super) fn findings(readings: &[PositionReading]) -> Vec<RiskFinding> {
    // (account, network) -> the lowest factor seen and the reading that had it.
    let mut lowest: BTreeMap<(String, String), (Amount, &PositionReading)> = BTreeMap::new();
    for reading in readings {
        if reading.key.protocol != aave_v3::PROTOCOL || reading.status != PositionStatus::Open {
            continue;
        }
        let Some(RiskFacts::Lending {
            health_factor: Some(health_factor),
        }) = reading.risk
        else {
            continue;
        };
        let market = (reading.account_id.clone(), chain_slug(reading.key.chain));
        let known = lowest.get(&market).map(|(factor, _)| *factor);
        if known.is_none_or(|factor| health_factor < factor) {
            lowest.insert(market, (health_factor, reading));
        }
    }
    lowest
        .into_iter()
        .filter_map(|((account_id, chain), (health_factor, reading))| {
            let severity = severity_of(health_factor)?;
            let params = BTreeMap::from([
                ("health_factor".to_string(), plain(health_factor, 3)),
                (
                    "liquidatable".to_string(),
                    (health_factor < limits::health_liquidation()).to_string(),
                ),
                ("chain".to_string(), reading.key.chain.label().to_string()),
            ]);
            Some(RiskFinding {
                code: RiskCode::AaveHealth,
                severity,
                subject: format!("{account_id}|{}|{chain}", aave_v3::PROTOCOL),
                params,
                at: reading.read_at.clone(),
                action: RiskAction::OpenPosition {
                    position_id: reading.record_id(),
                },
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::super::test_support::{amount, lending};
    use super::*;

    fn severity(text: &str) -> Option<Severity> {
        severity_of(amount(text))
    }

    #[test]
    fn the_ladder_turns_exactly_at_its_three_lines() {
        assert_eq!(severity("0.95"), Some(Severity::Danger));
        assert_eq!(severity("1.05"), Some(Severity::Danger));
        assert_eq!(severity("1.0999"), Some(Severity::Danger));
        assert_eq!(severity("1.10"), Some(Severity::Warning));
        assert_eq!(severity("1.20"), Some(Severity::Warning));
        assert_eq!(severity("1.245"), Some(Severity::Warning));
        assert_eq!(severity("1.2499"), Some(Severity::Warning));
        assert_eq!(severity("1.25"), Some(Severity::Info));
        assert_eq!(severity("1.40"), Some(Severity::Info));
        assert_eq!(severity("1.4999"), Some(Severity::Info));
        assert_eq!(severity("1.50"), None);
        assert_eq!(severity("1.60"), None);
    }

    #[test]
    fn an_account_without_debt_or_without_the_fact_has_no_finding() {
        let no_debt = lending("cacc-1", "0xa1", None);
        let mut unread = lending("cacc-1", "0xa2", Some("1.05"));
        unread.risk = None;
        assert!(findings(&[no_debt, unread]).is_empty());
    }

    #[test]
    fn the_reserves_of_one_account_and_market_are_one_finding() {
        let found = findings(&[
            lending("cacc-1", "0xa1", Some("1.05")),
            lending("cacc-1", "0xa2", Some("1.05")),
            lending("cacc-2", "0xa1", Some("1.40")),
        ]);
        assert_eq!(found.len(), 2);
        assert_eq!(found[0].subject, "cacc-1|aave-v3|ethereum");
        assert_eq!(found[0].severity, Severity::Danger);
        assert_eq!(found[0].params["health_factor"], "1.05");
        assert_eq!(found[0].params["liquidatable"], "false");
        assert_eq!(
            found[0].action,
            RiskAction::OpenPosition {
                position_id: "cacc-1|aave-v3|ethereum|0xa1".into()
            }
        );
        assert_eq!(found[1].severity, Severity::Info);
    }

    #[test]
    fn a_factor_below_one_says_it_can_be_liquidated_now() {
        let found = findings(&[lending("cacc-1", "0xa1", Some("0.97"))]);
        assert_eq!(found[0].severity, Severity::Danger);
        assert_eq!(found[0].params["liquidatable"], "true");
    }

    #[test]
    fn a_closed_reserve_says_nothing() {
        let mut closed = lending("cacc-1", "0xa1", Some("1.05"));
        closed.status = PositionStatus::Closed;
        assert!(findings(&[closed]).is_empty());
    }
}
