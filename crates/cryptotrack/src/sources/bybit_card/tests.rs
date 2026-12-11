//! Every value here is invented.

use std::collections::BTreeSet;

use kopek_base::Amount;
use kopek_model::{
    CardPoint, CardRecord, CardSide, CardTradeStatus, CryptoDirection, CryptoTx, FundingDirection,
    FundingRow, PurchaseState,
};

use super::*;
use crate::engine::{Inputs, Prices, Quote, fold, overrides};
use crate::sources::bybit::exchange_asset;

const ACCOUNT: &str = "acc-card";
/// 2026-01-01T00:00:00Z.
const T0: i64 = 1_767_225_600;

fn amount(text: &str) -> Amount {
    Amount::parse(text).unwrap()
}

fn record(
    txn: &str,
    side: CardSide,
    lifecycle: Option<&str>,
    time_secs: i64,
    charged: &str,
) -> CardRecord {
    CardRecord {
        txn_id: txn.into(),
        order_no: format!("order-{txn}"),
        side,
        trade_status: CardTradeStatus::Completed,
        status: Some(1),
        time_ms: time_secs * 1000,
        price: Some(amount("56")),
        price_currency: Some("thb".into()),
        network_amount: Some(amount("1.57")),
        fee: Some(amount("0.03")),
        charged: Some(amount(charged)),
        charged_currency: Some("USD".into()),
        shop: Some("Invented Cafe".into()),
        country: Some("THA".into()),
        city: Some("Invented City".into()),
        mcc: Some("5814".into()),
        lifecycle_id: lifecycle.map(str::to_owned),
        crypto_sold: Some(true),
        coins_back: None,
        coins_back_currency: None,
    }
}

fn auth(txn: &str, lifecycle: &str, time_secs: i64, charged: &str) -> CardRecord {
    record(
        txn,
        CardSide::Authorisation,
        Some(lifecycle),
        time_secs,
        charged,
    )
}

fn cleared(txn: &str, lifecycle: &str, time_secs: i64, charged: &str) -> CardRecord {
    record(txn, CardSide::Cleared, Some(lifecycle), time_secs, charged)
}

fn row(
    cursor: &str,
    direction: FundingDirection,
    coin: &str,
    value: &str,
    time_secs: i64,
) -> FundingRow {
    FundingRow {
        currency: coin.into(),
        direction,
        amount: amount(value),
        time_secs,
        kind: FUNDING_CARD_KIND.into(),
        kind_name: None,
        cursor_id: cursor.into(),
    }
}

fn out(cursor: &str, coin: &str, value: &str, time_secs: i64) -> FundingRow {
    row(cursor, FundingDirection::Out, coin, value, time_secs)
}

fn into(cursor: &str, coin: &str, value: &str, time_secs: i64) -> FundingRow {
    row(cursor, FundingDirection::In, coin, value, time_secs)
}

/// The rows of a 1.62 dollar purchase paid in two coins at `at`.
fn rows_of_1_62(prefix: &str, at: i64) -> Vec<FundingRow> {
    vec![
        out(&format!("{prefix}-a"), "USDT", "1.00", at - 1),
        out(&format!("{prefix}-b"), "USDC", "0.62", at + 2),
        into(&format!("{prefix}-c"), "USD", "1.62", at + 2),
        out(&format!("{prefix}-d"), "USD", "1.62", at + 3),
    ]
}

fn run(authorised: &[CardRecord], cleared: &[CardRecord], funding: &[FundingRow]) -> CardAssembly {
    assemble(&CardInput {
        account_id: ACCOUNT,
        authorised,
        cleared,
        points: &[],
        funding,
    })
}

fn by_id<'a>(assembly: &'a CardAssembly, id: &str) -> &'a CryptoTx {
    assembly
        .operations
        .iter()
        .find(|event| event.id == id)
        .unwrap_or_else(|| panic!("no operation {id}"))
}

fn legs(event: &CryptoTx) -> Vec<(CryptoDirection, String, String)> {
    event
        .legs
        .iter()
        .map(|leg| {
            (
                leg.direction,
                super::super::bybit::asset_ticker(&leg.asset)
                    .unwrap()
                    .to_owned(),
                leg.amount.to_string(),
            )
        })
        .collect()
}

