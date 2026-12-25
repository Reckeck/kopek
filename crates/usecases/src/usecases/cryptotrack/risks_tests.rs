//! The risk checks over a whole vault: the rules' own boundaries are tested
//! next to them in `cryptotrack::service::risks`; here the facts travel the
//! whole way — stored events, positions, prices, live readings — to the view.

use pretty_assertions::assert_eq;

use super::*;
use crate::cryptotrack::protocols::{
    FeeReading, PositionKey, PositionKind, PositionStatus, RiskFacts,
};
use crate::ipc_contract::cryptotrack::risks::CryptoRiskFindingView;
use crate::model::chain::Chain;
use crate::model::cryptotrack::{
    CryptoAccount, CryptoAsset, CryptoDirection, CryptoLeg, CryptoToken, CryptoTx, CryptoTxKind,
    TokenId, TokenVerdict, TrackingRef,
};
use crate::model::store::StoreKind;
use crate::model::vault::PricePoint;
use crate::service::test_support::{amount, empty_vault, store};

const ME: &str = "0xabcd00000000000000000000000000000000ef01";
const REAL: &str = "0xaaaa000000000000000000000000000000001111";
const FAKE: &str = "0xaaaa999999999999999999999999999999991111";
const USDC: &str = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const STRANGER: &str = "0x5555555555555555555555555555555555555555";
const ACCOUNT: &str = "cacc-1";
const NOW: &str = "2026-05-13T10:00:00Z";

fn ether() -> CryptoAsset {
    CryptoAsset::Native {
        chain: Chain::Ethereum,
    }
}

fn token(contract: &str) -> CryptoAsset {
    CryptoAsset::Token(TokenId::new(Chain::Ethereum, contract))
}

fn followed() -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = empty_vault();
    vault.doc.crypto_accounts.push(CryptoAccount::new(
        ACCOUNT,
        "Cold EVM",
        Chain::Ethereum,
        ME,
        "2026-02-01T00:00:00Z",
    ));
    let wallet = store(&mut vault, "Cold EVM", StoreKind::Crypto, None);
    vault
        .doc
        .stores
        .iter_mut()
        .find(|have| have.id == wallet)
        .expect("the wallet was created")
        .crypto_account_id = Some(ACCOUNT.to_string());
    (dir, vault)
}

fn transfer(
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
        account_id: ACCOUNT.to_string(),
        time: time.to_string(),
        block: Some(21_000_000),
        from: from.into(),
        to: to.into(),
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
            hash: format!("0x{id}"),
        },
    }
}

fn arrival(vault: &mut Session, id: &str, asset: CryptoAsset, quantity: &str) {
    vault.doc.crypto_events.push(transfer(
        id,
        "2026-03-01T09:00:00Z",
        CryptoDirection::In,
        asset,
        quantity,
        "0x2222222222222222222222222222222222222222",
    ));
}

fn priced(vault: &mut Session, asset: &CryptoAsset, usd: &str, at: &str) {
    let key = crate::cryptotrack::service::totals::crypto_asset_ref(&vault.doc, asset).key();
    vault.doc.price_cache.push(PricePoint {
        asset_key: key,
        value_usd: amount(usd),
        ts: at.into(),
        source: "coingecko".into(),
        change_24h_pct: None,
    });
}

fn reading(
    key: PositionKey,
    kind: PositionKind,
    legs: Vec<CryptoLeg>,
    risk: Option<RiskFacts>,
) -> PositionReading {
    PositionReading {
        name: format!("{} {}", key.protocol, key.id),
        key,
        account_id: ACCOUNT.to_string(),
        kind,
        status: PositionStatus::Open,
        legs,
        fees: FeeReading::none_earned(),
        receipts: Vec::new(),
        tokens: Vec::new(),
        approximate: false,
        opened_at: None,
        closed_at: None,
        read_at: "2026-05-13T09:30:00Z".into(),
        risk,
    }
}

fn leg(direction: CryptoDirection, asset: CryptoAsset, quantity: &str) -> CryptoLeg {
    CryptoLeg {
        direction,
        asset,
        amount: amount(quantity),
        counterparty: None,
    }
}

