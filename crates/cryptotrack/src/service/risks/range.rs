//! `lp_out_of_range`: a Uniswap v3/v4 position whose pool price left its
//! range (it earns no fees and holds one asset only), or is about to.

use std::collections::BTreeMap;

use kopek_model::CryptoAsset;

use super::limits;
use super::{RiskAction, RiskCode, RiskFinding, Severity};
use crate::protocols::{PositionReading, PositionStatus, RiskFacts};

/// Where the pool's tick stands against a range.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Place {
    /// Out, under the range: the position is all token0.
    Below,
    /// Out, at or over the upper tick: all token1.
    Above,
    NearLower,
    NearUpper,
    Inside,
}

impl Place {
    fn name(self) -> &'static str {
        match self {
            Self::Below => "below",
            Self::Above => "above",
            Self::NearLower => "near_lower",
            Self::NearUpper => "near_upper",
            Self::Inside => "inside",
        }
    }
}

/// The protocol's own boundary: at the lower tick the position is in range,
/// at the upper tick it is out.
pub(super) fn place(tick: i64, tick_lower: i64, tick_upper: i64) -> Place {
    if tick < tick_lower {
        return Place::Below;
    }
    if tick >= tick_upper {
        return Place::Above;
    }
    let width = tick_upper - tick_lower;
    let near = |distance: i64| distance * 100 < width * limits::RANGE_NEAR_EDGE_PERCENT;
    if near(tick - tick_lower) {
        Place::NearLower
    } else if near(tick_upper - tick) {
        Place::NearUpper
    } else {
        Place::Inside
    }
}

pub(super) fn findings(
    readings: &[PositionReading],
    symbol_of: &dyn Fn(&CryptoAsset) -> String,
) -> Vec<RiskFinding> {
    readings
        .iter()
        .filter_map(|reading| {
            if reading.status != PositionStatus::Open {
                return None;
            }
            let Some(RiskFacts::Pool {
                tick,
                tick_lower,
                tick_upper,
                liquidity_present: true,
            }) = reading.risk
            else {
                return None;
            };
            let place = place(tick, tick_lower, tick_upper);
            let out = matches!(place, Place::Below | Place::Above);
            if place == Place::Inside {
                return None;
            }
            // Behind a hook the adapter's figures are an approximation, so
            // the rule does not raise its voice over them.
            let severity = if out && !reading.approximate {
                Severity::Warning
            } else {
                Severity::Info
            };
            let mut params = BTreeMap::from([
                ("position".to_string(), reading.key.id.clone()),
                ("name".to_string(), reading.name.clone()),
                ("place".to_string(), place.name().to_string()),
                ("approximate".to_string(), reading.approximate.to_string()),
            ]);
            let held = match place {
                Place::Below => reading.legs.first(),
                Place::Above => reading.legs.get(1),
                _ => None,
            };
            if let Some(leg) = held {
                params.insert("asset".to_string(), symbol_of(&leg.asset));
            }
            Some(RiskFinding {
                code: RiskCode::LpOutOfRange,
                severity,
                subject: reading.record_id(),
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
    use super::super::test_support::{pool, symbol};
    use super::*;

    #[test]
    fn the_lower_tick_is_inside_and_the_upper_tick_is_out() {
        assert_eq!(place(-201_001, -201_000, -200_000), Place::Below);
        assert_eq!(place(-201_000, -201_000, -200_000), Place::NearLower);
        assert_eq!(place(-200_500, -201_000, -200_000), Place::Inside);
        assert_eq!(place(-200_001, -201_000, -200_000), Place::NearUpper);
        assert_eq!(place(-200_000, -201_000, -200_000), Place::Above);
        assert_eq!(place(-199_000, -201_000, -200_000), Place::Above);
    }

    #[test]
    fn near_the_edge_is_a_tenth_of_the_width() {
        // Width 1000: the tenth is 100 ticks.
        assert_eq!(place(99, 0, 1000), Place::NearLower);
        assert_eq!(place(100, 0, 1000), Place::Inside);
        assert_eq!(place(900, 0, 1000), Place::Inside);
        assert_eq!(place(901, 0, 1000), Place::NearUpper);
    }

    #[test]
    fn out_of_range_is_a_warning_and_names_the_one_asset_left() {
        let below = findings(&[pool("1", -201_500, true, false)], &symbol);
        assert_eq!(below.len(), 1);
        assert_eq!(below[0].severity, Severity::Warning);
        assert_eq!(below[0].code, RiskCode::LpOutOfRange);
        assert_eq!(below[0].subject, "cacc-1|uniswap-v3|ethereum|1");
        assert_eq!(below[0].params["place"], "below");
        assert_eq!(below[0].params["asset"], "T0");
        let above = findings(&[pool("1", -199_000, true, false)], &symbol);
        assert_eq!(above[0].params["asset"], "T1");
        assert_eq!(above[0].severity, Severity::Warning);
    }

    #[test]
    fn inside_says_nothing_and_near_the_edge_is_an_info() {
        assert!(findings(&[pool("1", -200_500, true, false)], &symbol).is_empty());
        let near = findings(&[pool("1", -200_950, true, false)], &symbol);
        assert_eq!(near[0].severity, Severity::Info);
        assert_eq!(near[0].params["place"], "near_lower");
        assert!(!near[0].params.contains_key("asset"));
    }

    #[test]
    fn a_drained_range_is_not_out_of_range() {
        assert!(findings(&[pool("1", -199_000, false, false)], &symbol).is_empty());
    }

    #[test]
    fn an_approximate_reading_is_capped_at_info() {
        let found = findings(&[pool("1", -199_000, true, true)], &symbol);
        assert_eq!(found[0].severity, Severity::Info);
        assert_eq!(found[0].params["approximate"], "true");
    }

    #[test]
    fn a_closed_position_or_one_without_the_fact_says_nothing() {
        let mut closed = pool("1", -199_000, true, false);
        closed.status = PositionStatus::Closed;
        let mut unread = pool("2", -199_000, true, false);
        unread.risk = None;
        assert!(findings(&[closed, unread], &symbol).is_empty());
    }
}
