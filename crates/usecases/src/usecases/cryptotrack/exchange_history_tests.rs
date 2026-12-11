//! Every value here is invented.

use super::*;
use crate::Amount;
use crate::cryptotrack::sources::bybit::exec_id_of;
use crate::model::cryptotrack::{CryptoOverride, CryptoTx, CryptoTxKind};
use crate::model::store::{ImportAccountRoute, ImportSettings, StoreKind};
use crate::model::transaction::{
    AdjustmentLine, AdjustmentTx, PriceStamp, Transaction, TxMeta, TxOrigin,
};
use crate::service::StoreExtras;
use kopek_model::{
    CardRecord, CardSide, CardTradeStatus, FundingDirection, FundingRow, PurchaseState,
};

/// 2026-01-01T00:00:00Z.
const T0: i64 = 1_767_225_600;
const DAY: i64 = 86_400;

pub(super) fn amount(text: &str) -> Amount {
    Amount::parse(text).unwrap()
}

pub(super) fn bybit() -> (tempfile::TempDir, Session, String) {
    let dir = tempfile::tempdir().unwrap();
    let mut vault = Session::create(dir.path().join("test.wallet"), "pw").unwrap();
    let wallet = crate::usecases::money::stores::create_store_with(
        &mut vault,
        "Bybit",
        StoreKind::Exchange,
        "#f0b90b",
        "",
        None,
        StoreExtras {
            provider: Some(crate::model::store::ExchangeProvider::Bybit),
            ..StoreExtras::default()
        },
    )
    .unwrap()
    .id;
    (dir, vault, wallet)
}

pub(super) fn file_bytes(dir: &tempfile::TempDir) -> Vec<u8> {
    std::fs::read(dir.path().join("test.wallet")).unwrap()
}

pub(super) fn row(
    cursor: &str,
    direction: FundingDirection,
    coin: &str,
    value: &str,
    at: i64,
) -> FundingRow {
    FundingRow {
        currency: coin.into(),
        direction,
        amount: amount(value),
        time_secs: at,
        kind: "fundingAccountRecordBybitCard".into(),
        kind_name: Some("Bybit Card".into()),
        cursor_id: cursor.into(),
    }
}

pub(super) fn plain(
    cursor: &str,
    direction: FundingDirection,
    coin: &str,
    value: &str,
    at: i64,
    name: &str,
) -> FundingRow {
    FundingRow {
        kind: format!("type-{name}"),
        kind_name: Some(name.into()),
        ..row(cursor, direction, coin, value, at)
    }
}

pub(super) fn deposit(cursor: &str, coin: &str, value: &str, at: i64) -> FundingRow {
    plain(cursor, FundingDirection::In, coin, value, at, "Deposit")
}

pub(super) fn record(txn: &str, side: CardSide, at: i64, charged: &str) -> CardRecord {
    CardRecord {
        txn_id: txn.into(),
        order_no: format!("order-{txn}"),
        side,
        trade_status: CardTradeStatus::Completed,
        status: Some(1),
        time_ms: at * 1000,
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
        lifecycle_id: Some("L-1".into()),
        crypto_sold: Some(true),
        coins_back: None,
        coins_back_currency: None,
    }
}

/// The rows of a purchase of `charged` dollars paid in one coin at `at`.
pub(super) fn paid_rows(prefix: &str, coin: &str, charged: &str, at: i64) -> Vec<FundingRow> {
    vec![
        row(
            &format!("{prefix}-a"),
            FundingDirection::Out,
            coin,
            charged,
            at - 1,
        ),
        row(
            &format!("{prefix}-b"),
            FundingDirection::In,
            "USD",
            charged,
            at + 1,
        ),
        row(
            &format!("{prefix}-c"),
            FundingDirection::Out,
            "USD",
            charged,
            at + 2,
        ),
    ]
}

pub(super) fn read(funding: Vec<FundingRow>, from: i64, to: i64) -> ExchangeHistoryRead {
    ExchangeHistoryRead {
        funding,
        from_secs: from,
        to_secs: to,
        ..ExchangeHistoryRead::default()
    }
}

pub(super) fn card_read(
    authorised: Vec<CardRecord>,
    cleared: Vec<CardRecord>,
    funding: Vec<FundingRow>,
) -> ExchangeHistoryRead {
    ExchangeHistoryRead {
        authorised,
        cleared,
        funding,
        from_secs: T0 - 30 * DAY,
        to_secs: T0 + 30 * DAY,
        ..ExchangeHistoryRead::default()
    }
}