#[test]
fn authorisation_and_cleared_record_are_one_operation_dated_by_the_authorisation() {
    let authorised = [auth("t-1", "L-1", T0, "1.62")];
    let settled = [cleared("t-2", "L-1", T0 + 2 * 86_400, "1.62")];
    let points = [CardPoint {
        id: "p-1".into(),
        purchase_txn_id: Some("t-2".into()),
        time_ms: 0,
        kind: Some(1),
        sub_type: None,
        side: Some(1),
        points: amount("12"),
    }];
    let rows = rows_of_1_62("r", T0);
    let assembly = assemble(&CardInput {
        account_id: ACCOUNT,
        authorised: &authorised,
        cleared: &settled,
        points: &points,
        funding: &rows,
    });
    let purchases: Vec<_> = assembly
        .operations
        .iter()
        .filter(|event| event.purchase.is_some())
        .collect();
    assert_eq!(purchases.len(), 1);
    let event = purchases[0];
    assert_eq!(event.id, "cev:acc-card:bybit:card:L-1");
    assert_eq!(event.time, "2026-01-01T00:00:00Z");
    let purchase = event.purchase.as_ref().unwrap();
    assert_eq!(purchase.state, PurchaseState::Cleared);
    assert_eq!(purchase.points, Some(amount("12")));
    assert_eq!(purchase.price_currency.as_deref(), Some("THB"));
    assert_eq!(purchase.charged, Some(amount("1.62")));
    assert_eq!(assembly.counts.purchases, 1);
}

#[test]
fn the_id_is_the_same_before_and_after_clearing() {
    let rows = rows_of_1_62("r", T0);
    let pending = run(&[auth("t-1", "L-1", T0, "1.62")], &[], &rows);
    let settled = run(
        &[auth("t-1", "L-1", T0, "1.62")],
        &[cleared("t-2", "L-1", T0 + 100_000, "1.62")],
        &rows,
    );
    assert_eq!(
        by_id(&pending, "cev:acc-card:bybit:card:L-1")
            .purchase
            .as_ref()
            .unwrap()
            .state,
        PurchaseState::Pending
    );
    assert_eq!(
        by_id(&settled, "cev:acc-card:bybit:card:L-1")
            .purchase
            .as_ref()
            .unwrap()
            .state,
        PurchaseState::Cleared
    );
    assert_eq!(
        by_id(&pending, "cev:acc-card:bybit:card:L-1").time,
        by_id(&settled, "cev:acc-card:bybit:card:L-1").time
    );
}

#[test]
fn a_cleared_record_without_its_authorisation_is_dated_by_itself() {
    let rows = rows_of_1_62("r", T0 + 5);
    let assembly = run(&[], &[cleared("t-2", "L-9", T0 + 5, "1.62")], &rows);
    let event = by_id(&assembly, "cev:acc-card:bybit:card:L-9");
    assert_eq!(event.time, "2026-01-01T00:00:05Z");
    assert_eq!(event.legs.len(), 2);
}

#[test]
fn a_record_without_a_lifecycle_falls_back_to_its_own_id_and_is_shown() {
    let rows = rows_of_1_62("r", T0);
    let mut record = auth("t-77", "x", T0, "1.62");
    record.lifecycle_id = None;
    let assembly = run(&[record], &[], &rows);
    assert!(
        by_id(&assembly, "cev:acc-card:bybit:card:t-77")
            .purchase
            .is_some()
    );
}

#[test]
fn rows_match_from_ten_seconds_before_to_thirty_after() {
    for (shift, matched) in [(-10, true), (-11, false), (30, true), (31, false)] {
        let rows = [
            out("a", "USDT", "1.62", T0 + shift),
            out("b", "USD", "1.62", T0 + shift),
            into("c", "USD", "1.62", T0 + shift),
        ];
        let assembly = run(&[auth("t-1", "L-1", T0, "1.62")], &[], &rows);
        let claimed = assembly
            .operations
            .iter()
            .any(|event| event.id == "cev:acc-card:bybit:card:L-1");
        assert_eq!(claimed, matched, "shift {shift}");
    }
}

#[test]
fn rows_are_accepted_only_when_the_dollars_out_equal_the_charge() {
    let mut rows = rows_of_1_62("r", T0);
    rows[3] = out("r-d", "USD", "1.61", T0 + 3);
    let assembly = run(&[auth("t-1", "L-1", T0, "1.62")], &[], &rows);
    assert!(
        assembly
            .operations
            .iter()
            .all(|event| event.purchase.is_none())
    );
    assert_eq!(assembly.unmatched.len(), 1);
    assert_eq!(
        assembly.counts.moved_rows, 4,
        "nothing is dropped or guessed"
    );
    assert!(
        assembly
            .operations
            .iter()
            .all(|event| event.id.starts_with("cev:acc-card:bybit:card-move:"))
    );
}

