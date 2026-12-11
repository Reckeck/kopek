//! A card purchase of the crypto module is spending (card-fx D13-D17): the budget, the month flow, where-went and the
//! dashboard read one sum for one month, and the purchase moves no holding and no net worth.

use crate::model::store::StoreKind;
use crate::model::vault::DashPeriod;
use crate::planning::flows::{Basis, flows_for_basis};
use crate::reports::budget_overview::budget_overview;
use crate::reports::month_flow::month_flow;
use crate::reports::overview::{Report, ReportFilter, ReportKind};
use crate::reports::where_went::WhereKind;
use crate::service::Session;
use crate::service::test_support::*;
use crate::time::unix_secs;
use kopek_base::calendar::Calendar;
use kopek_model::{
    Chain, CryptoAccount, CryptoAsset, CryptoDirection, CryptoLeg, CryptoPurchase, CryptoTx,
    CryptoTxKind, PurchaseState, TokenId, TrackingRef,
};
use pretty_assertions::assert_eq;

pub(super) const NOW: &str = "2026-11-20T12:00:00Z";

pub(super) fn card_event(
    id: &str,
    time: &str,
    state: PurchaseState,
    direction: CryptoDirection,
) -> CryptoTx {
    CryptoTx {
        id: id.into(),
        chain: Chain::Fiat,
        account_id: "acc-1".into(),
        time: time.into(),
        block: None,
        from: String::new(),
        to: String::new(),
        legs: vec![CryptoLeg {
            direction,
            asset: CryptoAsset::Token(TokenId::new(Chain::Fiat, "USDT")),
            amount: amount("52"),
            counterparty: None,
        }],
        gas: None,
        protocol: None,
        method: None,
        kind: CryptoTxKind::Transfer,
        raw: None,
        purchase: Some(CryptoPurchase {
            price: Some(amount("50")),
            price_currency: Some("USD".into()),
            network_amount: Some(amount("50")),
            fee: Some(amount("2")),
            charged: Some(amount("52")),
            charged_currency: Some("USD".into()),
            shop: Some("Invented Market".into()),
            country: None,
            city: None,
            mcc: Some("5411".into()),
            points: None,
            state,
        }),
        tracking: TrackingRef::ExchangeHistory {
            exchange: "bybit".into(),
            exec_id: id.into(),
        },
    }
}

pub(super) fn vault_with_purchase(with_purchase: bool) -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    quote_usd(&mut vault);
    let hand = store(&mut vault, "Hand card", StoreKind::Bank, None);
    let wallet = store(&mut vault, "Crypto card", StoreKind::Bank, None);
    vault
        .doc
        .stores
        .iter_mut()
        .find(|candidate| candidate.id == wallet)
        .unwrap()
        .crypto_account_id = Some("acc-1".into());
    vault.doc.crypto_accounts.push(CryptoAccount::new(
        "acc-1",
        "Card",
        Chain::Fiat,
        "card",
        "2026-11-01T00:00:00Z",
    ));
    let mut spend = payment(&hand, "40", "groceries by hand");
    at(&mut spend, "2026-11-05T10:00:00Z");
    crate::usecases::money::transactions::add_transaction(&mut vault, spend).unwrap();
    let mut event = card_event(
        "card:A",
        "2026-11-10T10:00:00Z",
        PurchaseState::Cleared,
        CryptoDirection::Out,
    );
    if !with_purchase {
        event.purchase = None;
    }
    vault.doc.crypto_events.push(event);
    (dir, vault)
}

#[test]
fn the_budget_the_month_flow_where_went_and_the_dashboard_read_one_sum() {
    let (_dir, vault) = vault_with_purchase(true);
    let now = unix_secs(NOW).unwrap();
    let books = vault.books();
    let flow = month_flow(&books, "2026-11", Basis::Period, now, "UTC").unwrap();
    assert_eq!(
        flow.free.spent,
        amount("92"),
        "40 by hand and 50 + the 2 fee"
    );
    let budget = budget_overview(&books, "2026-11", Basis::Period, now, "UTC").unwrap();
    let groceries = budget
        .categories
        .iter()
        .find(|category| category.category_id == "groceries")
        .unwrap();
    assert_eq!(
        groceries.spent,
        amount("92"),
        "the purchase is groceries by its MCC"
    );
    let filter = ReportFilter {
        from: Some("2026-11".into()),
        to: Some("2026-11".into()),
        ..ReportFilter::default()
    };
    let Report::Where(report) =
        crate::reports::overview::report(&books, ReportKind::Where, &filter, now, "UTC").unwrap()
    else {
        panic!("a where report")
    };
    let spending = report
        .rows
        .iter()
        .find(|row| row.kind == WhereKind::Spending)
        .unwrap();
    assert_eq!(spending.value, amount("92"));
    let dashboard =
        crate::reports::dashboard::spending_overview(&books, DashPeriod::Month, now, "UTC");
    assert_eq!(dashboard.spent.value, amount("92"));
}