pub(super) fn store(vault: &mut Session, wallet: &str, read: ExchangeHistoryRead) -> HistoryStored {
    store_exchange_history(vault, wallet, read, T0 + 60 * DAY).unwrap()
}

pub(super) fn events_of(vault: &Session, prefix: &str) -> Vec<CryptoTx> {
    vault
        .doc
        .crypto_events
        .iter()
        .filter(|event| exec_id_of(event).is_some_and(|id| id.starts_with(prefix)))
        .cloned()
        .collect()
}

pub(super) fn held(vault: &Session, store_id: &str, coin: &str) -> Option<Amount> {
    vault
        .doc
        .holdings
        .iter()
        .find(|holding| holding.store_id == store_id && holding.asset.symbol == coin)
        .map(|holding| holding.quantity)
}

pub(super) fn live(accounts: &[(&str, &[(&str, &str)])]) -> Vec<(String, Vec<CoinBalance>)> {
    accounts
        .iter()
        .map(|(account, coins)| {
            (
                (*account).to_string(),
                coins
                    .iter()
                    .map(|(coin, amount)| CoinBalance {
                        coin: (*coin).into(),
                        amount: (*amount).into(),
                    })
                    .collect(),
            )
        })
        .collect()
}

pub(super) fn reconcile(
    vault: &mut Session,
    wallet: &str,
    balances: &[(String, Vec<CoinBalance>)],
    day: i64,
) -> ModuleReconciled {
    reconcile_exchange_module(vault, wallet, balances, true, true, T0 + day * DAY).unwrap()
}

pub(super) fn set_settings(
    vault: &mut Session,
    wallet: &str,
    change: impl FnOnce(&mut ImportSettings),
) {
    let mut settings = ImportSettings::default();
    change(&mut settings);
    crate::usecases::cryptotrack::exchange_sync::set_import_settings(vault, wallet, settings)
        .unwrap();
}

#[test]
fn a_second_identical_pass_writes_nothing_to_disk() {
    let (dir, mut vault, wallet) = bybit();
    let mut funding = vec![deposit("d-1", "USDT", "100", T0 - DAY)];
    funding.extend(paid_rows("p", "USDT", "10.00", T0));
    let pass = || {
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![],
            funding.clone(),
        )
    };

    let first = store(&mut vault, &wallet, pass());
    assert_eq!((first.purchases, first.moves), (1, 1));
    let written = file_bytes(&dir);

    let second = store(&mut vault, &wallet, pass());
    assert_eq!(second, HistoryStored::default());
    assert_eq!(file_bytes(&dir), written, "nothing was written");
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("90")));
}

#[test]
fn pending_becomes_cleared_in_one_operation_and_the_balance_moves_once() {
    let (_dir, mut vault, wallet) = bybit();
    let mut funding = vec![deposit("d-1", "USDT", "100", T0 - DAY)];
    funding.extend(paid_rows("p", "USDT", "10.00", T0));
    store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![],
            funding.clone(),
        ),
    );
    let pending = events_of(&vault, "card:");
    assert_eq!(pending.len(), 1);
    assert_eq!(
        pending[0].purchase.as_ref().unwrap().state,
        PurchaseState::Pending
    );

    let stored = store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![record("t-2", CardSide::Cleared, T0 + DAY, "10.00")],
            funding,
        ),
    );
    assert_eq!((stored.updated, stored.added()), (1, 0));
    let cleared = events_of(&vault, "card:");
    assert_eq!(cleared.len(), 1);
    assert_eq!(cleared[0].id, pending[0].id);
    assert_eq!(
        cleared[0].purchase.as_ref().unwrap().state,
        PurchaseState::Cleared
    );
    assert_eq!(cleared[0].time, pending[0].time);
    assert_eq!(
        held(&vault, &wallet, "USDT"),
        Some(amount("90")),
        "paid once"
    );
}