/// An Aave v3 supply of 1000 USDC with a debt behind it, at this health factor.
fn aave(health_factor: Option<&str>) -> PositionReading {
    reading(
        PositionKey::new("aave-v3", Chain::Ethereum, USDC),
        PositionKind::Lending,
        vec![leg(CryptoDirection::In, token(USDC), "1000")],
        Some(RiskFacts::Lending {
            health_factor: health_factor.map(amount),
        }),
    )
}

/// A Uniswap position of 1 ETH with the range -201000..-200000 and the pool at `tick`.
fn pool(tick: i64, liquidity_present: bool) -> PositionReading {
    reading(
        PositionKey::new("uniswap-v4", Chain::Ethereum, "4242"),
        PositionKind::Pool,
        vec![
            leg(CryptoDirection::In, ether(), "1"),
            leg(CryptoDirection::In, token(USDC), "0"),
        ],
        Some(RiskFacts::Pool {
            tick,
            tick_lower: -201_000,
            tick_upper: -200_000,
            liquidity_present,
        }),
    )
}

fn apply(vault: &mut Session, readings: &[PositionReading]) {
    crate::usecases::cryptotrack::positions::crypto_apply_positions(
        vault,
        ACCOUNT,
        readings,
        &[],
        &[],
    )
    .expect("the readings are stored");
}

fn risks(vault: &Session, live: &[PositionReading]) -> CryptoRisksView {
    crypto_list_risks(&vault.books(), live, NOW)
}

fn of(view: &CryptoRisksView, code: CryptoRiskCode) -> Vec<&CryptoRiskFindingView> {
    view.findings
        .iter()
        .filter(|finding| finding.code == code)
        .collect()
}

fn checked_at(view: &CryptoRisksView, code: CryptoRiskCode) -> Option<&str> {
    view.checks
        .iter()
        .find(|check| check.code == code)
        .expect("every check is listed")
        .checked_at
        .as_deref()
}

/// One finding of every code: ether and USDC in the wallet, USDC slightly
/// off its peg, an Aave supply near liquidation, a pool out of its range, a
/// stranger token that only arrived, and dust from a lookalike address.
fn everything() -> (tempfile::TempDir, Session, Vec<PositionReading>) {
    let (dir, mut vault) = followed();
    arrival(&mut vault, "eth-in", ether(), "1");
    arrival(&mut vault, "usdc-in", token(USDC), "500");
    vault.doc.crypto_tokens.push(CryptoToken::new(
        TokenId::new(Chain::Ethereum, USDC),
        "USDC",
        6,
    ));
    priced(&mut vault, &ether(), "2000", "2026-05-13T00:00:00Z");
    priced(&mut vault, &token(USDC), "0.985", "2026-05-13T00:00:00Z");
    vault.doc.crypto_tokens.push(CryptoToken::new(
        TokenId::new(Chain::Ethereum, STRANGER),
        "CLAIM-NOW",
        18,
    ));
    vault.doc.crypto_events.extend([
        transfer(
            "sent",
            "2026-04-01T09:00:00Z",
            CryptoDirection::Out,
            token(USDC),
            "100",
            REAL,
        ),
        transfer(
            "dust",
            "2026-04-02T09:00:00Z",
            CryptoDirection::In,
            token(STRANGER),
            "1000000",
            FAKE,
        ),
    ]);
    let live = vec![aave(Some("1.05")), pool(-199_000, true)];
    apply(&mut vault, &live);
    (dir, vault, live)
}

#[test]
fn an_empty_vault_and_one_without_crypto_have_no_findings_and_no_data() {
    let (_dir, vault) = empty_vault();
    let view = risks(&vault, &[]);
    assert!(view.findings.is_empty());
    assert_eq!(view.checks.len(), 6);
    assert!(view.checks.iter().all(|check| check.checked_at.is_none()));
    assert_eq!(view.dismissed, 0);
}

#[test]
fn a_vault_with_one_finding_of_every_code() {
    let (_dir, vault, live) = everything();
    let view = risks(&vault, &live);
    for code in [
        CryptoRiskCode::AaveHealth,
        CryptoRiskCode::LpOutOfRange,
        CryptoRiskCode::StableDepeg,
        CryptoRiskCode::AddressPoisoning,
        CryptoRiskCode::SpamTokens,
        CryptoRiskCode::Concentration,
    ] {
        assert!(!of(&view, code).is_empty(), "{code:?} is missing");
    }
    assert_eq!(
        view.findings[0].code,
        CryptoRiskCode::AaveHealth,
        "the danger comes first"
    );
    assert_eq!(view.findings[0].severity, CryptoRiskSeverity::Danger);
    assert!(
        view.checks.iter().all(|check| check.checked_at.is_some()),
        "every check looked"
    );
    insta::assert_json_snapshot!("risks_everything", view);
}

