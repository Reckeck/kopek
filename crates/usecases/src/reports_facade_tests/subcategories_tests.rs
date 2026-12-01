//! The counting rule of subcategories (spec «Subcategories»): an operation
//! counts once in every category it carries and once in the parent of each
//! of those — in the categories report, where-went, limits and the list filter.

use kopek_reports::overview::*;
use kopek_reports::where_went::WhereKind;
use pretty_assertions::assert_eq;

use crate::model::category::CategoryGroup;
use crate::model::planning::{BudgetPeriod, BudgetTarget};
use crate::model::store::StoreKind;
use crate::money::ledger::TxFilter;
use crate::service::Session;
use crate::service::test_support::*;
use crate::time::unix_secs;
use crate::usecases::household::categories as scenarios;

const NOW: &str = "2026-06-15T12:00:00Z";

fn secs(iso: &str) -> i64 {
    unix_secs(iso).unwrap()
}

fn spend(vault: &mut Session, store: &str, sum: &str, categories: &[&str]) {
    let mut tx = payment(store, sum, "spend");
    tx.meta_mut().categories = categories.iter().map(|key| key.to_string()).collect();
    at(&mut tx, "2026-03-10T10:00:00Z");
    crate::usecases::money::transactions::add_transaction(vault, tx).unwrap();
}

/// Groceries › Water, Bread; Transport › Taxi, Metro; Gifts on top.
/// March: groceries 100 · water+bread 30 · water 20 · water+gifts 50 · taxi+metro 40.
fn march() -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    quote_usd(&mut vault);
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    for (name, parent) in [
        ("Water", "groceries"),
        ("Bread", "groceries"),
        ("Metro", "transport"),
    ] {
        scenarios::create_category_in(
            &mut vault,
            None,
            name,
            CategoryGroup::Daily,
            None,
            Some(parent),
        )
        .unwrap();
    }
    scenarios::move_category(&mut vault, "taxi", Some("transport")).unwrap();
    spend(&mut vault, &card, "100", &["groceries"]);
    spend(&mut vault, &card, "30", &["water", "bread"]);
    spend(&mut vault, &card, "20", &["water"]);
    spend(&mut vault, &card, "50", &["water", "gifts"]);
    spend(&mut vault, &card, "40", &["taxi", "metro"]);
    (dir, vault)
}

fn report(vault: &Session, kind: ReportKind) -> Report {
    let filter = ReportFilter {
        from: Some("2026-03".into()),
        to: Some("2026-03".into()),
        ..ReportFilter::default()
    };
    crate::reports::overview::report(&vault.books(), kind, &filter, secs(NOW), "UTC").unwrap()
}

#[test]
fn a_parent_counts_each_operation_once_and_its_children_may_overlap() {
    let (_dir, vault) = march();
    let Report::Categories(report) = report(&vault, ReportKind::Categories) else {
        panic!()
    };
    let daily = report
        .groups
        .iter()
        .find(|block| block.group == Some(CategoryGroup::Daily))
        .unwrap();
    let row = |key: &str| daily.rows.iter().find(|row| row.key == key).unwrap();

    assert_eq!(daily.total, amount("240"), "each operation once");
    assert!(daily.overlap, "water+gifts counts in two top-level rows");
    assert_eq!(row("groceries").total, amount("200"));
    assert_eq!(row("groceries").direct, amount("100"));
    assert!(!row("groceries").children_overlap);
    assert_eq!(row("water").total, amount("100"));
    assert_eq!(row("water").parent.as_deref(), Some("groceries"));
    assert_eq!(row("transport").total, amount("40"));
    assert!(row("transport").children_overlap, "taxi 40 + metro 40 > 40");
    let order: Vec<&str> = daily.rows.iter().map(|row| row.key.as_str()).collect();
    assert_eq!(
        order,
        vec![
            "groceries",
            "water",
            "bread",
            "gifts",
            "transport",
            "metro",
            "taxi"
        ]
    );
    let top: Vec<&str> = report.top.iter().map(|row| row.key.as_str()).collect();
    assert_eq!(
        top,
        vec!["groceries", "gifts", "transport"],
        "top-level only"
    );
    insta::assert_json_snapshot!(daily);
}

#[test]
fn where_it_went_lists_top_level_categories_once_per_operation() {
    let (_dir, vault) = march();
    let Report::Where(report) = report(&vault, ReportKind::Where) else {
        panic!()
    };
    let spending = report
        .rows
        .iter()
        .find(|row| row.kind == WhereKind::Spending)
        .unwrap();
    assert_eq!(spending.value, amount("240"));
    assert_eq!(spending.count, 5);
    assert!(spending.overlap);
    let items: Vec<(&str, Option<crate::Amount>)> = spending
        .items
        .iter()
        .map(|item| (item.label.as_str(), item.value))
        .collect();
    assert_eq!(
        items,
        vec![
            ("groceries", Some(amount("200"))),
            ("gifts", Some(amount("50"))),
            ("transport", Some(amount("40"))),
        ]
    );
}

#[test]
fn a_parents_limit_covers_its_children_and_a_child_may_have_its_own() {
    let (_dir, mut vault) = march();
    for key in ["groceries", "water"] {
        crate::usecases::planning::budget::create_budget(
            &mut vault,
            crate::planning::budget::BudgetDraft {
                active: true,
                target: BudgetTarget::Category(key.into()),
                period: BudgetPeriod::Month,
                limit: amount("500"),
                currency: "usd".into(),
                warn: false,
            },
        )
        .unwrap();
    }
    let status = crate::usecases::planning::budget::budget_status(
        &vault.books(),
        secs("2026-03-20T00:00:00Z"),
        "UTC",
    );
    let spent = |key: &str| {
        status
            .iter()
            .find(|row| row.budget.target == BudgetTarget::Category(key.into()))
            .unwrap()
            .spent
    };
    assert_eq!(spent("groceries"), amount("200"));
    assert_eq!(spent("water"), amount("100"));
}

#[test]
fn the_list_filter_counts_as_the_report_does() {
    let (_dir, vault) = march();
    let count = |category: &str, exact: bool| {
        let filter = TxFilter {
            category: Some(category.into()),
            category_exact: exact,
            ..TxFilter::default()
        };
        crate::usecases::household::ledger::list_transactions(&vault, &filter, "UTC")
            .unwrap()
            .len()
    };
    assert_eq!(count("groceries", false), 4);
    assert_eq!(count("groceries", true), 1, "«Без подкатегории»");
    assert_eq!(count("water", false), 3);
    assert_eq!(count("gifts", false), 1, "not only the first category");
}