#[test]
fn a_purchase_moves_no_holding_and_no_net_worth() {
    let (_dir, mut vault) = vault_with_purchase(false);
    let holdings = vault.doc.holdings.clone();
    let transactions = vault.doc.transactions.clone();
    let worth = crate::usecases::money::capital::net_worth(&vault.books());
    vault.doc.crypto_events[0] = card_event(
        "card:A",
        "2026-11-10T10:00:00Z",
        PurchaseState::Cleared,
        CryptoDirection::Out,
    );
    assert_eq!(vault.books().crypto_purchases().payments.len(), 1);
    assert_eq!(vault.doc.holdings, holdings);
    assert_eq!(vault.doc.transactions, transactions);
    assert_eq!(
        crate::usecases::money::capital::net_worth(&vault.books()),
        worth
    );
}

#[test]
fn a_refund_lowers_the_month_it_came_back_in_and_leaves_the_purchase_month_alone() {
    let (_dir, mut vault) = vault_with_purchase(true);
    vault.doc.crypto_events.push(card_event(
        "card-refund:R",
        "2026-12-03T10:00:00Z",
        PurchaseState::Refund,
        CryptoDirection::In,
    ));
    let books = vault.books();
    let cal = Calendar::new("UTC");
    let month = |from: &str, to: &str| -> kopek_base::Amount {
        flows_for_basis(
            &books,
            &cal,
            "usd",
            unix_secs(from).unwrap(),
            unix_secs(to).unwrap(),
            Basis::Period,
        )
        .iter()
        .fold(kopek_base::Amount::ZERO, |sum, flow| sum + flow.value)
    };
    assert_eq!(
        month("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z"),
        amount("92")
    );
    assert_eq!(
        month("2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z"),
        amount("-52")
    );
}

/// Income 1000 and 500 moved to the exchange wallet, which is set aside (Investment).
fn vault_with_set_aside_wallet() -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = vault_with_purchase(false);
    let wallet_id = vault
        .doc
        .stores
        .iter()
        .find(|candidate| candidate.crypto_account_id.is_some())
        .unwrap()
        .id
        .clone();
    let hand_id = vault
        .doc
        .stores
        .iter()
        .find(|candidate| candidate.name == "Hand card")
        .unwrap()
        .id
        .clone();
    vault
        .doc
        .stores
        .iter_mut()
        .find(|candidate| candidate.id == wallet_id)
        .unwrap()
        .purpose = crate::model::store::Purpose::Investment;
    vault.doc.transactions.clear();
    let mut pay = income(&hand_id, "1000", "salary");
    at(&mut pay, "2026-11-02T10:00:00Z");
    let mut moved = transfer_between(
        kopek_model::AccountRef::Store(hand_id),
        kopek_model::AccountRef::Store(wallet_id),
        usd(),
        "500",
    );
    at(&mut moved, "2026-11-03T10:00:00Z");
    vault.doc.transactions.extend([pay, moved]);
    let mut event = card_event(
        "card:A",
        "2026-11-10T10:00:00Z",
        PurchaseState::Cleared,
        CryptoDirection::Out,
    );
    event.legs[0].amount = amount("100");
    if let Some(purchase) = event.purchase.as_mut() {
        purchase.fee = None;
        purchase.charged = Some(amount("100"));
        purchase.network_amount = Some(amount("100"));
    }
    vault.doc.crypto_events = vec![event];
    (dir, vault)
}

#[test]
fn a_purchase_from_a_set_aside_wallet_is_spending_and_comes_back_into_the_budget() {
    let (_dir, vault) = vault_with_set_aside_wallet();
    let now = unix_secs(NOW).unwrap();
    let books = vault.books();
    for basis in [Basis::Period, Basis::MoneyDate] {
        let summary =
            crate::planning::budget::month_summary_by(&books, "2026-11", "UTC", Some(basis))
                .unwrap();
        assert_eq!(summary.income, amount("1000"));
        assert_eq!(summary.daily, amount("100"), "spent");
        assert_eq!(summary.budget_out, amount("500"));
        assert_eq!(summary.budget_in, amount("100"));
        let flow = month_flow(&books, "2026-11", basis, now, "UTC").unwrap();
        assert_eq!(flow.free.spent, amount("100"));
        let other = flow
            .groups
            .iter()
            .find(|group| group.kind == crate::reports::month_flow::FlowGroupKind::Other)
            .unwrap();
        assert_eq!(
            other.actual,
            amount("400"),
            "set aside net of what came back"
        );
        let mut ids: Vec<&String> = other.rows.iter().flat_map(|row| &row.tx_ids).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), 2, "each operation once in the row");
    }
}