#[test]
fn the_health_factor_ladder_reaches_the_view_and_no_debt_is_no_finding() {
    for (health_factor, expected) in [
        (Some("1.05"), Some(CryptoRiskSeverity::Danger)),
        (Some("1.20"), Some(CryptoRiskSeverity::Warning)),
        (Some("1.40"), Some(CryptoRiskSeverity::Info)),
        (Some("1.60"), None),
        (None, None),
    ] {
        let (_dir, mut vault) = followed();
        let live = [aave(health_factor)];
        apply(&mut vault, &live);
        let view = risks(&vault, &live);
        let found = of(&view, CryptoRiskCode::AaveHealth);
        assert_eq!(
            found.first().map(|finding| finding.severity),
            expected,
            "{health_factor:?}"
        );
        assert!(
            found.iter().all(|finding| finding.dismissal_key.is_none()),
            "a liquidation risk is never dismissed"
        );
        assert_eq!(
            checked_at(&view, CryptoRiskCode::AaveHealth),
            Some("2026-05-13T09:30:00Z"),
            "the check is as old as the reading"
        );
    }
}

#[test]
fn a_device_that_only_synced_says_the_chain_checks_have_no_data() {
    let (_dir, mut vault) = followed();
    apply(&mut vault, &[aave(Some("1.05")), pool(-199_000, true)]);
    let view = risks(&vault, &[]);
    assert!(of(&view, CryptoRiskCode::AaveHealth).is_empty());
    assert!(of(&view, CryptoRiskCode::LpOutOfRange).is_empty());
    assert_eq!(checked_at(&view, CryptoRiskCode::AaveHealth), None);
    assert_eq!(checked_at(&view, CryptoRiskCode::LpOutOfRange), None);
    assert_eq!(checked_at(&view, CryptoRiskCode::StableDepeg), Some(NOW));
}

#[test]
fn with_no_position_of_the_protocol_the_chain_check_has_looked() {
    let (_dir, vault) = followed();
    let view = risks(&vault, &[]);
    assert_eq!(checked_at(&view, CryptoRiskCode::AaveHealth), Some(NOW));
    assert_eq!(checked_at(&view, CryptoRiskCode::LpOutOfRange), Some(NOW));
}

#[test]
fn a_pool_is_out_at_the_upper_tick_and_in_at_the_lower_one() {
    for (tick, liquidity, expected) in [
        (-201_500, true, Some(CryptoRiskSeverity::Warning)),
        (-201_000, true, Some(CryptoRiskSeverity::Info)),
        (-200_500, true, None),
        (-200_000, true, Some(CryptoRiskSeverity::Warning)),
        (-199_000, false, None),
    ] {
        let (_dir, mut vault) = followed();
        let live = [pool(tick, liquidity)];
        apply(&mut vault, &live);
        let view = risks(&vault, &live);
        assert_eq!(
            of(&view, CryptoRiskCode::LpOutOfRange)
                .first()
                .map(|finding| finding.severity),
            expected,
            "tick {tick}"
        );
    }
}

#[test]
fn a_depeg_needs_a_fresh_market_quote_of_a_token_that_counts() {
    let held = |price: &str, at: &str, contract: &str| {
        let (dir, mut vault) = followed();
        arrival(&mut vault, "usdc-in", token(contract), "500");
        vault.doc.crypto_tokens.push(CryptoToken::new(
            TokenId::new(Chain::Ethereum, contract),
            "USDC",
            6,
        ));
        priced(&mut vault, &token(contract), price, at);
        let view = risks(&vault, &[]);
        let severity = of(&view, CryptoRiskCode::StableDepeg)
            .first()
            .map(|finding| finding.severity);
        drop(dir);
        severity
    };
    let fresh = "2026-05-13T00:00:00Z";
    assert_eq!(held("0.995", fresh, USDC), None);
    assert_eq!(
        held("0.985", fresh, USDC),
        Some(CryptoRiskSeverity::Warning)
    );
    assert_eq!(held("0.96", fresh, USDC), Some(CryptoRiskSeverity::Danger));
    assert_eq!(held("0.96", "2026-05-10T00:00:00Z", USDC), None, "stale");
    assert_eq!(
        held("0.50", fresh, STRANGER),
        None,
        "a stranger called USDC"
    );
}