#[test]
fn legs_are_the_net_per_currency_and_dollars_that_cancel_make_none() {
    let assembly = run(
        &[auth("t-1", "L-1", T0, "1.62")],
        &[],
        &rows_of_1_62("r", T0),
    );
    let event = by_id(&assembly, "cev:acc-card:bybit:card:L-1");
    assert_eq!(
        legs(event),
        vec![
            (CryptoDirection::Out, "USDC".into(), "0.62".into()),
            (CryptoDirection::Out, "USDT".into(), "1.00".into()),
        ]
    );
    assert_eq!(event.kind, CryptoTxKind::Transfer);
    assert_eq!(assembly.counts.moved_rows, 0);
}

#[test]
fn a_purchase_paid_from_a_dollar_balance_leaves_a_dollar_leg() {
    let rows = [out("a", "USD", "1.62", T0 + 1)];
    let assembly = run(&[auth("t-1", "L-1", T0, "1.62")], &[], &rows);
    assert_eq!(
        legs(by_id(&assembly, "cev:acc-card:bybit:card:L-1")),
        vec![(CryptoDirection::Out, "USD".into(), "1.62".into())]
    );
}

#[test]
fn rows_of_another_type_are_not_part_of_a_purchase() {
    let mut rows = rows_of_1_62("r", T0);
    let mut earn = into("e-1", "USDT", "5", T0 + 1);
    earn.kind = "fundingAccountRecordEarn".into();
    rows.push(earn);
    let assembly = run(&[auth("t-1", "L-1", T0, "1.62")], &[], &rows);
    assert_eq!(
        by_id(&assembly, "cev:acc-card:bybit:card:L-1").legs.len(),
        2
    );
    assert_eq!(assembly.counts.moved_rows, 0);
}

#[test]
fn two_purchases_the_rows_cannot_tell_apart_are_left_unmatched() {
    let mut rows = rows_of_1_62("a", T0);
    rows.extend(rows_of_1_62("b", T0 + 5));
    let authorised = [
        auth("t-1", "L-1", T0, "1.62"),
        auth("t-2", "L-2", T0 + 5, "1.62"),
    ];
    let assembly = run(&authorised, &[], &rows);
    assert!(
        assembly
            .operations
            .iter()
            .all(|event| event.purchase.is_none())
    );
    assert_eq!(assembly.unmatched.len(), 2);
    assert!(assembly.unmatched.iter().all(|event| event.legs.is_empty()));
    assert_eq!(assembly.counts.moved_rows, 8, "every row is kept");
    assert_eq!(assembly.counts.cancelled_rows, 0);
}

#[test]
fn two_purchases_a_few_seconds_apart_match_once_the_check_settles_them() {
    let mut rows = rows_of_1_62("a", T0);
    let second = [
        out("b-a", "USDT", "3.00", T0 + 25),
        out("b-b", "USD", "3.00", T0 + 26),
        into("b-c", "USD", "3.00", T0 + 26),
    ];
    rows.extend(second);
    let authorised = [
        auth("t-1", "L-1", T0, "1.62"),
        auth("t-2", "L-2", T0 + 25, "3.00"),
    ];
    let assembly = run(&authorised, &[], &rows);
    assert_eq!(
        legs(by_id(&assembly, "cev:acc-card:bybit:card:L-1")).len(),
        2
    );
    assert_eq!(
        legs(by_id(&assembly, "cev:acc-card:bybit:card:L-2")),
        vec![(CryptoDirection::Out, "USDT".into(), "3.00".into())]
    );
    assert!(assembly.unmatched.is_empty());
}

#[test]
fn a_purchase_without_rows_is_reported_not_made_an_operation() {
    let assembly = run(&[auth("t-1", "L-1", T0, "1.62")], &[], &[]);
    assert!(assembly.operations.is_empty());
    assert_eq!(assembly.unmatched.len(), 1);
    assert_eq!(assembly.unmatched[0].id, "cev:acc-card:bybit:card:L-1");
    assert!(assembly.unmatched[0].legs.is_empty());
    assert!(assembly.unmatched[0].purchase.is_some());
}