#[test]
fn a_refund_to_a_set_aside_wallet_gives_both_flows_negative() {
    let (_dir, mut vault) = vault_with_set_aside_wallet();
    let mut back = card_event(
        "card-refund:R",
        "2026-12-03T10:00:00Z",
        PurchaseState::Refund,
        CryptoDirection::In,
    );
    back.legs[0].amount = amount("30");
    vault.doc.crypto_events.push(back);
    let books = vault.books();
    let summary = crate::planning::budget::month_summary(&books, "2026-12", "UTC").unwrap();
    assert_eq!(summary.daily, amount("-30"));
    assert_eq!(summary.budget_in, amount("-30"));
}

#[test]
fn a_business_wallet_keeps_what_its_hand_made_payments_do() {
    let (_dir, mut vault) = vault_with_set_aside_wallet();
    vault
        .doc
        .stores
        .iter_mut()
        .find(|candidate| candidate.crypto_account_id.is_some())
        .unwrap()
        .business = true;
    let books = vault.books();
    let summary = crate::planning::budget::month_summary(&books, "2026-11", "UTC").unwrap();
    assert_eq!(
        (summary.daily, summary.budget_in),
        (amount("0"), amount("0"))
    );
}

fn refund_event(id: &str, time: &str, quantity: &str) -> CryptoTx {
    let mut back = card_event(id, time, PurchaseState::Refund, CryptoDirection::In);
    back.legs[0].amount = amount(quantity);
    back
}

/// December of the vault: the refund exceeds the purchases of its category (none) or does not (one of 52, 30 back).
fn december(exceeds: bool) -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = vault_with_purchase(true);
    vault.doc.transactions.clear();
    vault.doc.crypto_events.clear();
    if !exceeds {
        vault.doc.crypto_events.push(card_event(
            "card:D",
            "2026-12-02T10:00:00Z",
            PurchaseState::Cleared,
            CryptoDirection::Out,
        ));
    }
    let quantity = if exceeds { "52" } else { "30" };
    vault.doc.crypto_events.push(refund_event(
        "card-refund:R",
        "2026-12-03T10:00:00Z",
        quantity,
    ));
    for target in [
        kopek_model::BudgetTarget::Total,
        kopek_model::BudgetTarget::Category("groceries".into()),
    ] {
        vault.doc.budgets.push(kopek_model::Budget {
            id: format!("budget-{target:?}"),
            active: true,
            target,
            period: kopek_model::BudgetPeriod::Month,
            limit: amount("100"),
            currency: "usd".into(),
            warn: true,
        });
    }
    (dir, vault)
}

#[test]
fn a_refund_never_gives_a_negative_bar_a_negative_share_or_a_share_over_a_hundred() {
    for exceeds in [true, false] {
        let (_dir, vault) = december(exceeds);
        let now = unix_secs("2026-12-20T12:00:00Z").unwrap();
        let books = vault.books();
        let expected = if exceeds { "-52" } else { "22" };
        for status in crate::usecases::planning::budget::budget_status_by(&books, now, "UTC", None)
        {
            assert_eq!(status.spent, amount(expected), "the sum stays true");
            assert!(!status.used.is_negative(), "the bar starts at empty");
            assert_eq!(status.remaining, amount("100") - status.spent);
        }
        let filter = ReportFilter {
            from: Some("2026-12".into()),
            to: Some("2026-12".into()),
            ..ReportFilter::default()
        };
        let Report::Categories(report) =
            crate::reports::overview::report(&books, ReportKind::Categories, &filter, now, "UTC")
                .unwrap()
        else {
            panic!("a categories report")
        };
        for row in report.groups.iter().flat_map(|block| &block.rows) {
            assert!(
                row.share >= amount("0") && row.share <= amount("100"),
                "share {} of {}",
                row.share,
                row.key
            );
        }
        let report_insights =
            crate::reports::insights::report_insights(&Report::Categories(report));
        assert!(
            report_insights
                .iter()
                .all(|fact| fact.pct.is_none_or(|pct| !pct.is_negative()))
        );
        let flow = month_flow(&books, "2026-12", Basis::Period, now, "UTC").unwrap();
        assert_eq!(flow.free.spent, amount(expected));
        let budget = budget_overview(&books, "2026-12", Basis::Period, now, "UTC").unwrap();
        assert!(
            budget
                .categories
                .iter()
                .all(|row| row.spent == amount(expected))
        );
        let dashboard =
            crate::reports::dashboard::spending_overview(&books, DashPeriod::Month, now, "UTC");
        assert_eq!(dashboard.spent.value, amount(expected));
        let _ = crate::planning::daily_budget::daily_budget(&books, now, "UTC");
    }
}