#[test]
fn a_purchase_whose_rows_left_the_read_keeps_legs_and_time_and_takes_the_new_facts() {
    let (_dir, mut vault, wallet) = bybit();
    let mut funding = paid_rows("p", "USDT", "10.00", T0);
    funding.push(deposit("d-1", "USDT", "100", T0 - DAY));
    store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![],
            funding,
        ),
    );
    let before = events_of(&vault, "card:").remove(0);

    let later = store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![record("t-2", CardSide::Cleared, T0 + DAY, "10.00")],
            vec![deposit("d-1", "USDT", "100", T0 - DAY)],
        ),
    );
    assert_eq!((later.updated, later.not_matched, later.removed), (1, 0, 0));
    let after = events_of(&vault, "card:").remove(0);
    assert_eq!((&after.legs, &after.time), (&before.legs, &before.time));
    assert_eq!(after.purchase.unwrap().state, PurchaseState::Cleared);

    let mut stranger = record("t-9", CardSide::Cleared, T0, "7.00");
    stranger.lifecycle_id = Some("L-9".into());
    let other = store(
        &mut vault,
        &wallet,
        card_read(vec![], vec![stranger], vec![]),
    );
    assert_eq!((other.not_matched, other.added()), (1, 0));
    assert_eq!(
        events_of(&vault, "card:").len(),
        1,
        "not stored, only counted"
    );
}

#[test]
fn a_reversed_purchase_is_removed() {
    let (_dir, mut vault, wallet) = bybit();
    let mut funding = paid_rows("p", "USDT", "10.00", T0);
    funding.push(deposit("d-1", "USDT", "100", T0 - DAY));
    store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![],
            funding.clone(),
        ),
    );
    let reversal = record("t-3", CardSide::AuthorisationReversal, T0 + 60, "10.00");
    let stored = store(
        &mut vault,
        &wallet,
        card_read(
            vec![
                record("t-1", CardSide::Authorisation, T0, "10.00"),
                reversal,
            ],
            vec![],
            funding,
        ),
    );
    assert_eq!(stored.removed, 1);
    assert!(events_of(&vault, "card:").is_empty());
}

#[test]
fn a_conversion_read_by_halves_first_becomes_one_swap_and_the_half_goes() {
    let (_dir, mut vault, wallet) = bybit();
    let convert = |cursor: &str, direction, coin: &str, value: &str, at| {
        plain(cursor, direction, coin, value, at, "Convert")
    };
    let half = vec![convert("c2", FundingDirection::In, "USDT", "50", T0 + 1)];
    let first = store(&mut vault, &wallet, read(half, T0 - DAY, T0 + DAY));
    assert_eq!((first.moves, first.conversions), (1, 0));

    let whole = vec![
        convert("c1", FundingDirection::Out, "BTC", "0.001", T0),
        convert("c2", FundingDirection::In, "USDT", "50", T0 + 1),
    ];
    let second = store(&mut vault, &wallet, read(whole, T0 - 3 * DAY, T0 + DAY));
    assert_eq!((second.conversions, second.removed), (1, 1));
    let funds = events_of(&vault, "fund:");
    assert_eq!(funds.len(), 1);
    assert_eq!(funds[0].kind, CryptoTxKind::Swap);
}

#[test]
fn only_fund_and_card_move_operations_inside_the_window_are_judged() {
    let (_dir, mut vault, wallet) = bybit();
    let funding = vec![
        deposit("in-window", "USDT", "5", T0 + DAY),
        deposit("too-early", "USDT", "6", T0 - 2 * DAY),
        row("lonely", FundingDirection::In, "USDT", "3", T0 + DAY),
    ];
    let first = store(
        &mut vault,
        &wallet,
        read(funding, T0 - 3 * DAY, T0 + 2 * DAY),
    );
    assert_eq!(first.moves, 3);
    // A fill-like operation of the account, which must never be removed this way.
    let fill = bybit_event_like_a_fill(&mut vault, &wallet);

    let second = store(&mut vault, &wallet, read(vec![], T0 - DAY, T0 + 2 * DAY));
    assert_eq!(
        second.removed, 2,
        "the one inside the window and the card move"
    );
    let left: Vec<String> = vault
        .doc
        .crypto_events
        .iter()
        .map(|event| event.id.clone())
        .collect();
    assert_eq!(left.len(), 2);
    assert!(left.contains(&fill));
    assert!(
        events_of(&vault, "fund:")
            .iter()
            .all(|event| event.time.as_str() < "2026-01-01T00:00:00Z")
    );
}

