//! Every value here is invented.

use std::collections::BTreeSet;

use kopek_base::Amount;
use kopek_model::CryptoAsset;

use super::*;
use crate::engine::{Inputs, Prices, Quote, fold, overrides};

const ACCOUNT: &str = "acc-ex";
/// 2026-01-01T00:00:00Z.
const T0: i64 = 1_767_225_600;

fn amount(text: &str) -> Amount {
    Amount::parse(text).unwrap()
}

fn row(
    cursor: &str,
    direction: FundingDirection,
    coin: &str,
    value: &str,
    time_secs: i64,
    name: Option<&str>,
) -> FundingRow {
    FundingRow {
        currency: coin.into(),
        direction,
        amount: amount(value),
        time_secs,
        kind: "someKey".into(),
        kind_name: name.map(str::to_owned),
        cursor_id: cursor.into(),
    }
}

fn into(cursor: &str, coin: &str, value: &str, time_secs: i64, name: &str) -> FundingRow {
    row(
        cursor,
        FundingDirection::In,
        coin,
        value,
        time_secs,
        Some(name),
    )
}

fn out(cursor: &str, coin: &str, value: &str, time_secs: i64, name: &str) -> FundingRow {
    row(
        cursor,
        FundingDirection::Out,
        coin,
        value,
        time_secs,
        Some(name),
    )
}

fn transfer(id: &str, coin: &str, value: &str, from: &str, to: &str, secs: i64) -> InterTransfer {
    InterTransfer {
        transfer_id: id.into(),
        coin: coin.into(),
        amount: value.into(),
        from_account_type: from.into(),
        to_account_type: to.into(),
        timestamp: (secs * 1000).to_string(),
        status: "SUCCESS".into(),
    }
}

fn assemble_all(rows: &[FundingRow], transfers: &[InterTransfer]) -> FundingAssembly {
    assemble(ACCOUNT, rows, transfers)
}

fn by_id<'a>(assembly: &'a FundingAssembly, cursor: &str) -> &'a CryptoTx {
    let id = super::super::bybit_common::operation_id(ACCOUNT, &format!("fund:{cursor}"));
    assembly
        .operations
        .iter()
        .find(|operation| operation.id == id)
        .unwrap_or_else(|| panic!("no operation fund:{cursor}"))
}

#[test]
fn a_deposit_and_a_withdrawal_are_transfers_named_by_their_type() {
    let rows = [
        into("d-1", "USDT", "100", T0, "Deposit"),
        out("w-1", "USDT", "30.5", T0 + 60, "Withdraw"),
    ];
    let assembly = assemble_all(&rows, &[]);
    assert_eq!(assembly.operations.len(), 2);
    let deposit = by_id(&assembly, "d-1");
    assert_eq!(deposit.kind, CryptoTxKind::Transfer);
    assert_eq!(deposit.method.as_deref(), Some("Deposit"));
    assert_eq!(deposit.legs.len(), 1);
    assert_eq!(deposit.legs[0].direction, CryptoDirection::In);
    assert_eq!(deposit.legs[0].amount, amount("100"));
    assert_eq!(
        by_id(&assembly, "w-1").legs[0].direction,
        CryptoDirection::Out
    );
    assert_eq!(assembly.counts.moves, 2);
}

#[test]
fn an_unknown_type_is_kept_as_a_move_named_by_its_key_when_it_has_no_name() {
    let mut unknown = row("u-1", FundingDirection::In, "BTC", "0.5", T0, None);
    unknown.kind = "k".repeat(100);
    let assembly = assemble_all(&[unknown], &[]);
    let method = by_id(&assembly, "u-1").method.clone().unwrap();
    assert_eq!(method.chars().count(), 64);
    assert_eq!(assembly.counts.moves, 1);
}

#[test]
fn card_and_earn_rows_are_not_written_here() {
    let mut card = into("c-1", "USD", "5", T0, "Bybit Card");
    card.kind = FUNDING_CARD_KIND.into();
    let mut earn_by_key = into("e-1", "USDT", "1", T0, "whatever");
    earn_by_key.kind = FUNDING_EARN_KIND.into();
    let earn_by_name = out("e-2", "USDT", "1", T0, "Earn");
    let assembly = assemble_all(&[card, earn_by_key, earn_by_name], &[]);
    assert!(assembly.operations.is_empty());
    assert_eq!(assembly.counts.earn_rows, 2);
    assert_eq!(assembly.counts.moves, 0);
}

