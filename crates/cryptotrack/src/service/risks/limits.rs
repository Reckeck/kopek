//! Every threshold of the risk checks, in one place (spec crypto-risks, D3;
//! accepted by the owner on 2026-12-25). Changing one is a one-line edit; the
//! check that uses it has a test on both sides of the boundary.

use kopek_base::Amount;
use rust_decimal::Decimal;

fn decimal(mantissa: i64, scale: u32) -> Amount {
    Amount::new(Decimal::new(mantissa, scale))
}

/// Aave: below this the position can be liquidated right now.
pub fn health_liquidation() -> Amount {
    decimal(100, 2)
}

/// Aave: a health factor below this is `danger`.
pub fn health_danger() -> Amount {
    decimal(110, 2)
}

/// Aave: below this, `warning`.
pub fn health_warning() -> Amount {
    decimal(125, 2)
}

/// Aave: below this, `info`; at or above it nothing is said.
pub fn health_info() -> Amount {
    decimal(150, 2)
}

/// Spam: this many unknown inbound-only tokens make the summary a `warning`.
pub const SPAM_WARNING_COUNT: usize = 3;

/// Poisoning: how many leading and trailing hex characters of two different
/// addresses must agree for one to be a lookalike of the other.
pub const LOOKALIKE_EDGE_CHARS: usize = 4;

/// Poisoning: only the transfers of the last this many days are looked at.
pub const POISONING_WINDOW_DAYS: i64 = 365;

/// Poisoning: an inbound transfer worth less than this many USD is dust.
pub fn dust_usd() -> Amount {
    decimal(100, 2)
}

/// Depeg: a deviation from 1 USD of at least this share is a `warning`.
pub fn depeg_warning() -> Amount {
    decimal(1, 2)
}

/// Depeg: at least this share is `danger`.
pub fn depeg_danger() -> Amount {
    decimal(3, 2)
}

/// Depeg: a market quote older than this is not a measurement.
pub const DEPEG_QUOTE_MAX_AGE_HOURS: i64 = 48;

/// Range: inside, but within this percent of the range width of an edge.
pub const RANGE_NEAR_EDGE_PERCENT: i64 = 10;

/// Concentration: below this much priced crypto (USD) nothing fires.
pub fn concentration_floor_usd() -> Amount {
    decimal(100, 0)
}

/// Concentration: one non-stable token at this share of the total, `info`.
pub fn token_share_info() -> Amount {
    decimal(40, 2)
}

/// Concentration: one non-stable token at this share, `warning`.
pub fn token_share_warning() -> Amount {
    decimal(60, 2)
}

/// Concentration: one protocol at this share of the total, `info`.
pub fn protocol_share_info() -> Amount {
    decimal(30, 2)
}

/// Concentration: one protocol at this share, `warning`.
pub fn protocol_share_warning() -> Amount {
    decimal(50, 2)
}