#[test]
fn a_stablecoin_priced_only_by_its_peg_is_not_a_depeg() {
    let (_dir, mut vault) = followed();
    arrival(&mut vault, "usdc-in", token(USDC), "500");
    vault.doc.crypto_tokens.push(CryptoToken::new(
        TokenId::new(Chain::Ethereum, USDC),
        "USDC",
        6,
    ));
    let view = risks(&vault, &[]);
    assert!(of(&view, CryptoRiskCode::StableDepeg).is_empty());
}

#[test]
fn concentration_counts_the_priced_part_and_needs_a_hundred_dollars() {
    let (_dir, mut vault) = followed();
    arrival(&mut vault, "eth-in", ether(), "0.35");
    arrival(&mut vault, "usdc-in", token(USDC), "300");
    vault.doc.crypto_tokens.push(CryptoToken::new(
        TokenId::new(Chain::Ethereum, USDC),
        "USDC",
        6,
    ));
    priced(&mut vault, &ether(), "2000", "2026-05-13T00:00:00Z");
    priced(&mut vault, &token(USDC), "1", "2026-05-13T00:00:00Z");
    let view = risks(&vault, &[]);
    let found = of(&view, CryptoRiskCode::Concentration);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].severity, CryptoRiskSeverity::Warning);
    assert_eq!(found[0].params["symbol"], "ETH");
    assert_eq!(found[0].params["share_pct"], "70");
    assert_eq!(found[0].params["total_usd"], "1000");

    // The same shares on a tenth of the money: under the floor.
    let (_dir, mut small) = followed();
    arrival(&mut small, "eth-in", ether(), "0.035");
    priced(&mut small, &ether(), "2000", "2026-05-13T00:00:00Z");
    assert!(of(&risks(&small, &[]), CryptoRiskCode::Concentration).is_empty());
}

#[test]
fn a_protocol_holding_most_of_the_money_is_named() {
    let (_dir, mut vault) = followed();
    arrival(&mut vault, "eth-in", ether(), "0.4");
    vault.doc.crypto_tokens.push(CryptoToken {
        verdict: Some(TokenVerdict::Confirmed),
        ..CryptoToken::new(TokenId::new(Chain::Ethereum, USDC), "USDC", 6)
    });
    priced(&mut vault, &ether(), "2000", "2026-05-13T00:00:00Z");
    priced(&mut vault, &token(USDC), "1", "2026-05-13T00:00:00Z");
    let live = [aave(None)];
    apply(&mut vault, &live);
    let view = risks(&vault, &live);
    let protocol = of(&view, CryptoRiskCode::Concentration)
        .into_iter()
        .find(|finding| finding.id == "concentration|protocol:aave-v3")
        .expect("the protocol is named");
    // 1000 in Aave of 1800 in all.
    assert_eq!(protocol.params["share_pct"], "55.6");
    assert_eq!(protocol.severity, CryptoRiskSeverity::Warning);
}

#[test]
fn rejecting_the_stranger_token_removes_the_spam_summary() {
    let (_dir, mut vault, live) = everything();
    assert_eq!(
        of(&risks(&vault, &live), CryptoRiskCode::SpamTokens).len(),
        1
    );
    crate::usecases::cryptotrack::tokens::crypto_reject_token(
        &mut vault,
        &TokenId::new(Chain::Ethereum, STRANGER),
    )
    .expect("rejected");
    assert!(of(&risks(&vault, &live), CryptoRiskCode::SpamTokens).is_empty());
}

