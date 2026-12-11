//! The cashback a card rule proposes for one purchase (D7): percent of the paid amount, cut by the per-operation cap
//! and by what is left of the month's cap, nothing under the minimum or in an excluded category, converted into the
//! rule's pay asset at the rate of the day. Pure; the user edits the result per operation.

use chrono::{Datelike, Duration, NaiveDate};

use kopek_base::Amount;
use kopek_base::calendar::{Calendar, month_key};
use kopek_base::time::secs_or_now;
use kopek_model::{
    AssetRef, CashbackCap, CashbackProposal, CashbackRule, CashbackWindow, CategoryTree, Store,
    Transaction, VaultDoc,
};

use super::link::CashbackIndex;
use crate::interest::{calendar_of, tx_day};
use crate::rates::RateBook;

const PERCENT: u32 = 100;
/// A parent chain longer than this is a cycle in broken data.
const MAX_PARENTS: usize = 8;
/// The accrual is expected this many days either side of «purchase + delay».
const WINDOW_SLACK_DAYS: i64 = 5;

/// The purchase a proposal is asked for.
#[derive(Debug, Clone, Copy)]
pub struct PurchaseQuery<'query> {
    pub asset: &'query AssetRef,
    pub amount: Amount,
    pub categories: &'query [String],
    pub timestamp: &'query str,
    /// A purchase being edited: its own cashback does not count against the month cap.
    pub editing_tx: Option<&'query str>,
}

/// The store that carries the rule for `store_id`: the store itself, else the nearest parent (a card inherits the
/// rule of its bank wallet).
pub fn rule_owner<'doc>(
    doc: &'doc VaultDoc,
    store_id: &str,
) -> Option<(&'doc Store, &'doc CashbackRule)> {
    let mut current = doc.stores.iter().find(|store| store.id == store_id)?;
    for _ in 0..MAX_PARENTS {
        if let Some(rule) = &current.cashback {
            return Some((current, rule));
        }
        let parent = current.parent_id.as_deref()?;
        current = doc.stores.iter().find(|store| store.id == parent)?;
    }
    None
}

/// The user's day of a moment; a moment nobody can read counts as now.
fn local_day(calendar: &Calendar, timestamp: &str) -> NaiveDate {
    tx_day(calendar, timestamp).unwrap_or_else(|| calendar.date_of(secs_or_now(timestamp)))
}

fn month_of(calendar: &Calendar, timestamp: &str) -> String {
    month_key(local_day(calendar, timestamp))
}

/// The window an accrual `delay_days` after the purchase is expected in: that day give or take five, in the
/// user's days (`calendar`).
pub fn expected_window(
    calendar: &Calendar,
    timestamp: &str,
    delay_days: u32,
) -> Option<CashbackWindow> {
    let center = i64::from(delay_days);
    Some(CashbackWindow {
        earliest: day_after(calendar, timestamp, center - WINDOW_SLACK_DAYS)?,
        latest: day_after(calendar, timestamp, center + WINDOW_SLACK_DAYS)?,
    })
}

fn day_after(calendar: &Calendar, timestamp: &str, days: i64) -> Option<String> {
    let day = local_day(calendar, timestamp).checked_add_signed(Duration::days(days))?;
    Some(format!(
        "{:04}-{:02}-{:02}",
        day.year(),
        day.month(),
        day.day()
    ))
}

fn excluded(doc: &VaultDoc, rule: &CashbackRule, categories: &[String]) -> bool {
    let tree = CategoryTree::new(&doc.categories);
    rule.excluded_categories
        .iter()
        .any(|key| tree.covers(key, categories))
}

fn in_asset(
    book: &RateBook,
    amount: Amount,
    from: &AssetRef,
    to: &AssetRef,
    secs: i64,
) -> Option<Amount> {
    book.convert(amount, &from.symbol, &to.symbol, secs)
}

/// What the owner's purchases of the purchase's calendar month already earned, in `asset` (confirmed and expected,
/// the purchase being edited left out). A cashback without a rate to `asset` counts nothing.
fn earned_in_month(
    doc: &VaultDoc,
    book: &RateBook,
    owner: &Store,
    query: &PurchaseQuery<'_>,
) -> Amount {
    let calendar = calendar_of(doc);
    let month = month_of(&calendar, query.timestamp);
    let index = CashbackIndex::build(doc);
    let mut earned = Amount::ZERO;
    for purchase in &doc.transactions {
        let Transaction::Payment(payment) = purchase else {
            continue;
        };
        let meta = &payment.meta;
        if Some(meta.id.as_str()) == query.editing_tx
            || month_of(&calendar, &meta.timestamp) != month
            || rule_owner(doc, &payment.store_id).is_none_or(|(store, _)| store.id != owner.id)
        {
            continue;
        }
        let linked = index.of(&meta.id);
        let secs = secs_or_now(&meta.timestamp);
        let accruals = linked
            .confirmed
            .iter()
            .filter_map(|tx| match tx {
                Transaction::Topup(topup) => Some((topup.amount, &topup.asset)),
                _ => None,
            })
            .chain(
                linked
                    .expected
                    .iter()
                    .map(|item| (item.amount, &item.asset)),
            );
        for (amount, asset) in accruals {
            if let Some(value) = in_asset(book, amount, asset, query.asset, secs) {
                earned += value;
            }
        }
    }
    earned
}

