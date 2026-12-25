//! `stable_depeg`: a held dollar stablecoin priced away from 1 USD.
//!
//! Only a fresh **market** quote is a measurement: the dollar peg the
//! valuation assumes for an unquoted stablecoin, a hand-set price and an old
//! quote are not evidence of anything. And only a token that counts in the
//! totals is looked at — the stablecoin list matches by symbol, and a scam
//! token is free to call itself `USDC`.

use std::collections::BTreeMap;

use chrono::{DateTime, Duration, Utc};
use rust_decimal::Decimal;

use kopek_base::Amount;
use kopek_model::is_usd_stablecoin;
use kopek_money::price_info::{PriceOrigin, PriceQuote};

use super::limits;
use super::{RiskAction, RiskCode, RiskFinding, Severity, plain};

/// One holding as the rule sees it.
#[derive(Debug, Clone)]
pub(super) struct Held {
    /// `AssetRef::key()`: what the price is quoted under.
    pub asset_key: String,
    pub symbol: String,
    pub quantity: Amount,
    pub quote: PriceQuote,
    /// Native, on the built-in list or confirmed by the user.
    pub counted: bool,
}

/// What a deviation `|price - 1|` means.
pub(super) fn severity_of(deviation: Amount) -> Option<Severity> {
    if deviation >= limits::depeg_danger() {
        Some(Severity::Danger)
    } else if deviation >= limits::depeg_warning() {
        Some(Severity::Warning)
    } else {
        None
    }
}

fn fresh(quote: &PriceQuote, now: DateTime<Utc>) -> bool {
    quote
        .info
        .at
        .as_deref()
        .and_then(|at| DateTime::parse_from_rfc3339(at).ok())
        .is_some_and(|at| {
            now.signed_duration_since(at) <= Duration::hours(limits::DEPEG_QUOTE_MAX_AGE_HOURS)
        })
}

