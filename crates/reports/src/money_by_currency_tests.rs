//! Money by currency: the grouping per currency, the budget-currency value and share, a currency without a rate, the
//! everyday switch and what is not money. The budget currency is RUB at 100 per dollar, the baht 35 per dollar.

use kopek_base::Amount;
use kopek_model::{
    AssetRef, FxPoint, Holding, LiabilityKind, LiabilityTerms, Purpose, Store, StoreKind, VaultDoc,
};
use kopek_money::books::Books;
use kopek_testkit::builders::store;
use pretty_assertions::assert_eq;

use crate::budget_overview_tests::{Source, money};
use crate::money_by_currency::{MoneyByCurrency, money_by_currency};

/// 2026-11-20 12:00 UTC.
const NOW: i64 = 1_795_262_400;

fn holding(store: &Store, code: &str, raw: &str) -> Holding {
    Holding {
        id: format!("{}:{code}", store.id),
        store_id: store.id.clone(),
        asset: AssetRef::fiat(code, code),
        quantity: money(raw),
        avg_cost: None,
    }
}

fn rate(code: &str, per_usd: &str) -> FxPoint {
    FxPoint {
        currency: code.into(),
        per_usd: money(per_usd),
        ts: "2026-11-01T00:00:00Z".into(),
        source: "test".into(),
    }
}

fn with_purpose(mut store: Store, purpose: Purpose) -> Store {
    store.purpose = purpose;
    store
}

/// Bank (everyday): 50 000 ₽ and 1 000 $; Cash (everyday): 10 000 ₽ and 3 500 ฿; Deposit (savings): 30 000 ₽.
fn doc(extra: impl FnOnce(&mut VaultDoc)) -> VaultDoc {
    let bank = store("Bank", StoreKind::Bank);
    let cash = store("Cash", StoreKind::Cash);
    let deposit = with_purpose(store("Deposit", StoreKind::Bank), Purpose::Savings);
    let mut doc = VaultDoc::default();
    doc.settings.budget_currency = "rub".into();
    doc.fx_cache = vec![rate("rub", "100"), rate("thb", "35")];
    doc.holdings = vec![
        holding(&bank, "RUB", "50000"),
        holding(&bank, "USD", "1000"),
        holding(&cash, "RUB", "10000"),
        holding(&cash, "THB", "3500"),
        holding(&deposit, "RUB", "30000"),
    ];
    doc.stores = vec![bank, cash, deposit];
    extra(&mut doc);
    doc
}

fn read(doc: VaultDoc, everyday_only: bool) -> MoneyByCurrency {
    let source = Source(doc);
    money_by_currency(&Books::new(&source), everyday_only, NOW)
}

fn codes(report: &MoneyByCurrency) -> Vec<(&str, String)> {
    report
        .rows
        .iter()
        .map(|row| (row.currency.as_str(), row.amount.to_string()))
        .collect()
}

#[test]
fn money_is_grouped_per_currency_with_its_accounts() {
    let report = read(doc(|_| {}), false);
    assert_eq!(report.currency, "rub");
    assert_eq!(
        codes(&report),
        vec![
            ("usd", "1000".to_string()),
            ("rub", "90000".to_string()),
            ("thb", "3500".to_string()),
        ]
    );
    let rub = &report.rows[1];
    let accounts: Vec<(&str, String)> = rub
        .accounts
        .iter()
        .map(|account| (account.name.as_str(), account.amount.to_string()))
        .collect();
    assert_eq!(
        accounts,
        vec![
            ("Bank", "50000".to_string()),
            ("Deposit", "30000".to_string()),
            ("Cash", "10000".to_string()),
        ]
    );
}

#[test]
fn each_currency_is_worth_its_budget_value_and_share() {
    let report = read(doc(|_| {}), false);
    // 1000 $ = 100 000 ₽, 3500 ฿ = 100 $ = 10 000 ₽; the total is 200 000 ₽.
    assert_eq!(report.total, money("200000"));
    let values: Vec<(Option<Amount>, Option<Amount>)> = report
        .rows
        .iter()
        .map(|row| (row.value, row.share))
        .collect();
    assert_eq!(
        values,
        vec![
            (Some(money("100000")), Some(money("0.5"))),
            (Some(money("90000")), Some(money("0.45"))),
            (Some(money("10000")), Some(money("0.05"))),
        ]
    );
    assert_eq!(report.rows[0].accounts[0].value, Some(money("100000")));
}