fn thb_purchase(id: &str, currency: &str) -> CryptoTx {
    let mut event = card_event(
        id,
        "2026-11-10T10:00:00Z",
        PurchaseState::Cleared,
        CryptoDirection::Out,
    );
    event.legs[0].amount = amount("102");
    if let Some(purchase) = event.purchase.as_mut() {
        purchase.price = Some(amount("3465"));
        purchase.price_currency = Some(currency.into());
    }
    event
}

fn conversion_vault() -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = vault_with_purchase(false);
    vault.doc.fx_cache.push(kopek_model::FxPoint {
        currency: "thb".into(),
        per_usd: amount("35"),
        ts: "2026-11-01T00:00:00Z".into(),
        source: "test".into(),
    });
    vault.doc.crypto_events = vec![
        thb_purchase("card:A", "THB"),
        thb_purchase("card:J", "JPY"),
        refund_event("card-refund:R", "2026-11-12T10:00:00Z", "30"),
    ];
    (dir, vault)
}

fn november() -> (chrono::NaiveDate, chrono::NaiveDate) {
    (
        chrono::NaiveDate::from_ymd_opt(2026, 11, 1).unwrap(),
        chrono::NaiveDate::from_ymd_opt(2026, 11, 30).unwrap(),
    )
}

#[test]
fn the_conversion_report_has_the_purchase_with_its_loss_and_not_the_refund() {
    let (_dir, vault) = conversion_vault();
    let (from, to) = november();
    let report = crate::reports::conversion::conversion_report(&vault.books(), from, to, None);
    let ids: Vec<&str> = report
        .operations
        .iter()
        .map(|row| row.tx_id.as_str())
        .collect();
    assert!(ids.contains(&"card:A") && !ids.contains(&"card-refund:R"));
    let row = report
        .operations
        .iter()
        .find(|row| row.tx_id == "card:A")
        .unwrap();
    assert_eq!(
        row.status,
        crate::reports::conversion::ConversionStatus::Measured
    );
    assert_eq!(row.charged, amount("102"));
    assert_eq!(
        row.loss,
        Some(amount("105")),
        "3 USD (2 fee + 1 rate) in baht at 35"
    );
}

#[test]
fn a_purchase_without_a_market_rate_is_counted_apart() {
    let (_dir, vault) = conversion_vault();
    let (from, to) = november();
    let report = crate::reports::conversion::conversion_report(&vault.books(), from, to, None);
    let row = report
        .operations
        .iter()
        .find(|row| row.tx_id == "card:J")
        .unwrap();
    assert_eq!(
        row.status,
        crate::reports::conversion::ConversionStatus::NoRate
    );
    assert_eq!(report.total.no_rate, 1);
    assert_eq!(report.total.measured, 1);
}

#[test]
fn the_account_filter_keeps_the_wallet_and_drops_the_others() {
    let (_dir, vault) = conversion_vault();
    let (from, to) = november();
    let wallet = vault
        .doc
        .stores
        .iter()
        .find(|store| store.crypto_account_id.is_some())
        .unwrap();
    let mine: std::collections::HashSet<String> = [wallet.id.clone()].into();
    let other: std::collections::HashSet<String> = ["elsewhere".to_string()].into();
    let books = vault.books();
    let kept = crate::reports::conversion::conversion_report(&books, from, to, Some(&mine));
    assert_eq!(kept.by_account.len(), 1);
    assert_eq!(kept.by_account[0].store_id, wallet.id);
    let none = crate::reports::conversion::conversion_report(&books, from, to, Some(&other));
    assert!(none.operations.is_empty());
}

#[test]
fn the_cost_of_a_purchase_is_asked_by_its_event_id() {
    let (_dir, vault) = conversion_vault();
    let cost = crate::usecases::money::conversion::get_payment_cost(&vault, "card:A")
        .unwrap()
        .expect("a cost");
    assert_eq!(cost.price, amount("3465"));
    assert_eq!(cost.charged, amount("102"));
    assert!(crate::usecases::money::conversion::get_payment_cost(&vault, "card:none").is_err());
}