#[test]
fn a_row_that_matches_nothing_is_an_operation_of_its_own() {
    let rows = [
        out("cur-9", "USDT", "4.5", T0),
        into("cur-10", "BTC", "0.001", T0 + 60),
    ];
    let assembly = run(&[], &[], &rows);
    assert_eq!(assembly.operations.len(), 2);
    let moved = by_id(&assembly, "cev:acc-card:bybit:card-move:cur-9");
    assert!(moved.purchase.is_none());
    assert_eq!(moved.kind, CryptoTxKind::Transfer);
    assert_eq!(
        legs(moved),
        vec![(CryptoDirection::Out, "USDT".into(), "4.5".into())]
    );
    assert_eq!(
        by_id(&assembly, "cev:acc-card:bybit:card-move:cur-10").legs[0].direction,
        CryptoDirection::In
    );
}

#[test]
fn dollar_pairs_cancel_only_as_a_pair_of_equal_amounts_in_the_same_second() {
    let rows = [
        into("p-1", "USD", "2.00", T0),
        out("p-2", "USD", "2.00", T0),
        into("q-1", "USD", "3.00", T0),
        out("q-2", "USD", "2.50", T0),
        into("s-1", "USD", "2.00", T0 + 1),
        into("u-1", "USD", "7.00", T0),
        into("u-2", "USD", "7.00", T0),
        out("u-3", "USD", "7.00", T0),
    ];
    let assembly = run(&[], &[], &rows);
    let kept: BTreeSet<_> = assembly
        .operations
        .iter()
        .map(|event| event.id.as_str())
        .collect();
    assert_eq!(
        kept,
        BTreeSet::from([
            "cev:acc-card:bybit:card-move:q-1",
            "cev:acc-card:bybit:card-move:q-2",
            "cev:acc-card:bybit:card-move:s-1",
            "cev:acc-card:bybit:card-move:u-2"
        ])
    );
    assert_eq!(assembly.counts.cancelled_rows, 4);
}

#[test]
fn declined_zero_amount_and_reversed_records_make_no_purchase() {
    let mut declined = auth("t-1", "L-1", T0, "1.62");
    declined.trade_status = CardTradeStatus::Declined;
    let zero = auth("t-2", "L-2", T0, "0");
    let mut reversed = auth("t-3", "L-3", T0, "1.62");
    reversed.trade_status = CardTradeStatus::Reversed;
    let reversal = record(
        "t-4",
        CardSide::AuthorisationReversal,
        Some("L-4"),
        T0 + 9,
        "1.62",
    );
    let held = auth("t-5", "L-4", T0, "1.62");
    let assembly = run(
        &[declined, zero, reversed, reversal, held],
        &[],
        &rows_of_1_62("r", T0),
    );
    assert!(assembly.unmatched.is_empty());
    assert!(
        assembly
            .operations
            .iter()
            .all(|event| event.purchase.is_none())
    );
    assert_eq!(
        assembly.reversed,
        vec![
            "cev:acc-card:bybit:card:L-3".to_owned(),
            "cev:acc-card:bybit:card:L-4".to_owned()
        ]
    );
}

#[test]
fn a_pending_purchase_later_reversed_leaves_the_list_of_purchases_and_is_named() {
    let held = auth("t-1", "L-1", T0, "1.62");
    let before = run(std::slice::from_ref(&held), &[], &[]);
    assert_eq!(before.unmatched.len(), 1);
    let reversal = record(
        "t-2",
        CardSide::AuthorisationReversal,
        Some("L-1"),
        T0 + 9,
        "1.62",
    );
    let after = run(&[held, reversal], &[], &[]);
    assert!(after.unmatched.is_empty() && after.operations.is_empty());
    assert_eq!(
        after.reversed,
        vec!["cev:acc-card:bybit:card:L-1".to_owned()]
    );
}

fn refund(txn: &str, time_secs: i64, coin: &str, back: &str) -> CardRecord {
    let mut record = record(
        txn,
        CardSide::Refund,
        Some(&format!("R-{txn}")),
        time_secs,
        "1.65",
    );
    record.coins_back = Some(amount(back));
    record.coins_back_currency = Some(coin.into());
    record
}