/// Puts an operation with a plain exchange id (a fill) next to the history operations.
fn bybit_event_like_a_fill(vault: &mut Session, wallet: &str) -> String {
    let template = vault.doc.crypto_events[0].clone();
    let account = crate::cryptotrack::sources::bybit::account_id_for(wallet);
    let tracking = kopek_model::TrackingRef::ExchangeHistory {
        exchange: template_exchange(&template),
        exec_id: "fill-1".into(),
    };
    let mut fill = template;
    fill.id = crate::cryptotrack::engine::ids::event(&account, &tracking);
    fill.tracking = tracking;
    fill.time = "2026-01-01T12:00:00Z".into();
    let id = fill.id.clone();
    vault.doc.crypto_events.push(fill);
    id
}

fn template_exchange(event: &CryptoTx) -> String {
    match &event.tracking {
        kopek_model::TrackingRef::ExchangeHistory { exchange, .. } => exchange.clone(),
        other => panic!("not an exchange operation: {other:?}"),
    }
}

#[test]
fn an_override_survives_an_update_and_a_removal() {
    let (_dir, mut vault, wallet) = bybit();
    let mut funding = vec![deposit("d-1", "USDT", "100", T0 - DAY)];
    funding.extend(paid_rows("p", "USDT", "10.00", T0));
    store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![],
            funding.clone(),
        ),
    );
    let purchase = events_of(&vault, "card:").remove(0);
    let moved = events_of(&vault, "fund:").remove(0);
    for event in [&purchase, &moved] {
        vault.doc.crypto_overrides.push(CryptoOverride {
            id: format!("ov-{}", event.id),
            event_id: event.id.clone(),
            kind: None,
            comment: Some("mine".into()),
            categories: vec![],
            flow_id: None,
            contact_id: None,
            not_exchange: false,
            hidden: false,
            fiat_tx_id: None,
            attached: None,
            updated_at: "2026-01-02T00:00:00Z".into(),
        });
    }
    let overrides = vault.doc.crypto_overrides.clone();

    // The purchase is updated; the deposit no longer comes back and goes.
    let funding: Vec<FundingRow> = funding
        .into_iter()
        .filter(|row| row.cursor_id != "d-1")
        .collect();
    let stored = store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "10.00")],
            vec![record("t-2", CardSide::Cleared, T0 + DAY, "10.00")],
            funding,
        ),
    );
    assert_eq!((stored.updated, stored.removed), (1, 1));
    assert_eq!(
        vault.doc.crypto_overrides, overrides,
        "no correction is touched"
    );
}

#[test]
fn the_settings_apply_to_history_since_coins_skipped_funding_and_refused_ids() {
    let (_dir, mut vault, wallet) = bybit();
    let funding = vec![
        deposit("old", "USDT", "1", T0 - 10 * DAY),
        deposit("btc", "BTC", "0.5", T0),
        deposit("eth", "ETH", "2", T0),
        deposit("refused", "USDT", "9", T0),
    ];
    vault.doc.discarded_imports.push("fund:refused".into());
    set_settings(&mut vault, &wallet, |settings| {
        settings.coins = vec!["btc".into(), "usdt".into()];
        settings.since = Some("2025-12-30T00:00:00Z".into());
    });
    let stored = store(
        &mut vault,
        &wallet,
        read(funding.clone(), T0 - 20 * DAY, T0 + DAY),
    );
    assert_eq!((stored.moves, stored.left_out), (1, 3));
    assert!(events_of(&vault, "fund:")[0].legs[0].amount == amount("0.5"));

    set_settings(&mut vault, &wallet, |settings| {
        settings.accounts = vec![ImportAccountRoute {
            account: "FUND".into(),
            store_id: None,
        }];
    });
    let skipped = store(&mut vault, &wallet, read(funding, T0 - 20 * DAY, T0 + DAY));
    assert_eq!(skipped, HistoryStored::default());
    assert_eq!(
        events_of(&vault, "fund:").len(),
        1,
        "nothing read, nothing judged"
    );
}

#[test]
fn a_purchase_in_two_coins_is_stored_whole_when_one_coin_is_wanted() {
    let (_dir, mut vault, wallet) = bybit();
    set_settings(&mut vault, &wallet, |settings| {
        settings.coins = vec!["USDT".into()]
    });
    let funding = vec![
        row("a", FundingDirection::Out, "USDT", "1.00", T0 - 1),
        row("b", FundingDirection::Out, "BTC", "0.62", T0),
        row("c", FundingDirection::In, "USD", "1.62", T0 + 2),
        row("d", FundingDirection::Out, "USD", "1.62", T0 + 3),
    ];
    let stored = store(
        &mut vault,
        &wallet,
        card_read(
            vec![record("t-1", CardSide::Authorisation, T0, "1.62")],
            vec![],
            funding,
        ),
    );
    assert_eq!(stored.purchases, 1);
    assert_eq!(
        events_of(&vault, "card:")[0].legs.len(),
        2,
        "both coins, never half"
    );
}

