//! `concentration`: one token, or one protocol, above a share of the priced
//! crypto capital.
//!
//! The share is of the **priced** part: a holding with no price is left out
//! and counted in `unpriced_count`. A dollar stablecoin is never the token
//! that is "too much" (holding mostly stables is not this risk) but stays in
//! the total. One coin on several networks is one exposure, so tokens are
//! summed by symbol; only tokens that count in the totals reach this rule.

use std::collections::BTreeMap;

use rust_decimal::Decimal;

use kopek_base::Amount;

use super::limits;
use super::{RiskAction, RiskCode, RiskFinding, Severity, plain};

/// One holding as the rule sees it.
#[derive(Debug, Clone)]
pub(super) struct Slice {
    pub asset_key: String,
    pub symbol: String,
    /// What it is worth now; `None` with no price. Negative for a debt.
    pub usd: Option<Amount>,
    pub stable: bool,
}

fn severity_of(share: Amount, info: Amount, warning: Amount) -> Option<Severity> {
    if share >= warning {
        Some(Severity::Warning)
    } else if share >= info {
        Some(Severity::Info)
    } else {
        None
    }
}

pub(super) fn token_severity(share: Amount) -> Option<Severity> {
    severity_of(
        share,
        limits::token_share_info(),
        limits::token_share_warning(),
    )
}

pub(super) fn protocol_severity(share: Amount) -> Option<Severity> {
    severity_of(
        share,
        limits::protocol_share_info(),
        limits::protocol_share_warning(),
    )
}