#[test]
fn a_refund_takes_the_nearest_row_of_the_same_coin_and_amount_once() {
    let rows = [
        into("near", "USDT", "1.6269", T0 + 3_600),
        into("far", "USDT", "1.6269", T0 + 7_200),
        into("other-coin", "USDC", "1.6269", T0 + 3_600),
        into("other-sum", "USDT", "1.6270", T0 + 3_600),
        into("too-early", "USDT", "1.6269", T0 - 86_401),
    ];
    let first = [refund("r-1", T0 + 3_000, "USDT", "1.6269")];
    let assembly = run(&[], &first, &rows);
    let event = by_id(&assembly, "cev:acc-card:bybit:card-refund:r-1");
    assert_eq!(
        legs(event),
        vec![(CryptoDirection::In, "USDT".into(), "1.6269".into())]
    );
    assert_eq!(
        event.purchase.as_ref().unwrap().state,
        PurchaseState::Refund
    );
    assert!(
        assembly
            .operations
            .iter()
            .any(|event| event.id == "cev:acc-card:bybit:card-move:far")
    );
    assert!(
        assembly
            .operations
            .iter()
            .all(|event| event.id != "cev:acc-card:bybit:card-move:near")
    );

    let two = [
        refund("r-1", T0 + 3_000, "USDT", "1.6269"),
        refund("r-2", T0 + 3_100, "USDT", "1.6269"),
    ];
    let both = run(&[], &two, &rows);
    assert_eq!(both.counts.refunds, 2);
    assert!(
        both.operations
            .iter()
            .all(|event| event.id != "cev:acc-card:bybit:card-move:far")
    );

    let three = [
        refund("r-1", T0, "USDT", "1.6269"),
        refund("r-2", T0, "USDT", "1.6269"),
        refund("r-3", T0, "USDT", "1.6269"),
    ];
    let short = run(&[], &three, &rows);
    assert_eq!(short.counts.refunds, 2);
    assert_eq!(short.unmatched.len(), 1, "each row is used once");
}

#[test]
fn a_refund_dates_by_its_own_record_and_the_early_row_is_at_the_limit() {
    let rows = [into("edge", "USDT", "1.6", T0 + 500 - 86_400)];
    let assembly = run(&[], &[refund("r-1", T0 + 500, "USDT", "1.6")], &rows);
    assert_eq!(
        by_id(&assembly, "cev:acc-card:bybit:card-refund:r-1").time,
        "2026-01-01T00:08:20Z"
    );
}

#[test]
fn shuffled_input_gives_the_same_output() {
    let mut authorised = vec![
        auth("t-1", "L-1", T0, "1.62"),
        auth("t-2", "L-2", T0 + 25, "3.00"),
        auth("t-3", "L-3", T0 + 4_000, "9.99"),
    ];
    let mut settled = vec![
        cleared("c-1", "L-1", T0 + 90_000, "1.62"),
        refund("r-1", T0 + 5_000, "USDT", "1.6269"),
    ];
    let mut rows = rows_of_1_62("a", T0);
    rows.extend([
        out("b-a", "USDT", "3.00", T0 + 25),
        out("b-b", "USD", "3.00", T0 + 26),
        into("b-c", "USD", "3.00", T0 + 26),
        into("x-1", "USDT", "1.6269", T0 + 6_000),
        out("x-2", "BTC", "0.002", T0 + 9_000),
    ]);
    let forward = run(&authorised, &settled, &rows);
    authorised.reverse();
    settled.reverse();
    rows.reverse();
    let backward = run(&authorised, &settled, &rows);
    rows.rotate_left(3);
    authorised.rotate_left(1);
    let rotated = run(&authorised, &settled, &rows);
    assert_eq!(forward, backward);
    assert_eq!(forward, rotated);
    assert_eq!(forward.counts.purchases, 2);
}

struct NoPrices;

impl Prices for NoPrices {
    fn unit_usd(&self, _asset: &kopek_model::CryptoAsset, _time: &str, _event_id: &str) -> Quote {
        Quote::default()
    }
}

fn funded(asset: &str, value: &str) -> CryptoTx {
    let mut event = move_operation(
        ACCOUNT,
        &into(&format!("fund-{asset}"), asset, value, T0 - 1_000),
    )
    .unwrap();
    event.time = "2025-12-31T00:00:00Z".into();
    event
}

