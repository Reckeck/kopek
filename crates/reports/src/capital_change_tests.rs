//! The capital over a period: the day before its start, its end or today, and the change between. Money is USD at
//! price 1; "now" is noon of 2026-12-18 UTC. Movements: salary 1000 on 5 October, rent 200 and salary 400 inside
//! November, rent 100 on 1 December. The holding is what the books hold today.

use chrono::NaiveDate;
use pretty_assertions::assert_eq;

use kopek_base::Amount;
use kopek_model::{AssetRef, Holding, StoreKind, VaultDoc};
use kopek_money::books::Books;
use kopek_testkit::builders::store;

use crate::budget_overview_tests::{Source, income, money, payment};
use crate::capital_change::{CapitalChange, capital_change};

const ZONE: &str = "UTC";
/// 2026-12-18 12:00 UTC.
const NOW: i64 = 1_797_681_600;

fn day(raw: &str) -> NaiveDate {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d").expect("a date")
}

fn doc() -> VaultDoc {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    let id = bank.id.clone();
    doc.transactions = vec![
        income(&id, "1000", "2026-10-05T09:00:00Z"),
        payment(&id, "200", &["rent"], "2026-11-10T09:00:00Z"),
        income(&id, "400", "2026-11-15T09:00:00Z"),
        payment(&id, "100", &["rent"], "2026-12-01T09:00:00Z"),
    ];
    doc.holdings = vec![Holding {
        id: "holding".into(),
        store_id: id,
        asset: AssetRef::fiat("USD", "US Dollar"),
        quantity: money("1100"),
        avg_cost: None,
    }];
    doc.stores = vec![bank];
    doc
}

fn change(from: &str, to: &str) -> CapitalChange {
    let source = Source(doc());
    capital_change(&Books::new(&source), day(from), day(to), NOW, ZONE)
}

fn amount(raw: &str) -> Amount {
    money(raw)
}

#[test]
fn a_period_with_movements_inside_and_outside_counts_only_up_to_its_ends() {
    let report = change("2026-11-01", "2026-11-30");
    assert_eq!(report.currency, "USD");
    assert_eq!(report.at_start, amount("1000"));
    assert_eq!(report.at_end, amount("1200"));
    assert_eq!(report.change, amount("200"));
    assert_eq!(report.change_pct, Some(amount("20")));
}

#[test]
fn the_last_day_of_the_period_counts_whole() {
    let report = change("2026-11-01", "2026-11-15");
    assert_eq!(report.at_end, amount("1200"));
    let report = change("2026-11-01", "2026-11-14");
    assert_eq!(report.at_end, amount("800"));
}

#[test]
fn a_zero_start_has_no_percentage() {
    let report = change("2026-10-05", "2026-10-31");
    assert_eq!(report.at_start, Amount::ZERO);
    assert_eq!(report.at_end, amount("1000"));
    assert_eq!(report.change, amount("1000"));
    assert_eq!(report.change_pct, None);
}

#[test]
fn a_period_ending_after_today_ends_with_today() {
    let report = change("2026-11-01", "2026-12-31");
    assert_eq!(report.at_end, amount("1100"));
    assert_eq!(report.change, amount("100"));
    assert_eq!(report.change_pct, Some(amount("10")));
}

#[test]
fn a_period_ending_today_ends_with_today() {
    let report = change("2026-12-01", "2026-12-18");
    assert_eq!(report.at_start, amount("1200"));
    assert_eq!(report.at_end, amount("1100"));
    assert_eq!(report.change, amount("-100"));
}