/// The proposal of the rule of `store_id` for `query`; `None` when the card has no rule, the percent is 0, the
/// purchase is under the minimum or in an excluded category.
pub fn propose_cashback(
    doc: &VaultDoc,
    book: &RateBook,
    store_id: &str,
    query: &PurchaseQuery<'_>,
) -> Option<CashbackProposal> {
    let (owner, rule) = rule_owner(doc, store_id)?;
    if !rule.percent.is_positive()
        || !query.amount.is_positive()
        || rule.min_purchase.is_some_and(|min| query.amount < min)
        || excluded(doc, rule, query.categories)
    {
        return None;
    }
    let places = query.asset.minor_places();
    let mut amount = (query.amount * rule.percent / Amount::from(PERCENT)).round(places);
    let mut capped_by = None;
    if let Some(cap) = rule.per_operation_cap
        && amount > cap
    {
        amount = cap;
        capped_by = Some(CashbackCap::PerOperation);
    }
    if let Some(cap) = rule.per_month_cap {
        let left = (cap - earned_in_month(doc, book, owner, query)).max(Amount::ZERO);
        if amount > left {
            amount = left;
            capped_by = Some(CashbackCap::PerMonth);
        }
    }
    let target = rule
        .pay_asset
        .clone()
        .unwrap_or_else(|| query.asset.clone());
    let secs = secs_or_now(query.timestamp);
    let converted = in_asset(book, amount, query.asset, &target, secs);
    let (pay_amount, pay_asset) = match converted {
        Some(value) => (value.round(target.minor_places()), target),
        None => (amount, query.asset.clone()),
    };
    let expected_window = (rule.delay_days > 0)
        .then(|| expected_window(&calendar_of(doc), query.timestamp, rule.delay_days))
        .flatten();
    Some(CashbackProposal {
        amount_in_paid_asset: amount,
        amount: pay_amount,
        asset: pay_asset,
        store_id: rule
            .pay_store_id
            .clone()
            .unwrap_or_else(|| store_id.to_string()),
        expected_window,
        capped_by,
        no_rate: converted.is_none(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cashback::link::tests::{cashback_income, purchase};
    use kopek_model::{Category, CategoryGroup, FxPoint, PricePoint, StoreKind};

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn rule(percent: &str) -> CashbackRule {
        CashbackRule {
            percent: amount(percent),
            per_operation_cap: None,
            per_month_cap: None,
            min_purchase: None,
            excluded_categories: Vec::new(),
            pay_asset: None,
            pay_store_id: None,
            delay_days: 0,
        }
    }

    fn doc_with(rule: CashbackRule) -> VaultDoc {
        let mut doc = VaultDoc::default();
        let mut card = Store::new("Card", StoreKind::Bank, "#000");
        card.id = "card".into();
        card.cashback = Some(rule);
        doc.stores.push(card);
        doc
    }

    fn usd() -> AssetRef {
        AssetRef::fiat("USD", "US Dollar")
    }

    fn query<'query>(
        asset: &'query AssetRef,
        raw: &str,
        categories: &'query [String],
    ) -> PurchaseQuery<'query> {
        PurchaseQuery {
            asset,
            amount: amount(raw),
            categories,
            timestamp: "2026-12-01T12:00:00Z",
            editing_tx: None,
        }
    }

    fn empty_book() -> RateBook {
        RateBook::build(&VaultDoc::default(), Default::default())
    }

    fn propose(doc: &VaultDoc, raw: &str) -> Option<CashbackProposal> {
        let asset = usd();
        propose_cashback(doc, &empty_book(), "card", &query(&asset, raw, &[]))
    }

    #[test]
    fn percent_of_the_paid_amount() {
        let doc = doc_with(rule("3"));
        let got = propose(&doc, "100").unwrap();
        assert_eq!(got.amount, amount("3"));
        assert_eq!(got.amount_in_paid_asset, amount("3"));
        assert_eq!(got.store_id, "card");
        assert_eq!(got.capped_by, None);
        assert_eq!(got.expected_window, None, "delay 0 waits for nothing");
    }

    #[test]
    fn no_rule_or_zero_percent_proposes_nothing() {
        assert!(propose(&VaultDoc::default(), "100").is_none());
        assert!(propose(&doc_with(rule("0")), "100").is_none());
    }

    #[test]
    fn the_per_operation_cap_cuts_the_amount() {
        let mut capped = rule("10");
        capped.per_operation_cap = Some(amount("5"));
        let got = propose(&doc_with(capped), "100").unwrap();
        assert_eq!(got.amount, amount("5"));
        assert_eq!(got.capped_by, Some(CashbackCap::PerOperation));
    }

    #[test]
    fn the_month_cap_is_shared_by_the_purchases_of_that_month() {
        let mut capped = rule("10");
        capped.per_month_cap = Some(amount("12"));
        let mut doc = doc_with(capped);
        let mut first = purchase("p1");
        first.meta_mut().timestamp = "2026-12-02T10:00:00Z".into();
        let mut earned = cashback_income("c1", "p1");
        earned.meta_mut().timestamp = "2026-12-03T10:00:00Z".into();
        earned.meta_mut().id = "c1".into();
        if let Transaction::Topup(topup) = &mut earned {
            topup.amount = amount("9");
        }
        doc.transactions = vec![first, earned];
        let got = propose(&doc, "100").unwrap();
        assert_eq!(got.amount, amount("3"), "12 − 9 left of the month");
        assert_eq!(got.capped_by, Some(CashbackCap::PerMonth));
        let asset = usd();
        let mut again = query(&asset, "100", &[]);
        again.editing_tx = Some("p1");
        let editing = propose_cashback(&doc, &empty_book(), "card", &again).unwrap();
        assert_eq!(
            editing.amount,
            amount("10"),
            "the edited purchase's own cashback is free"
        );
    }

    fn capped_doc_with_a_purchase(zone: &str, purchased_at: &str) -> VaultDoc {
        let mut capped = rule("10");
        capped.per_month_cap = Some(amount("12"));
        let mut doc = doc_with(capped);
        doc.settings.schedule_timezone = Some(zone.into());
        let mut first = purchase("p1");
        first.meta_mut().timestamp = purchased_at.into();
        let mut earned = cashback_income("c1", "p1");
        if let Transaction::Topup(topup) = &mut earned {
            topup.amount = amount("9");
        }
        doc.transactions = vec![first, earned];
        doc
    }

    fn proposal_at(doc: &VaultDoc, timestamp: &str) -> CashbackProposal {
        let asset = usd();
        let mut ask = query(&asset, "100", &[]);
        ask.timestamp = timestamp;
        propose_cashback(doc, &empty_book(), "card", &ask).unwrap()
    }

    #[test]
    fn the_month_cap_is_cut_at_the_local_midnight_east_of_utc() {
        let doc = capped_doc_with_a_purchase("Asia/Bangkok", "2026-11-30T17:30:00Z");
        assert_eq!(
            proposal_at(&doc, "2026-12-15T10:00:00Z").amount,
            amount("3"),
            "the purchase of 00:30 on Dec 1 local is December's and uses the cap"
        );
        assert_eq!(
            proposal_at(&doc, "2026-11-30T16:30:00Z").amount,
            amount("10"),
            "23:30 on Nov 30 local is November: the December purchase does not count"
        );
    }

    #[test]
    fn the_month_cap_is_cut_at_the_local_midnight_west_of_utc() {
        let doc = capped_doc_with_a_purchase("America/New_York", "2026-12-01T03:30:00Z");
        assert_eq!(
            proposal_at(&doc, "2026-11-20T10:00:00Z").amount,
            amount("3"),
            "22:30 on Nov 30 local is November's"
        );
        assert_eq!(
            proposal_at(&doc, "2026-12-20T10:00:00Z").amount,
            amount("10")
        );
    }

    #[test]
    fn a_utc_vault_cuts_the_month_cap_at_the_utc_day() {
        let doc = capped_doc_with_a_purchase("", "2026-11-30T17:30:00Z");
        assert_eq!(
            proposal_at(&doc, "2026-12-15T10:00:00Z").amount,
            amount("10")
        );
        assert_eq!(
            proposal_at(&doc, "2026-11-30T18:30:00Z").amount,
            amount("3")
        );
    }

    #[test]
    fn the_expected_window_counts_from_the_local_day() {
        let bangkok = Calendar::new("Asia/Bangkok");
        let window = expected_window(&bangkok, "2026-12-31T20:00:00Z", 10).unwrap();
        assert_eq!(
            (window.earliest.as_str(), window.latest.as_str()),
            ("2027-01-06", "2027-01-16"),
            "03:00 on Jan 1 local + 10 days ± 5"
        );
        let utc = expected_window(&Calendar::default(), "2026-12-31T20:00:00Z", 10).unwrap();
        assert_eq!(utc.earliest, "2027-01-05");
    }

    #[test]
    fn another_month_does_not_use_up_the_cap() {
        let mut capped = rule("10");
        capped.per_month_cap = Some(amount("12"));
        let mut doc = doc_with(capped);
        let mut first = purchase("p1");
        first.meta_mut().timestamp = "2026-11-20T10:00:00Z".into();
        doc.transactions = vec![first, cashback_income("c1", "p1")];
        assert_eq!(propose(&doc, "100").unwrap().amount, amount("10"));
    }

    #[test]
    fn under_the_minimum_purchase_nothing_is_proposed() {
        let mut min = rule("5");
        min.min_purchase = Some(amount("20"));
        let doc = doc_with(min);
        assert!(propose(&doc, "19.99").is_none());
        assert!(propose(&doc, "20").is_some());
    }

    #[test]
    fn an_excluded_category_and_its_subcategory_earn_nothing() {
        let mut excluding = rule("5");
        excluding.excluded_categories = vec!["fuel".into()];
        let mut doc = doc_with(excluding);
        let child = Category {
            parent: Some("fuel".into()),
            ..Category::builtin("diesel", CategoryGroup::Daily)
        };
        doc.categories = vec![Category::builtin("fuel", CategoryGroup::Daily), child];
        let asset = usd();
        let ask = |categories: &[String]| {
            propose_cashback(
                &doc,
                &empty_book(),
                "card",
                &query(&asset, "100", categories),
            )
        };
        assert!(ask(&["fuel".to_string()]).is_none());
        assert!(
            ask(&["diesel".to_string()]).is_none(),
            "a parent excludes its subcategories"
        );
        assert!(ask(&["food".to_string()]).is_some());
    }

    fn book_usd_thb() -> RateBook {
        let mut doc = VaultDoc::default();
        doc.fx_cache.push(FxPoint {
            currency: "thb".into(),
            per_usd: amount("34"),
            ts: "2026-12-01T00:00:00Z".into(),
            source: "test".into(),
        });
        doc.price_cache.push(PricePoint {
            asset_key: "fiat:usd".into(),
            value_usd: amount("1"),
            ts: "2026-12-01T00:00:00Z".into(),
            source: "test".into(),
            change_24h_pct: None,
        });
        RateBook::build(&doc, Default::default())
    }

    #[test]
    fn the_amount_is_converted_into_the_pay_asset_and_the_pay_card() {
        let mut paying = rule("5");
        paying.pay_asset = Some(AssetRef::fiat("THB", "Thai Baht"));
        paying.pay_store_id = Some("bonus".into());
        paying.delay_days = 30;
        let doc = doc_with(paying);
        let asset = usd();
        let got =
            propose_cashback(&doc, &book_usd_thb(), "card", &query(&asset, "20", &[])).unwrap();
        assert_eq!(got.amount_in_paid_asset, amount("1"));
        assert_eq!(got.amount, amount("34"));
        assert_eq!(got.asset.symbol, "THB");
        assert_eq!(got.store_id, "bonus");
        assert!(!got.no_rate);
        let window = got.expected_window.unwrap();
        assert_eq!(window.earliest, "2026-12-26");
        assert_eq!(window.latest, "2027-01-05");
    }

    #[test]
    fn without_a_rate_the_paid_asset_is_shown_and_flagged() {
        let mut paying = rule("5");
        paying.pay_asset = Some(AssetRef::fiat("THB", "Thai Baht"));
        let doc = doc_with(paying);
        let got = propose(&doc, "20").unwrap();
        assert!(got.no_rate);
        assert_eq!(got.asset.symbol, "USD");
        assert_eq!(got.amount, amount("1"));
    }

    #[test]
    fn a_card_inherits_the_rule_of_its_wallet() {
        let mut doc = doc_with(rule("2"));
        let mut sub = Store::new("Sub", StoreKind::Bank, "#000");
        sub.id = "sub".into();
        sub.parent_id = Some("card".into());
        doc.stores.push(sub);
        let asset = usd();
        let got = propose_cashback(&doc, &empty_book(), "sub", &query(&asset, "100", &[])).unwrap();
        assert_eq!(got.amount, amount("2"));
        assert_eq!(
            got.store_id, "sub",
            "paid to the card of the purchase by default"
        );
    }
}