#[test]
fn the_account_start_moves_back_when_an_older_operation_arrives() {
    let (_dir, mut vault, wallet) = bybit();
    store(
        &mut vault,
        &wallet,
        read(vec![deposit("late", "USDT", "5", T0)], T0 - DAY, T0 + DAY),
    );
    assert_eq!(
        vault.doc.crypto_accounts[0].created_at,
        "2026-01-01T00:00:00Z"
    );
    store(
        &mut vault,
        &wallet,
        read(
            vec![deposit("early", "USDT", "5", T0 - 5 * DAY)],
            T0 - 6 * DAY,
            T0 + DAY,
        ),
    );
    assert_eq!(
        vault.doc.crypto_accounts[0].created_at,
        "2025-12-27T00:00:00Z"
    );
}

#[test]
fn the_opening_is_written_once_and_the_module_then_equals_the_live_balance() {
    let (dir, mut vault, wallet) = bybit();
    store(
        &mut vault,
        &wallet,
        read(vec![deposit("d", "USDT", "90", T0)], T0 - DAY, T0 + DAY),
    );
    let balances = live(&[
        ("FUND", &[("USDT", "60")]),
        ("UNIFIED", &[("USDT", "40")]),
        ("EARN", &[("USDT", "5")]),
    ]);

    let first = reconcile(&mut vault, &wallet, &balances, 1);
    assert_eq!((first.openings, first.differences), (1, 0));
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("105")));
    let written = file_bytes(&dir);

    let again = reconcile(&mut vault, &wallet, &balances, 1);
    assert_eq!((again.openings, again.differences), (0, 0));
    assert_eq!(
        file_bytes(&dir),
        written,
        "nothing changed, nothing written"
    );
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("105")));
}

#[test]
fn a_later_unexplained_change_is_one_difference_of_the_day_replaced_not_stacked() {
    let (_dir, mut vault, wallet) = bybit();
    store(
        &mut vault,
        &wallet,
        read(vec![deposit("d", "USDT", "90", T0)], T0 - DAY, T0 + DAY),
    );
    reconcile(
        &mut vault,
        &wallet,
        &live(&[("UNIFIED", &[("USDT", "105")])]),
        1,
    );

    let day_two = reconcile(
        &mut vault,
        &wallet,
        &live(&[("UNIFIED", &[("USDT", "120")])]),
        2,
    );
    assert_eq!((day_two.openings, day_two.differences), (0, 1));
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("120")));

    reconcile(
        &mut vault,
        &wallet,
        &live(&[("UNIFIED", &[("USDT", "125")])]),
        2,
    );
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("125")));
    let differences = vault
        .doc
        .crypto_events
        .iter()
        .filter(|event| {
            crate::cryptotrack::engine::ids::adjustment(&event.id)
                == Some(crate::cryptotrack::engine::Adjustment::Reconciled)
        })
        .count();
    assert_eq!(differences, 1, "the same day replaces");
}

#[test]
fn an_interrupted_or_partial_read_never_touches_a_holding() {
    let (dir, mut vault, wallet) = bybit();
    store(
        &mut vault,
        &wallet,
        read(vec![deposit("d", "USDT", "90", T0)], T0 - DAY, T0 + DAY),
    );
    let written = file_bytes(&dir);
    let partial = live(&[("UNIFIED", &[("BTC", "1")])]);
    for (complete, history_complete) in [(false, true), (true, false), (false, false)] {
        let done = reconcile_exchange_module(
            &mut vault,
            &wallet,
            &partial,
            complete,
            history_complete,
            T0 + DAY,
        )
        .unwrap();
        assert_eq!(done, ModuleReconciled::default());
    }
    assert_eq!(file_bytes(&dir), written);
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("90")));

    let full = reconcile(&mut vault, &wallet, &partial, 1);
    assert_eq!(
        full.differences + full.openings,
        2,
        "a read in full also answers for a coin it lists no more"
    );
    assert_eq!(held(&vault, &wallet, "USDT"), None);
}