/// `protocols` is what each protocol's open positions are worth together
/// (already inside `slices`: a position's legs are holdings too).
pub(super) fn findings(
    slices: &[Slice],
    protocols: &[(String, Amount)],
    now: &str,
) -> Vec<RiskFinding> {
    let unpriced = slices.iter().filter(|slice| slice.usd.is_none()).count();
    let mut total = Amount::ZERO;
    // symbol -> (worth, the key of its largest part, that part's worth).
    let mut tokens: BTreeMap<String, (Amount, &str, Amount)> = BTreeMap::new();
    for slice in slices {
        let Some(usd) = slice.usd else { continue };
        total = total.checked_add(usd).unwrap_or(total);
        if slice.stable {
            continue;
        }
        let entry = tokens.entry(slice.symbol.to_uppercase()).or_insert((
            Amount::ZERO,
            &slice.asset_key,
            usd,
        ));
        entry.0 = entry.0.checked_add(usd).unwrap_or(entry.0);
        if usd > entry.2 {
            entry.1 = &slice.asset_key;
            entry.2 = usd;
        }
    }
    if total < limits::concentration_floor_usd() {
        return Vec::new();
    }
    let hundred = Amount::new(Decimal::ONE_HUNDRED);
    let finding = |subject: String,
                   severity: Severity,
                   share: Amount,
                   worth: Amount,
                   name: (&str, &str),
                   action: RiskAction| {
        let percent = share.checked_mul(hundred).unwrap_or(share);
        RiskFinding {
            code: RiskCode::Concentration,
            severity,
            subject,
            params: BTreeMap::from([
                (name.0.to_string(), name.1.to_string()),
                ("share_pct".to_string(), plain(percent, 1)),
                ("usd".to_string(), plain(worth, 2)),
                ("total_usd".to_string(), plain(total, 2)),
                ("unpriced_count".to_string(), unpriced.to_string()),
            ]),
            at: now.to_string(),
            action,
        }
    };
    let mut out = Vec::new();
    for (symbol, (worth, asset_key, _)) in &tokens {
        let Some(share) = worth.checked_div(total) else {
            continue;
        };
        if let Some(severity) = token_severity(share) {
            out.push(finding(
                format!("token:{symbol}"),
                severity,
                share,
                *worth,
                ("symbol", symbol),
                RiskAction::OpenAsset {
                    asset_key: (*asset_key).to_string(),
                },
            ));
        }
    }
    let mut by_protocol: BTreeMap<&str, Amount> = BTreeMap::new();
    for (protocol, worth) in protocols {
        let entry = by_protocol.entry(protocol.as_str()).or_insert(Amount::ZERO);
        *entry = entry.checked_add(*worth).unwrap_or(*entry);
    }
    for (protocol, worth) in by_protocol {
        let Some(share) = worth.checked_div(total) else {
            continue;
        };
        if let Some(severity) = protocol_severity(share) {
            out.push(finding(
                format!("protocol:{protocol}"),
                severity,
                share,
                worth,
                ("protocol", protocol),
                RiskAction::FilterProtocol {
                    protocol: protocol.to_string(),
                },
            ));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::super::test_support::{NOW, amount};
    use super::*;

    fn slice(symbol: &str, usd: Option<&str>) -> Slice {
        Slice {
            asset_key: format!("coin:{}", symbol.to_lowercase()),
            symbol: symbol.into(),
            usd: usd.map(amount),
            stable: matches!(symbol, "USDC" | "USDT" | "DAI"),
        }
    }

    fn token_findings(slices: &[Slice]) -> Vec<RiskFinding> {
        findings(slices, &[], NOW)
    }

    #[test]
    fn the_share_lines_are_forty_and_sixty_for_a_token() {
        assert_eq!(token_severity(amount("0.3999")), None);
        assert_eq!(token_severity(amount("0.40")), Some(Severity::Info));
        assert_eq!(token_severity(amount("0.5999")), Some(Severity::Info));
        assert_eq!(token_severity(amount("0.60")), Some(Severity::Warning));
    }

    #[test]
    fn the_share_lines_are_thirty_and_fifty_for_a_protocol() {
        assert_eq!(protocol_severity(amount("0.2999")), None);
        assert_eq!(protocol_severity(amount("0.30")), Some(Severity::Info));
        assert_eq!(protocol_severity(amount("0.4999")), Some(Severity::Info));
        assert_eq!(protocol_severity(amount("0.50")), Some(Severity::Warning));
    }

    #[test]
    fn seventy_percent_in_one_token_is_a_warning_with_the_numbers() {
        let found = token_findings(&[slice("ETH", Some("700")), slice("USDC", Some("300"))]);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].severity, Severity::Warning);
        assert_eq!(found[0].subject, "token:ETH");
        assert_eq!(found[0].params["symbol"], "ETH");
        assert_eq!(found[0].params["share_pct"], "70");
        assert_eq!(found[0].params["usd"], "700");
        assert_eq!(found[0].params["total_usd"], "1000");
        assert_eq!(found[0].params["unpriced_count"], "0");
        assert_eq!(
            found[0].action,
            RiskAction::OpenAsset {
                asset_key: "coin:eth".into()
            }
        );
    }

    #[test]
    fn forty_five_percent_is_an_info_and_two_tokens_can_both_be_named() {
        let found = token_findings(&[slice("ETH", Some("450")), slice("BTC", Some("550"))]);
        let said: Vec<_> = found
            .iter()
            .map(|finding| (finding.subject.as_str(), finding.severity))
            .collect();
        assert_eq!(
            said,
            vec![("token:BTC", Severity::Info), ("token:ETH", Severity::Info)]
        );
    }

    #[test]
    fn stablecoins_are_never_the_numerator_and_stay_in_the_total() {
        assert!(
            token_findings(&[slice("USDC", Some("900")), slice("DAI", Some("100"))]).is_empty()
        );
        // 350 of 1000 with the stables counted: under the line.
        assert!(
            token_findings(&[slice("ETH", Some("350")), slice("USDC", Some("650"))]).is_empty()
        );
    }

    #[test]
    fn under_one_hundred_dollars_nothing_fires() {
        assert!(token_findings(&[slice("ETH", Some("50"))]).is_empty());
        assert!(token_findings(&[slice("ETH", Some("99.99"))]).is_empty());
        assert_eq!(token_findings(&[slice("ETH", Some("100"))]).len(), 1);
    }

    #[test]
    fn an_unpriced_holding_is_left_out_and_counted() {
        let found = token_findings(&[
            slice("ETH", Some("700")),
            slice("USDC", Some("300")),
            slice("MYST", None),
        ]);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].params["share_pct"], "70");
        assert_eq!(found[0].params["unpriced_count"], "1");
    }

    #[test]
    fn one_coin_on_two_networks_is_one_exposure() {
        let mut arbitrum = slice("ETH", Some("300"));
        arbitrum.asset_key = "coin:eth-arbitrum".into();
        let found = token_findings(&[
            slice("ETH", Some("350")),
            arbitrum,
            slice("USDC", Some("350")),
        ]);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].params["share_pct"], "65");
        assert_eq!(
            found[0].action,
            RiskAction::OpenAsset {
                asset_key: "coin:eth".into()
            }
        );
    }

    #[test]
    fn a_protocol_above_half_is_a_warning_and_above_a_third_an_info() {
        let slices = [slice("USDC", Some("1000"))];
        let found = findings(
            &slices,
            &[
                ("aave-v3".to_string(), amount("300")),
                ("aave-v3".to_string(), amount("250")),
                ("lido".to_string(), amount("350")),
                ("uniswap-v3".to_string(), amount("100")),
            ],
            NOW,
        );
        let said: Vec<_> = found
            .iter()
            .map(|finding| (finding.subject.as_str(), finding.severity))
            .collect();
        assert_eq!(
            said,
            vec![
                ("protocol:aave-v3", Severity::Warning),
                ("protocol:lido", Severity::Info)
            ]
        );
        assert_eq!(found[0].params["share_pct"], "55");
        assert_eq!(
            found[0].action,
            RiskAction::FilterProtocol {
                protocol: "aave-v3".into()
            }
        );
    }
}