#[test]
fn sending_to_the_lookalike_turns_the_poisoning_into_a_danger() {
    let (_dir, mut vault, live) = everything();
    let before = risks(&vault, &live);
    let found = of(&before, CryptoRiskCode::AddressPoisoning);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].severity, CryptoRiskSeverity::Warning);
    assert_eq!(found[0].params["fake"], FAKE);
    assert_eq!(found[0].params["real"], REAL);
    assert!(found[0].dismissal_key.is_none());
    vault.doc.crypto_events.push(transfer(
        "sent-to-fake",
        "2026-04-03T09:00:00Z",
        CryptoDirection::Out,
        token(USDC),
        "50",
        FAKE,
    ));
    let after = risks(&vault, &live);
    assert_eq!(
        of(&after, CryptoRiskCode::AddressPoisoning)[0].severity,
        CryptoRiskSeverity::Danger
    );
}

#[test]
fn an_understood_hides_the_finding_until_it_gets_worse_and_can_be_taken_back() {
    let (_dir, mut vault) = followed();
    arrival(&mut vault, "eth-in", ether(), "0.25");
    arrival(&mut vault, "usdc-in", token(USDC), "500");
    vault.doc.crypto_tokens.push(CryptoToken::new(
        TokenId::new(Chain::Ethereum, USDC),
        "USDC",
        6,
    ));
    priced(&mut vault, &ether(), "2000", "2026-05-13T00:00:00Z");
    priced(&mut vault, &token(USDC), "1", "2026-05-13T00:00:00Z");
    let view = risks(&vault, &[]);
    let found = of(&view, CryptoRiskCode::Concentration);
    assert_eq!(found[0].severity, CryptoRiskSeverity::Info, "half in ether");
    let key = found[0]
        .dismissal_key
        .clone()
        .expect("an info can be dismissed");
    assert!(!key.contains("ETH"), "the subject is stored as a digest");

    crypto_dismiss_risk(&mut vault, &key).expect("dismissed");
    crypto_dismiss_risk(&mut vault, &key).expect("twice is once");
    assert_eq!(vault.doc.settings.dismissed_crypto_risks, vec![key.clone()]);
    let hidden = risks(&vault, &[]);
    assert!(of(&hidden, CryptoRiskCode::Concentration).is_empty());
    assert_eq!(hidden.dismissed, 1);

    // More ether arrives: 1500 of 2000 is a warning, and it is back.
    arrival(&mut vault, "eth-more", ether(), "0.5");
    let worse = risks(&vault, &[]);
    assert_eq!(
        of(&worse, CryptoRiskCode::Concentration)[0].severity,
        CryptoRiskSeverity::Warning
    );
    assert_eq!(worse.dismissed, 0);

    vault
        .doc
        .crypto_events
        .retain(|event| event.id != "eth-more");
    crypto_restore_risk(&mut vault, Some(&key)).expect("restored");
    assert!(vault.doc.settings.dismissed_crypto_risks.is_empty());
    assert_eq!(
        of(&risks(&vault, &[]), CryptoRiskCode::Concentration).len(),
        1
    );

    crypto_dismiss_risk(&mut vault, &key).expect("dismissed");
    crypto_restore_risk(&mut vault, None).expect("all restored");
    assert!(vault.doc.settings.dismissed_crypto_risks.is_empty());
}

#[test]
fn a_danger_and_a_made_up_key_cannot_be_dismissed() {
    let (_dir, mut vault) = followed();
    for key in [
        "aave_health|0011223344556677|danger",
        "aave_health|0011223344556677|warning",
        "address_poisoning|0011223344556677|warning",
        "stable_depeg|0011223344556677|warning",
        "concentration|0011223344556677|danger",
        "concentration|token:ETH|info",
        "concentration",
        "",
    ] {
        assert!(crypto_dismiss_risk(&mut vault, key).is_err(), "{key}");
    }
    assert!(vault.doc.settings.dismissed_crypto_risks.is_empty());
}

#[test]
fn the_findings_add_nothing_to_the_stored_document() {
    let (_dir, vault, live) = everything();
    let before = serde_json::to_value(&vault.doc).expect("a document");
    let _ = risks(&vault, &live);
    assert_eq!(
        serde_json::to_value(&vault.doc).expect("a document"),
        before
    );
    assert!(
        before["settings"].get("dismissed_crypto_risks").is_none(),
        "no dismissal, no field: an untouched vault serializes as it did before"
    );
    let stored = serde_json::to_string(&before["crypto_positions"]).expect("positions");
    assert!(
        !stored.contains("health") && !stored.contains("tick"),
        "the risk facts stay in memory"
    );
}