#[test]
fn a_coin_filter_a_skipped_account_and_a_negative_balance_are_handled_without_inventing() {
    let (_dir, mut vault, wallet) = bybit();
    store(
        &mut vault,
        &wallet,
        read(
            vec![deposit("d", "USDT", "90", T0), deposit("e", "ETH", "2", T0)],
            T0 - DAY,
            T0 + DAY,
        ),
    );
    set_settings(&mut vault, &wallet, |settings| {
        settings.coins = vec!["USDT".into(), "SOL".into()];
        settings.accounts = vec![ImportAccountRoute {
            account: "EARN".into(),
            store_id: None,
        }];
    });
    let balances = live(&[
        ("FUND", &[("USDT", "50"), ("ETH", "9"), ("SOL", "-3")]),
        ("UNIFIED", &[("USDT", "30")]),
        ("EARN", &[("USDT", "1000")]),
    ]);
    let done = reconcile(&mut vault, &wallet, &balances, 1);
    assert_eq!(done.left_out, vec!["SOL".to_string()]);
    assert_eq!(
        held(&vault, &wallet, "USDT"),
        Some(amount("80")),
        "Earn is skipped"
    );
    assert_eq!(
        held(&vault, &wallet, "ETH"),
        Some(amount("2")),
        "not in the filter"
    );
    assert_eq!(held(&vault, &wallet, "SOL"), None, "no invented quantity");
}

#[test]
fn nothing_happens_when_auto_reconcile_is_off_or_the_wallet_is_not_on_the_engine() {
    let (_dir, mut vault, wallet) = bybit();
    let balances = live(&[("UNIFIED", &[("USDT", "10")])]);
    assert_eq!(
        reconcile(&mut vault, &wallet, &balances, 1),
        ModuleReconciled::default()
    );
    assert!(vault.doc.crypto_events.is_empty());

    store(
        &mut vault,
        &wallet,
        read(vec![deposit("d", "USDT", "5", T0)], T0 - DAY, T0 + DAY),
    );
    set_settings(&mut vault, &wallet, |settings| {
        settings.auto_reconcile = false
    });
    assert_eq!(
        reconcile(&mut vault, &wallet, &balances, 1),
        ModuleReconciled::default()
    );
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("5")));
}

fn tree(vault: &mut Session, wallet: &str) -> [String; 3] {
    crate::usecases::cryptotrack::exchange_import::ensure_bybit_accounts(
        vault,
        wallet,
        ["Funding", "Unified", "Earn"],
    )
    .unwrap()
}

/// A hand-made holding of `quantity` of `coin` in `store`.
fn hand_made(vault: &mut Session, store: &str, coin: &str, quantity: &str) {
    let mut meta = TxMeta::new("hand made");
    meta.timestamp = "2026-01-01T00:00:00Z".into();
    meta.origin = TxOrigin::Manual;
    let asset = crate::cryptotrack::exchange_import::held_asset(&vault.doc, store, coin);
    crate::usecases::money::transactions::add_transaction(
        vault,
        Transaction::Adjustment(AdjustmentTx {
            meta,
            store_id: store.into(),
            lines: vec![AdjustmentLine {
                asset,
                before: Amount::ZERO,
                after: amount(quantity),
                price: PriceStamp::default(),
            }],
            fee: None,
        }),
    )
    .unwrap();
}