pub(super) fn findings(held: &[Held], now: &str) -> Vec<RiskFinding> {
    let Ok(now) = DateTime::parse_from_rfc3339(now).map(|at| at.with_timezone(&Utc)) else {
        return Vec::new();
    };
    // One finding per asset, not per wallet: the quantities add up.
    let mut by_asset: BTreeMap<&str, (&Held, Amount)> = BTreeMap::new();
    for holding in held {
        if !holding.counted
            || !is_usd_stablecoin(&holding.asset_key)
            || holding.quote.info.origin != PriceOrigin::Market
            || !fresh(&holding.quote, now)
        {
            continue;
        }
        let entry = by_asset
            .entry(holding.asset_key.as_str())
            .or_insert((holding, Amount::ZERO));
        entry.1 = entry.1.checked_add(holding.quantity).unwrap_or(entry.1);
    }
    let one = Amount::new(Decimal::ONE);
    let hundred = Amount::new(Decimal::ONE_HUNDRED);
    by_asset
        .into_values()
        .filter_map(|(holding, quantity)| {
            if !quantity.is_positive() {
                return None;
            }
            let price = holding.quote.usd;
            let deviation = price.checked_sub(one)?.abs();
            let severity = severity_of(deviation)?;
            let mut params = BTreeMap::from([
                ("symbol".to_string(), holding.symbol.clone()),
                ("price".to_string(), plain(price, 4)),
                (
                    "deviation_pct".to_string(),
                    plain(deviation.checked_mul(hundred)?, 2),
                ),
                (
                    "held_usd".to_string(),
                    plain(quantity.checked_mul(price)?, 2),
                ),
            ]);
            if let Some(at) = &holding.quote.info.at {
                params.insert("quote_at".to_string(), at.clone());
            }
            if let Some(source) = &holding.quote.info.source {
                params.insert("source".to_string(), source.clone());
            }
            Some(RiskFinding {
                code: RiskCode::StableDepeg,
                severity,
                subject: holding.asset_key.clone(),
                params,
                at: holding.quote.info.at.clone().unwrap_or_default(),
                action: RiskAction::OpenAsset {
                    asset_key: holding.asset_key.clone(),
                },
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use kopek_money::price_info::PriceInfo;

    use super::super::test_support::{NOW, amount};
    use super::*;

    const KEY: &str = "token:ethereum:USDC:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";

    fn held(price: &str, origin: PriceOrigin, at: Option<&str>) -> Held {
        Held {
            asset_key: KEY.into(),
            symbol: "USDC".into(),
            quantity: amount("1000"),
            quote: PriceQuote {
                usd: amount(price),
                info: PriceInfo {
                    origin,
                    source: Some("coingecko".into()),
                    at: at.map(str::to_string),
                },
                change_24h_pct: None,
            },
            counted: true,
        }
    }

    fn market(price: &str) -> Held {
        held(price, PriceOrigin::Market, Some("2026-12-25T09:00:00Z"))
    }

    fn severity(price: &str) -> Option<Severity> {
        findings(&[market(price)], NOW)
            .first()
            .map(|finding| finding.severity)
    }

    #[test]
    fn one_percent_is_a_warning_and_three_percent_a_danger_on_both_sides() {
        assert_eq!(severity("0.995"), None);
        assert_eq!(severity("0.9901"), None);
        assert_eq!(severity("0.99"), Some(Severity::Warning));
        assert_eq!(severity("0.985"), Some(Severity::Warning));
        assert_eq!(severity("0.9701"), Some(Severity::Warning));
        assert_eq!(severity("0.97"), Some(Severity::Danger));
        assert_eq!(severity("0.96"), Some(Severity::Danger));
        assert_eq!(severity("1.0099"), None);
        assert_eq!(severity("1.01"), Some(Severity::Warning));
        assert_eq!(severity("1.03"), Some(Severity::Danger));
    }

    #[test]
    fn the_finding_carries_the_numbers_and_opens_the_asset() {
        let found = findings(&[market("0.985"), market("0.985")], NOW);
        assert_eq!(found.len(), 1, "one finding per asset, not per wallet");
        assert_eq!(found[0].subject, KEY);
        assert_eq!(found[0].params["symbol"], "USDC");
        assert_eq!(found[0].params["price"], "0.985");
        assert_eq!(found[0].params["deviation_pct"], "1.5");
        assert_eq!(found[0].params["held_usd"], "1970");
        assert_eq!(found[0].params["source"], "coingecko");
        assert_eq!(found[0].params["quote_at"], "2026-12-25T09:00:00Z");
        assert_eq!(
            found[0].action,
            RiskAction::OpenAsset {
                asset_key: KEY.into()
            }
        );
    }

    #[test]
    fn a_peg_a_hand_set_price_and_a_stamp_are_not_measurements() {
        for origin in [PriceOrigin::Peg, PriceOrigin::Manual, PriceOrigin::Stamp] {
            let assumed = held("0.50", origin, Some("2026-12-25T09:00:00Z"));
            assert!(findings(&[assumed], NOW).is_empty(), "{origin:?}");
        }
    }

    #[test]
    fn a_quote_older_than_two_days_is_not_a_measurement() {
        let stale = held("0.50", PriceOrigin::Market, Some("2026-12-22T10:00:00Z"));
        assert!(findings(&[stale], NOW).is_empty());
        let at_the_line = held("0.50", PriceOrigin::Market, Some("2026-12-23T10:00:00Z"));
        assert_eq!(findings(&[at_the_line], NOW).len(), 1);
        let just_over = held("0.50", PriceOrigin::Market, Some("2026-12-23T09:59:59Z"));
        assert!(findings(&[just_over], NOW).is_empty());
        let undated = held("0.50", PriceOrigin::Market, None);
        assert!(findings(&[undated], NOW).is_empty());
    }

    #[test]
    fn a_stranger_called_usdc_and_a_coin_that_is_no_stablecoin_say_nothing() {
        let mut stranger = market("0.50");
        stranger.counted = false;
        assert!(findings(&[stranger], NOW).is_empty());
        let mut ether = market("0.50");
        ether.asset_key = "coin:ethereum".into();
        assert!(findings(&[ether], NOW).is_empty());
    }

    #[test]
    fn nothing_held_is_nothing_at_risk() {
        let mut gone = market("0.50");
        gone.quantity = Amount::ZERO;
        assert!(findings(&[gone], NOW).is_empty());
    }
}