fn balance(events: &[CryptoTx], coin: &str) -> Amount {
    let views = overrides::apply(events, &[]);
    let own = BTreeSet::new();
    let ledger = fold(
        &views,
        &Inputs {
            own: &own,
            prices: &NoPrices,
            counts: &|_| true,
        },
    );
    ledger
        .balances
        .get(&(ACCOUNT.to_owned(), exchange_asset(coin).key()))
        .copied()
        .unwrap_or(Amount::ZERO)
}

#[test]
fn the_fold_of_a_purchase_reduces_both_coins_by_exactly_the_legs_and_a_refund_raises_one() {
    let assembly = run(
        &[auth("t-1", "L-1", T0, "1.62")],
        &[],
        &rows_of_1_62("r", T0),
    );
    let mut events = vec![funded("USDT", "10"), funded("USDC", "5")];
    assert_eq!(balance(&events, "USDT"), amount("10"));
    events.extend(assembly.operations.clone());
    assert_eq!(balance(&events, "USDT"), amount("9.00"));
    assert_eq!(balance(&events, "USDC"), amount("4.38"));
    assert_eq!(
        balance(&events, "USD"),
        Amount::ZERO,
        "the dollars passed through"
    );

    let back = run(
        &[],
        &[refund("r-1", T0 + 4_000, "USDT", "1.6269")],
        &[into("x", "USDT", "1.6269", T0 + 4_100)],
    );
    events.extend(back.operations);
    assert_eq!(balance(&events, "USDT"), amount("10.6269"));
}

#[test]
fn a_shop_that_clears_another_amount_keeps_the_coins_of_the_authorisation() {
    let tipped = cleared("t-2", "L-1", T0 + 90_000, "1.80");
    let assembly = run(
        &[auth("t-1", "L-1", T0, "1.62")],
        &[tipped],
        &rows_of_1_62("r", T0),
    );
    let event = by_id(&assembly, "cev:acc-card:bybit:card:L-1");
    assert_eq!(legs(event).len(), 2);
    let purchase = event.purchase.as_ref().unwrap();
    assert_eq!(purchase.state, PurchaseState::Cleared);
    assert_eq!(purchase.charged, Some(amount("1.80")));
    assert_eq!(assembly.counts.moved_rows, 0);
}

#[test]
fn an_overlong_shop_name_is_cut_and_the_purchase_stays() {
    let mut long = auth("t-1", "L-1", T0, "1.62");
    long.shop = Some("Ю".repeat(500));
    long.price_currency = Some("not a currency code at all".into());
    let assembly = run(&[long], &[], &rows_of_1_62("r", T0));
    let purchase = by_id(&assembly, "cev:acc-card:bybit:card:L-1")
        .purchase
        .clone()
        .unwrap();
    assert_eq!(purchase.shop.unwrap().chars().count(), 200);
    assert_eq!(purchase.price_currency, None);
}

#[test]
fn the_city_is_cut_like_the_shop_taken_from_the_authorisation_and_kept_out_of_debug() {
    let mut first = auth("t-1", "L-1", T0, "1.62");
    first.city = Some(format!("  {}  ", "Я".repeat(500)));
    let mut later = cleared("t-2", "L-1", T0 + 90_000, "1.62");
    later.city = None;
    let assembly = run(&[first], &[later], &rows_of_1_62("r", T0));
    let purchase = by_id(&assembly, "cev:acc-card:bybit:card:L-1")
        .purchase
        .clone()
        .unwrap();
    assert_eq!(
        purchase.city.as_deref().map(|text| text.chars().count()),
        Some(200)
    );
    assert!(!format!("{purchase:?}").contains('Я'));
}

#[test]
fn a_refund_that_names_the_purchase_s_lifecycle_does_not_overwrite_it() {
    let mut back = refund("r-1", T0 + 200_000, "USDT", "1.59");
    back.lifecycle_id = Some("L-1".into());
    let mut funding = rows_of_1_62("r", T0);
    funding.push(into("back", "USDT", "1.59", T0 + 200_500));
    let assembly = run(&[auth("t-1", "L-1", T0, "1.62")], &[back], &funding);
    assert_eq!(assembly.operations.len(), 2);
    assert_eq!(
        legs(by_id(&assembly, "cev:acc-card:bybit:card:L-1")).len(),
        2
    );
    assert_eq!(
        legs(by_id(&assembly, "cev:acc-card:bybit:card-refund:r-1")).len(),
        1
    );
}