#[test]
fn a_currency_without_a_rate_keeps_its_amount_and_stays_out_of_the_total() {
    let report = read(
        doc(|doc| {
            let bank = doc.stores[0].clone();
            doc.holdings.push(holding(&bank, "XAF", "700"));
        }),
        false,
    );
    let last = report.rows.last().expect("a row");
    assert_eq!(last.currency, "xaf");
    assert_eq!(last.amount, money("700"));
    assert_eq!((last.value, last.share), (None, None));
    assert_eq!(report.total, money("200000"));
}

#[test]
fn everyday_only_leaves_the_savings_accounts_out() {
    let report = read(doc(|_| {}), true);
    assert!(report.everyday_only);
    let rub = report
        .rows
        .iter()
        .find(|row| row.currency == "rub")
        .expect("rub");
    assert_eq!(rub.amount, money("60000"));
    assert!(rub.accounts.iter().all(|account| account.name != "Deposit"));
    assert_eq!(report.total, money("170000"));
}

#[test]
fn archived_property_debt_transit_and_coins_are_not_money() {
    let report = read(
        doc(|doc| {
            let mut archived = store("Old", StoreKind::Bank);
            archived.archived = true;
            let flat = store("Flat", StoreKind::Property);
            let loan = store("Loan", StoreKind::Liability);
            let mut card = store("Credit card", StoreKind::Bank);
            card.liability = Some(LiabilityTerms {
                kind: LiabilityKind::CreditCard,
                rate: None,
                limit: None,
                due_day: None,
                monthly_payment: None,
            });
            let transit = with_purpose(store("Tax reserve", StoreKind::Bank), Purpose::Transit);
            let wallet = store("Wallet", StoreKind::Crypto);
            doc.holdings.extend([
                holding(&archived, "RUB", "1"),
                holding(&flat, "RUB", "2"),
                holding(&loan, "RUB", "-3"),
                holding(&card, "RUB", "-4"),
                holding(&transit, "RUB", "5"),
            ]);
            doc.holdings.push(Holding {
                id: "btc".into(),
                store_id: wallet.id.clone(),
                asset: AssetRef::crypto(
                    "BTC",
                    "Bitcoin",
                    Some("bitcoin"),
                    kopek_model::Chain::Bitcoin,
                ),
                quantity: money("1"),
                avg_cost: None,
            });
            doc.stores
                .extend([archived, flat, loan, card, transit, wallet]);
        }),
        false,
    );
    assert_eq!(
        codes(&report),
        vec![
            ("usd", "1000".to_string()),
            ("rub", "90000".to_string()),
            ("thb", "3500".to_string()),
        ]
    );
}

#[test]
fn a_sub_account_is_named_after_its_parent() {
    let report = read(
        doc(|doc| {
            let bank_id = doc.stores[0].id.clone();
            let pocket = store("Pocket", StoreKind::Bank).with_parent(bank_id);
            doc.holdings.push(holding(&pocket, "THB", "350"));
            doc.stores.push(pocket);
        }),
        false,
    );
    let thb = report
        .rows
        .iter()
        .find(|row| row.currency == "thb")
        .expect("thb");
    assert_eq!(thb.accounts[1].name, "Bank · Pocket");
    assert_eq!(thb.amount, money("3850"));
}

#[test]
fn an_overdrawn_currency_lowers_the_total_but_takes_no_share() {
    let report = read(
        doc(|doc| {
            let bank = doc.stores[0].clone();
            doc.fx_cache.push(rate("eur", "0.5"));
            doc.holdings.push(holding(&bank, "EUR", "-100"));
        }),
        false,
    );
    assert_eq!(report.total, money("180000"));
    let shares: Vec<(&str, Option<Amount>)> = report
        .rows
        .iter()
        .map(|row| (row.currency.as_str(), row.share))
        .collect();
    assert_eq!(
        shares,
        vec![
            ("usd", Some(money("0.5"))),
            ("rub", Some(money("0.45"))),
            ("thb", Some(money("0.05"))),
            ("eur", None),
        ]
    );
}