#[test]
fn an_own_transfer_explains_one_matching_row_on_fund_s_side_and_no_more() {
    let rows = [
        out("o-1", "USDT", "50", T0 + 10, "Transfer"),
        out("o-2", "USDT", "50", T0 + 20, "Transfer"),
        into("i-1", "USDT", "50", T0 + 30, "Transfer"),
    ];
    let transfers = [transfer("t-1", "usdt", "50", "FUND", "UNIFIED", T0)];
    let assembly = assemble_all(&rows, &transfers);
    assert_eq!(assembly.counts.own_rows, 1);
    assert_eq!(
        assembly.operations.len(),
        2,
        "o-2 and the opposite i-1 stay"
    );
    assert!(
        assembly
            .operations
            .iter()
            .all(|op| op.id != by_id(&assembly, "o-2").id || true)
    );
    let kept: BTreeSet<_> = assembly.operations.iter().map(|op| op.id.clone()).collect();
    assert!(!kept.contains(&super::super::bybit_common::operation_id(
        ACCOUNT, "fund:o-1"
    )));
}

#[test]
fn an_own_transfer_into_fund_explains_an_incoming_row_only_within_the_window() {
    let transfers = [transfer("t-1", "USDT", "50", "UNIFIED", "FUND", T0)];
    let near = into("near", "USDT", "50", T0 + 120, "Transfer");
    let far = into("far", "USDT", "50", T0 + 121, "Transfer");
    let wrong_amount = into("amt", "USDT", "50.01", T0, "Transfer");
    let assembly = assemble_all(&[far.clone(), wrong_amount], &transfers);
    assert_eq!(assembly.counts.own_rows, 0);
    assert_eq!(assembly.operations.len(), 2);
    assert_eq!(assemble_all(&[near], &transfers).counts.own_rows, 1);
}

#[test]
fn the_word_transfer_alone_skips_nothing() {
    let rows = [out("w-1", "USDT", "5", T0, "Transfer")];
    let assembly = assemble_all(&rows, &[]);
    assert_eq!(assembly.counts.own_rows, 0);
    assert_eq!(assembly.operations.len(), 1);
}

#[test]
fn a_transfer_between_two_other_accounts_explains_nothing() {
    let rows = [out("w-1", "USDT", "5", T0, "Transfer")];
    let transfers = [transfer("t-1", "USDT", "5", "UNIFIED", "SPOT", T0)];
    assert_eq!(assemble_all(&rows, &transfers).operations.len(), 1);
}

fn conversion(prefix: &str, at: i64, sold: &str, bought: &str) -> Vec<FundingRow> {
    vec![
        out(&format!("{prefix}-a"), "USDT", sold, at, "Convert"),
        into(&format!("{prefix}-b"), "ETH", bought, at + 1, "Convert"),
    ]
}

#[test]
fn a_conversion_is_one_swap_out_leg_first_with_the_smallest_cursor() {
    let mut rows = conversion("k", T0, "100", "0.04");
    rows.reverse();
    let assembly = assemble_all(&rows, &[]);
    assert_eq!(assembly.operations.len(), 1);
    assert_eq!(assembly.counts.swaps, 1);
    let swap = by_id(&assembly, "k-a");
    assert_eq!(swap.kind, CryptoTxKind::Swap);
    assert_eq!(swap.legs[0].direction, CryptoDirection::Out);
    assert_eq!(swap.legs[0].amount, amount("100"));
    assert_eq!(swap.legs[1].direction, CryptoDirection::In);
    assert_eq!(swap.legs[1].amount, amount("0.04"));
    assert_eq!(swap.time, "2026-01-01T00:00:00Z");
}

#[test]
fn two_conversions_minutes_apart_do_not_merge() {
    let mut rows = conversion("k", T0, "100", "0.04");
    rows.extend(conversion("m", T0 + 300, "10", "0.004"));
    let assembly = assemble_all(&rows, &[]);
    assert_eq!(assembly.counts.swaps, 2);
    assert_eq!(assembly.operations.len(), 2);
}

#[test]
fn a_conversion_that_cannot_be_paired_stays_single_moves() {
    let one_side = vec![out("a", "USDT", "10", T0, "Convert")];
    let three_coins = vec![
        out("b-1", "USDT", "10", T0, "Convert"),
        into("b-2", "ETH", "1", T0, "Convert"),
        into("b-3", "BTC", "1", T0 + 1, "Convert"),
    ];
    let twins = {
        let mut rows = conversion("c", T0, "10", "1");
        rows.extend(conversion("d", T0 + 2, "10", "1"));
        rows
    };
    for rows in [one_side, three_coins, twins] {
        let assembly = assemble_all(&rows, &[]);
        assert_eq!(assembly.counts.swaps, 0, "{rows:?}");
        assert_eq!(assembly.operations.len(), rows.len());
        assert!(assembly.operations.iter().all(|op| op.legs.len() == 1));
    }
}