/// Before the module has compared its balance with the live one, a sub-account's own holding of
/// a coin is counted next to the module's row on the root. After it, the module's row is the whole
/// exchange and the sub-account's holding of the compared coins yields.
#[test]
fn a_sub_account_holding_counts_until_the_module_speaks_for_the_coin() {
    let (_dir, mut vault, wallet) = bybit();
    let [_, unified, _] = tree(&mut vault, &wallet);
    hand_made(&mut vault, &unified, "USDT", "50");
    hand_made(&mut vault, &unified, "SOL", "5");
    assert_eq!(held(&vault, &unified, "USDT"), Some(amount("50")));

    store(
        &mut vault,
        &wallet,
        read(vec![deposit("d", "USDT", "20", T0)], T0 - DAY, T0 + DAY),
    );
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("20")));
    assert_eq!(
        held(&vault, &unified, "USDT"),
        Some(amount("50")),
        "before: counted twice"
    );
    assert_eq!(vault.doc.crypto_accounts[0].speaks_for, None);

    set_settings(&mut vault, &wallet, |settings| {
        settings.auto_reconcile = false
    });
    let off = live(&[("UNIFIED", &[("USDT", "70")])]);
    reconcile(&mut vault, &wallet, &off, 1);
    assert_eq!(
        held(&vault, &unified, "USDT"),
        Some(amount("50")),
        "auto_reconcile off: nothing yields"
    );
    assert_eq!(vault.doc.crypto_accounts[0].speaks_for, None);

    set_settings(&mut vault, &wallet, |_| {});
    reconcile(&mut vault, &wallet, &off, 1);
    assert_eq!(held(&vault, &wallet, "USDT"), Some(amount("70")));
    assert_eq!(
        held(&vault, &unified, "USDT"),
        None,
        "after: the module speaks for it"
    );
    assert_eq!(
        held(&vault, &unified, "SOL"),
        None,
        "a coin held only in a child is covered too"
    );
    assert_eq!(
        held(&vault, &wallet, "SOL"),
        None,
        "and the exchange has none"
    );
    let speaks = vault.doc.crypto_accounts[0].speaks_for.clone().unwrap();
    assert_eq!(speaks.coins, vec!["SOL".to_string(), "USDT".to_string()]);

    let first = speaks.since.clone();
    reconcile(
        &mut vault,
        &wallet,
        &live(&[("UNIFIED", &[("USDT", "70")])]),
        3,
    );
    assert_eq!(
        vault.doc.crypto_accounts[0]
            .speaks_for
            .as_ref()
            .unwrap()
            .since,
        first
    );
}

#[test]
fn a_sub_account_of_a_skipped_account_and_a_coin_outside_the_filter_keep_their_holdings() {
    let (_dir, mut vault, wallet) = bybit();
    let [_, unified, earn] = tree(&mut vault, &wallet);
    hand_made(&mut vault, &unified, "USDT", "50");
    hand_made(&mut vault, &unified, "ETH", "2");
    hand_made(&mut vault, &earn, "USDT", "7");
    store(
        &mut vault,
        &wallet,
        read(vec![deposit("d", "USDT", "20", T0)], T0 - DAY, T0 + DAY),
    );
    set_settings(&mut vault, &wallet, |settings| {
        settings.coins = vec!["USDT".into()];
        settings.accounts = vec![ImportAccountRoute {
            account: "EARN".into(),
            store_id: None,
        }];
    });
    reconcile(
        &mut vault,
        &wallet,
        &live(&[("UNIFIED", &[("USDT", "30")])]),
        1,
    );
    assert_eq!(held(&vault, &unified, "USDT"), None);
    assert_eq!(
        held(&vault, &unified, "ETH"),
        Some(amount("2")),
        "outside the filter"
    );
    assert_eq!(
        held(&vault, &earn, "USDT"),
        Some(amount("7")),
        "the live sum leaves Earn out"
    );
}

#[test]
fn a_rejected_coin_is_left_out_and_never_stacks_an_adjustment() {
    let (dir, mut vault, wallet) = bybit();
    store(
        &mut vault,
        &wallet,
        read(
            vec![deposit("d", "USDT", "90", T0), deposit("e", "ETH", "1", T0)],
            T0 - DAY,
            T0 + DAY,
        ),
    );
    vault
        .doc
        .crypto_tokens
        .iter_mut()
        .find(|token| token.symbol == "ETH")
        .unwrap()
        .verdict = Some(crate::model::cryptotrack::TokenVerdict::Rejected);
    let balances = live(&[("UNIFIED", &[("USDT", "90"), ("ETH", "5")])]);

    let first = reconcile(&mut vault, &wallet, &balances, 1);
    assert_eq!((first.openings, first.differences), (0, 0));
    let written = file_bytes(&dir);
    reconcile(&mut vault, &wallet, &balances, 1);
    reconcile(&mut vault, &wallet, &balances, 2);
    assert_eq!(
        file_bytes(&dir),
        written,
        "two more passes, nothing written"
    );
    assert!(
        vault
            .doc
            .crypto_events
            .iter()
            .all(|event| { crate::cryptotrack::engine::ids::adjustment(&event.id).is_none() })
    );
    let speaks = vault.doc.crypto_accounts[0].speaks_for.clone().unwrap();
    assert_eq!(speaks.coins, vec!["USDT".to_string()]);
}
