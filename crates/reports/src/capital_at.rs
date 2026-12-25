//! The capital by account at a past date: what every store held at the end of that day and what its subtree held,
//! valued in the base currency with the rates of that day. One call covers the whole store tree, so the Capital page
//! never asks per account. A date that is today or later is the live figure of the wallet tree, the same numbers.

use std::collections::HashMap;

use chrono::{Duration, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_base::time::secs_or_now;
use kopek_money::books::Books;
use kopek_money::portfolio::{StoreTreeNode, store_tree};
use kopek_money::rates::value_at;
use kopek_money::tree::subtree_ids;

use crate::overview::positions_at;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct StoreCapital {
    pub store_id: String,
    /// What the store itself held, in the base currency.
    pub own_base: Amount,
    /// Its own value plus every sub-account at any depth.
    pub subtree_base: Amount,
    /// The store's first operation is after the date: it did not exist yet and shows zero.
    pub not_open_yet: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CapitalAt {
    pub currency: String,
    /// The date asked, `YYYY-MM-DD`, capped at today.
    pub date: String,
    /// The date is today: the figures are the live wallet tree's.
    pub is_live: bool,
    /// Every store, archived ones included, in no particular order.
    pub stores: Vec<StoreCapital>,
}

/// Every store's capital at the end of `date` in the user's `zone`; a `date` after today is today.
pub fn capital_at(books: &Books<'_>, date: NaiveDate, now: i64, zone: &str) -> CapitalAt {
    let calendar = Calendar::new(zone);
    let today = calendar.date_of(now);
    let date = date.min(today);
    let currency = books.base_and_fx().0.to_owned();
    let is_live = date == today;
    let stores = if is_live {
        let mut rows = Vec::new();
        flatten_live(&store_tree(books), &mut rows);
        rows
    } else {
        let cutoff = calendar.start_of(date + Duration::days(1)) - 1;
        past_rows(books, &currency, cutoff)
    };
    CapitalAt {
        currency,
        date: date.format("%Y-%m-%d").to_string(),
        is_live,
        stores,
    }
}

fn flatten_live(nodes: &[StoreTreeNode], out: &mut Vec<StoreCapital>) {
    for node in nodes {
        out.push(StoreCapital {
            store_id: node.store.id.clone(),
            own_base: node.own_base,
            subtree_base: node.subtree_base,
            not_open_yet: false,
        });
        flatten_live(&node.children, out);
    }
}

fn past_rows(books: &Books<'_>, currency: &str, cutoff: i64) -> Vec<StoreCapital> {
    let doc = books.doc();
    let book = books.rate_book();
    let positions = positions_at(books, &[cutoff]).remove(0);
    let mut own: HashMap<&str, Amount> = HashMap::new();
    for ((store_id, _), (asset, quantity)) in &positions {
        *own.entry(store_id.as_str()).or_default() +=
            value_at(book, asset, *quantity, currency, cutoff);
    }
    let mut first_move: HashMap<String, i64> = HashMap::new();
    for tx in &doc.transactions {
        let secs = secs_or_now(&tx.meta().timestamp);
        for store_id in tx.store_ids() {
            let first = first_move.entry(store_id).or_insert(secs);
            *first = (*first).min(secs);
        }
    }
    let own_of = |store_id: &str| own.get(store_id).copied().unwrap_or(Amount::ZERO);
    doc.stores
        .iter()
        .map(|store| {
            let subtree = subtree_ids(doc, &store.id)
                .iter()
                .fold(own_of(&store.id), |sum, id| sum + own_of(id));
            StoreCapital {
                store_id: store.id.clone(),
                own_base: own_of(&store.id).round(2),
                subtree_base: subtree.round(2),
                not_open_yet: first_move
                    .get(&store.id)
                    .is_some_and(|first| *first > cutoff),
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    // The capital by account at a date. Money is USD at price 1 unless a test sets FX; "now" is noon of 2026-12-19 UTC.
    // Bank (a group) holds Card (1000 on 5 October, rent 200 on 10 November at 09:00); Cash opens on 1 December
    // with 50. The holdings are what the books hold today.

    use chrono::NaiveDate;
    use pretty_assertions::assert_eq;

    use kopek_model::{AssetRef, FxPoint, Holding, StoreKind, Transaction, VaultDoc};
    use kopek_money::books::Books;
    use kopek_money::portfolio::store_tree;
    use kopek_testkit::builders::store;

    use super::*;
    use crate::budget_overview_tests::{Source, income, money, payment};

    const ZONE: &str = "UTC";
    /// 2026-12-19 12:00 UTC.
    const NOW: i64 = 1_797_681_600;

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").expect("a date")
    }

    fn holding(store_id: &str, raw: &str) -> Holding {
        Holding {
            id: format!("holding-{store_id}"),
            store_id: store_id.into(),
            asset: AssetRef::fiat("USD", "US Dollar"),
            quantity: money(raw),
            avg_cost: None,
        }
    }

    fn doc() -> VaultDoc {
        let mut doc = VaultDoc::default();
        let mut bank = store("Bank", StoreKind::Bank);
        bank.id = "bank".into();
        let mut card = store("Card", StoreKind::Bank);
        card.id = "card".into();
        card.parent_id = Some("bank".into());
        let mut cash = store("Cash", StoreKind::Cash);
        cash.id = "cash".into();
        doc.transactions = vec![
            income("card", "1000", "2026-10-05T09:00:00Z"),
            payment("card", "200", &["rent"], "2026-11-10T09:00:00Z"),
            income("cash", "50", "2026-12-01T09:00:00Z"),
        ];
        doc.holdings = vec![holding("card", "800"), holding("cash", "50")];
        doc.stores = vec![bank, card, cash];
        doc
    }

    fn at_in(doc: VaultDoc, date: &str) -> CapitalAt {
        let source = Source(doc);
        capital_at(&Books::new(&source), day(date), NOW, ZONE)
    }

    fn at(date: &str) -> CapitalAt {
        at_in(doc(), date)
    }

    fn row(report: &CapitalAt, id: &str) -> StoreCapital {
        report
            .stores
            .iter()
            .find(|row| row.store_id == id)
            .cloned()
            .expect("a row")
    }

    #[test]
    fn the_cutoff_day_counts_whole_and_the_next_one_does_not_leak_in() {
        assert_eq!(row(&at("2026-11-09"), "card").own_base, money("1000"));
        assert_eq!(row(&at("2026-11-10"), "card").own_base, money("800"));
    }

    #[test]
    fn a_subtree_sums_its_children_at_any_depth() {
        let report = at("2026-11-20");
        assert_eq!(row(&report, "bank").own_base, money("0"));
        assert_eq!(row(&report, "bank").subtree_base, money("800"));
        assert_eq!(row(&report, "card").subtree_base, money("800"));
    }

    #[test]
    fn a_store_opened_after_the_date_is_zero_and_flagged() {
        let report = at("2026-11-30");
        let cash = row(&report, "cash");
        assert_eq!(cash.own_base, money("0"));
        assert!(cash.not_open_yet);
        assert!(!row(&report, "card").not_open_yet);
        assert!(!row(&at("2026-12-01"), "cash").not_open_yet);
        assert_eq!(row(&at("2026-12-01"), "cash").own_base, money("50"));
    }

    #[test]
    fn a_past_date_uses_the_rates_of_that_date() {
        let mut doc = doc();
        doc.stores.truncate(1);
        doc.stores[0].id = "bank".into();
        let Transaction::Topup(topup) = &mut doc.transactions[0] else {
            panic!("a top-up");
        };
        topup.store_id = "bank".into();
        topup.asset = AssetRef::fiat("EUR", "Euro");
        doc.transactions.truncate(1);
        doc.holdings.clear();
        for (per_usd, ts) in [
            ("0.5", "2026-10-01T00:00:00Z"),
            ("0.8", "2026-12-10T00:00:00Z"),
        ] {
            doc.fx_cache.push(FxPoint {
                currency: "eur".into(),
                per_usd: money(per_usd),
                ts: ts.into(),
                source: "test".into(),
            });
        }
        let october = at_in(doc.clone(), "2026-10-31");
        assert_eq!(row(&october, "bank").own_base, money("2000"));
        let december = at_in(doc, "2026-12-15");
        assert_eq!(row(&december, "bank").own_base, money("1250"));
    }

    #[test]
    fn today_and_later_dates_are_the_live_figures() {
        let live = at("2026-12-19");
        assert!(live.is_live);
        assert_eq!(live, at("2027-03-01"));
        assert_eq!(live.date, "2026-12-19");
        let source = Source(doc());
        let tree = store_tree(&Books::new(&source));
        for node in &tree {
            let found = row(&live, &node.store.id);
            assert_eq!(found.own_base, node.own_base);
            assert_eq!(found.subtree_base, node.subtree_base);
        }
        assert_eq!(row(&live, "card").own_base, money("800"));
        assert_eq!(row(&live, "bank").subtree_base, money("800"));
        assert!(!at("2026-12-18").is_live);
    }

    #[test]
    fn the_yesterday_figures_match_the_live_ones_when_nothing_moved() {
        let yesterday = at("2026-12-18");
        let live = at("2026-12-19");
        for row_live in &live.stores {
            let past = row(&yesterday, &row_live.store_id);
            assert_eq!(past.own_base, row_live.own_base);
            assert_eq!(past.subtree_base, row_live.subtree_base);
        }
    }
}