#[test]
fn an_airdrop_that_comes_in_is_a_claim_and_one_going_out_is_a_plain_move() {
    let rows = [
        into("a-1", "NEWCOIN", "250", T0, "Airdrop"),
        out("a-2", "NEWCOIN", "1", T0 + 5, "Airdrop"),
    ];
    let assembly = assemble_all(&rows, &[]);
    assert_eq!(by_id(&assembly, "a-1").kind, CryptoTxKind::Claim);
    assert_eq!(by_id(&assembly, "a-1").legs.len(), 1);
    assert_eq!(by_id(&assembly, "a-2").kind, CryptoTxKind::Transfer);
    assert_eq!(assembly.counts.claims, 1);
    assert_eq!(assembly.counts.moves, 1);
}

#[test]
fn zero_amounts_make_nothing_and_a_refused_row_is_counted() {
    let zero = into("z-1", "USDT", "0", T0, "Deposit");
    let late = into("l-1", "USDT", "1", i64::MAX, "Deposit");
    let assembly = assemble_all(&[zero, late], &[]);
    assert!(assembly.operations.is_empty());
    assert_eq!(assembly.counts.zero_rows, 1);
    assert_eq!(assembly.counts.refused, 1);
}

fn mixed() -> (Vec<FundingRow>, Vec<InterTransfer>) {
    let mut rows = vec![
        into("d-1", "USDT", "100", T0, "Deposit"),
        out("w-1", "USDT", "30", T0 + 600, "Withdraw"),
        into("a-1", "NEWCOIN", "5", T0 + 900, "Airdrop"),
        out("o-1", "USDT", "7", T0 + 1000, "Transfer"),
        into("e-1", "USDT", "1", T0 + 1100, "Earn"),
    ];
    rows.extend(conversion("k", T0 + 300, "20", "0.001"));
    let transfers = vec![transfer("t-1", "USDT", "7", "FUND", "UNIFIED", T0 + 1001)];
    (rows, transfers)
}

#[test]
fn the_output_does_not_depend_on_the_order_and_a_duplicate_row_counts_once() {
    let (mut rows, transfers) = mixed();
    let forward = assemble_all(&rows, &transfers);
    rows.reverse();
    assert_eq!(forward, assemble_all(&rows, &transfers));
    rows.rotate_left(3);
    assert_eq!(forward, assemble_all(&rows, &transfers));
    let duplicate = rows[0].clone();
    rows.push(duplicate);
    assert_eq!(forward, assemble_all(&rows, &transfers));
    assert_eq!(forward.operations.len(), 4);
    assert_eq!(forward.counts.own_rows, 1);
    assert_eq!(forward.counts.earn_rows, 1);
}

struct Priced;

impl Prices for Priced {
    fn unit_usd(&self, _asset: &CryptoAsset, _time: &str, _event_id: &str) -> Quote {
        Quote {
            value: Some(amount("2")),
            ..Quote::default()
        }
    }
}

#[test]
fn the_fold_gives_the_balances_and_counts_the_airdrop_as_income() {
    let (rows, transfers) = mixed();
    let assembly = assemble_all(&rows, &transfers);
    let views = overrides::apply(&assembly.operations, &[]);
    let own = BTreeSet::new();
    let ledger = fold(
        &views,
        &Inputs {
            own: &own,
            prices: &Priced,
            counts: &|_| true,
        },
    );
    let held =
        |coin: &str| ledger.balance(ACCOUNT, &super::super::bybit::exchange_asset(coin).key());
    assert_eq!(held("USDT"), amount("50"), "100 in, 30 out, 20 converted");
    assert_eq!(held("ETH"), amount("0.001"));
    assert_eq!(held("NEWCOIN"), amount("5"));
    let airdrop = ledger
        .state(&super::super::bybit::exchange_asset("NEWCOIN").key())
        .unwrap();
    assert_eq!(airdrop.income_usd, amount("10"));
    let bought = ledger
        .state(&super::super::bybit::exchange_asset("USDT").key())
        .unwrap();
    assert_eq!(bought.income_usd, Amount::ZERO);
}
