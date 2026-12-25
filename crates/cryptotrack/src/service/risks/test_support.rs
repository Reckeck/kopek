//! Builders shared by the tests of the risk checks.

use kopek_base::Amount;
use kopek_model::{
    Chain, CryptoAsset, CryptoDirection, CryptoLeg, CryptoTx, CryptoTxKind, TokenId, TrackingRef,
};

use crate::protocols::{
    FeeReading, PositionKey, PositionKind, PositionReading, PositionStatus, RiskFacts, aave_v3,
    uniswap_v3,
};

/// The clock of every test.
pub(super) const NOW: &str = "2026-12-25T10:00:00Z";
/// USDC on Ethereum: on the built-in list.
pub(super) const USDC: &str = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const ME: &str = "0xabcd00000000000000000000000000000000ef01";

pub(super) fn amount(text: &str) -> Amount {
    Amount::parse(text).expect("a test amount parses")
}

pub(super) fn symbol(asset: &CryptoAsset) -> String {
    match asset {
        CryptoAsset::Token(token) if token.contract.ends_with('0') => "T0".into(),
        CryptoAsset::Token(_) => "T1".into(),
        CryptoAsset::Native { .. } => "ETH".into(),
    }
}

fn leg(direction: CryptoDirection, contract: &str, quantity: &str) -> CryptoLeg {
    CryptoLeg {
        direction,
        asset: CryptoAsset::Token(TokenId::new(Chain::Ethereum, contract)),
        amount: amount(quantity),
        counterparty: None,
    }
}

fn reading(key: PositionKey, account_id: &str, kind: PositionKind) -> PositionReading {
    PositionReading {
        name: format!("{} {}", key.protocol, key.id),
        key,
        account_id: account_id.to_string(),
        kind,
        status: PositionStatus::Open,
        legs: Vec::new(),
        fees: FeeReading::none_earned(),
        receipts: Vec::new(),
        tokens: Vec::new(),
        approximate: false,
        opened_at: None,
        closed_at: None,
        read_at: NOW.to_string(),
        risk: None,
    }
}

/// An open Aave v3 reserve of `account_id` with a debt and this health
/// factor; `None` is an account without debt.
pub(super) fn lending(
    account_id: &str,
    reserve: &str,
    health_factor: Option<&str>,
) -> PositionReading {
    let key = PositionKey::new(aave_v3::PROTOCOL, Chain::Ethereum, reserve);
    let mut out = reading(key, account_id, PositionKind::Lending);
    out.legs = vec![
        leg(CryptoDirection::In, reserve, "2"),
        leg(CryptoDirection::Out, reserve, "1"),
    ];
    out.risk = Some(RiskFacts::Lending {
        health_factor: health_factor.map(amount),
    });
    out
}

/// An open Uniswap v3 position with the range -201000..-200000 and the pool
/// at `tick`.
pub(super) fn pool(
    id: &str,
    tick: i64,
    liquidity_present: bool,
    approximate: bool,
) -> PositionReading {
    let key = PositionKey::new(uniswap_v3::PROTOCOL, Chain::Ethereum, id);
    let mut out = reading(key, "cacc-1", PositionKind::Pool);
    out.legs = vec![
        leg(
            CryptoDirection::In,
            "0x00000000000000000000000000000000000000a0",
            "1",
        ),
        leg(
            CryptoDirection::In,
            "0x00000000000000000000000000000000000000a1",
            "2000",
        ),
    ];
    out.approximate = approximate;
    out.risk = Some(RiskFacts::Pool {
        tick,
        tick_lower: -201_000,
        tick_upper: -200_000,
        liquidity_present,
    });
    out
}

/// A one-leg transfer of the followed address `ME`: `other` is the sender of
/// an inbound one and the recipient of an outgoing one.
pub(super) fn transfer(
    id: &str,
    time: &str,
    direction: CryptoDirection,
    asset: CryptoAsset,
    quantity: &str,
    other: &str,
) -> CryptoTx {
    let (from, to) = match direction {
        CryptoDirection::In => (other, ME),
        CryptoDirection::Out => (ME, other),
    };
    CryptoTx {
        id: id.to_string(),
        chain: Chain::Ethereum,
        account_id: "cacc-1".to_string(),
        time: time.to_string(),
        block: None,
        from: from.to_string(),
        to: to.to_string(),
        legs: vec![CryptoLeg {
            direction,
            asset,
            amount: amount(quantity),
            counterparty: Some(other.to_string()),
        }],
        gas: None,
        protocol: None,
        method: None,
        kind: CryptoTxKind::Transfer,
        raw: None,
        purchase: None,
        tracking: TrackingRef::ChainTx {
            chain: Chain::Ethereum,
            hash: id.to_string(),
        },
    }
}
