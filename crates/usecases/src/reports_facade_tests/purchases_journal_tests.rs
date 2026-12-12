//! The card purchases of the crypto module in the journal and the search (purchases-journal J1-J5): invented values
//! only. The fixture holds a payment by hand of 40 USD on 5 November and a card purchase of 50 + 2 fee on 10 November,
//! both groceries.

use super::crypto_purchase_spending_tests::{NOW, card_event, vault_with_purchase};
use crate::ipc_contract::TxPage;
use crate::money::ledger::TxFilter;
use crate::planning::flows::Basis;
use crate::reports::budget_overview::budget_overview;
use crate::service::Session;
use crate::service::test_support::*;
use crate::time::unix_secs;
use crate::usecases::household::ledger::{
    journal_page, list_transactions_page, search_operations, transactions_csv,
};
use kopek_model::{CryptoDirection, PurchaseState, TxKind};
use pretty_assertions::assert_eq;

fn november(patch: impl FnOnce(&mut TxFilter)) -> TxFilter {
    let mut filter = TxFilter {
        from: Some("2026-11-01".into()),
        to: Some("2026-11-30".into()),
        ..TxFilter::default()
    };
    patch(&mut filter);
    filter
}

fn page(vault: &Session, filter: &TxFilter) -> TxPage {
    journal_page(vault, filter, 0, None, true, "UTC").unwrap()
}

/// The page's rows in order: a purchase by its event id, an operation by its comment.
fn rows(page: &TxPage) -> Vec<String> {
    let mut out: Vec<String> = page
        .items
        .iter()
        .map(|tx| tx.meta().comment.clone())
        .collect();
    for placed in &page.purchases {
        out.insert(placed.at as usize, placed.row.event_id.clone());
    }
    out
}

#[test]
fn the_journal_holds_the_purchase_in_its_place_and_never_as_a_vault_record() {
    let (_dir, vault) = vault_with_purchase(true);
    let merged = page(&vault, &november(|_| ()));
    assert_eq!(rows(&merged), ["card:A", "groceries by hand"]);
    assert_eq!(merged.total, 2);
    assert_eq!(
        merged.items.len(),
        1,
        "items are the vault's own operations"
    );
    let row = &merged.purchases[0].row;
    assert_eq!(
        (row.value, row.value_base),
        (Some(amount("52")), Some(amount("52")))
    );

    let plain = list_transactions_page(&vault, &november(|_| ()), 0, 10, "UTC").unwrap();
    assert_eq!((plain.total, plain.purchases.len()), (1, 0));
    assert_eq!(
        serde_json::to_value(&plain).unwrap().get("purchases"),
        None,
        "a reader that did not ask sees the old shape"
    );
}

#[test]
fn the_core_cuts_the_merged_list_page_by_page() {
    let (_dir, mut vault) = vault_with_purchase(true);
    vault.doc.crypto_events.push(card_event(
        "card:B",
        "2026-11-01T10:00:00Z",
        PurchaseState::Cleared,
        CryptoDirection::Out,
    ));
    let filter = november(|_| ());
    let cut =
        |offset, limit| journal_page(&vault, &filter, offset, Some(limit), true, "UTC").unwrap();
    assert_eq!(rows(&cut(0, 1)), ["card:A"]);
    assert_eq!(rows(&cut(1, 1)), ["groceries by hand"]);
    assert_eq!(rows(&cut(2, 5)), ["card:B"]);
    assert_eq!(cut(2, 5).purchases[0].at, 0, "the place is on its own page");
    assert!(rows(&cut(9, 5)).is_empty());
    assert_eq!(cut(9, 5).total, 3);
}

#[test]
fn all_operations_of_a_category_and_month_sum_to_the_budget_figure() {
    let (_dir, vault) = vault_with_purchase(true);
    let books = vault.books();
    let budget = budget_overview(
        &books,
        "2026-11",
        Basis::Period,
        unix_secs(NOW).unwrap(),
        "UTC",
    )
    .unwrap()
    .categories
    .into_iter()
    .find(|category| category.category_id == "groceries")
    .unwrap()
    .spent;
    let listed = page(
        &vault,
        &november(|filter| filter.category = Some("groceries".into())),
    );
    let own: kopek_base::Amount = listed
        .items
        .iter()
        .map(|tx| match tx {
            kopek_model::Transaction::Payment(payment) => payment.amount,
            _ => amount("0"),
        })
        .fold(amount("0"), |sum, value| sum + value);
    let bought = listed
        .purchases
        .iter()
        .fold(amount("0"), |sum, placed| sum + placed.row.value.unwrap());
    assert_eq!(own + bought, budget);
    assert_eq!(budget, amount("92"));
}

#[test]
fn a_filter_a_purchase_cannot_answer_leaves_it_out() {
    let (_dir, vault) = vault_with_purchase(true);
    let only = |patch: fn(&mut TxFilter)| rows(&page(&vault, &november(patch)));
    assert_eq!(only(|filter| filter.card_purchases = true), ["card:A"]);
    assert_eq!(
        only(|filter| filter.kinds = vec![TxKind::Topup]),
        Vec::<String>::new()
    );
    assert_eq!(only(|filter| filter.kinds = vec![TxKind::Payment]).len(), 2);
    for patch in [
        (|filter: &mut TxFilter| filter.with_fee = true) as fn(&mut TxFilter),
        |filter| filter.manual_only = true,
        |filter| filter.auto_only = true,
        |filter| filter.debt_only = true,
        |filter| filter.realized = true,
        |filter| filter.flow_id = Some("chain".into()),
        |filter| filter.contact_id = Some("nobody".into()),
    ] {
        assert!(!only(patch).contains(&"card:A".to_string()));
    }
    assert_eq!(
        only(|filter| filter.text = Some("invented mark".into())),
        ["card:A"]
    );
    assert_eq!(only(|filter| filter.asset = Some("usd".into())).len(), 2);
    assert_eq!(
        only(|filter| filter.category = Some(String::new())),
        Vec::<String>::new()
    );
    assert_eq!(
        only(|filter| filter.amount_min = Some(amount("45"))),
        ["card:A"],
        "valued by what was paid, the fee aside, like an operation"
    );
}

#[test]
fn a_vault_without_purchases_lists_as_before() {
    let (_dir, vault) = vault_with_purchase(false);
    let merged = page(&vault, &november(|_| ()));
    assert_eq!((merged.total, merged.purchases.len()), (1, 0));
    assert!(
        page(&vault, &november(|filter| filter.card_purchases = true))
            .items
            .is_empty()
    );
}

#[test]
fn the_search_finds_a_purchase_by_shop_and_by_its_price_or_charge() {
    let (_dir, vault) = vault_with_purchase(true);
    let found = |query: &str| rows(&search_operations(&vault, query, &[], 20, "UTC"));
    assert_eq!(found("invented"), ["card:A"]);
    assert_eq!(found("52"), ["card:A"], "the card's charge");
    assert_eq!(found("50"), ["card:A"], "the shop's price");
    assert_eq!(
        found("crypto card"),
        ["card:A"],
        "the wallet's name, as for an operation"
    );
    assert_eq!(found("by hand"), ["groceries by hand"]);
    let by_category = |limit| {
        rows(&search_operations(
            &vault,
            "",
            &["groceries".to_string()],
            limit,
            "UTC",
        ))
    };
    assert_eq!(by_category(20), ["card:A", "groceries by hand"]);
    assert_eq!(by_category(1), ["card:A"], "one limit for both kinds");
}

#[test]
fn the_export_has_the_purchases_the_list_shows() {
    let (_dir, mut vault) = vault_with_purchase(true);
    vault.doc.crypto_events.push(card_event(
        "card-refund:R",
        "2026-11-20T10:00:00Z",
        PurchaseState::Refund,
        CryptoDirection::In,
    ));
    let csv = transactions_csv(&vault, &november(|_| ()), "UTC").unwrap();
    let purchase: Vec<&str> = csv.lines().filter(|line| line.contains("card:A")).collect();
    assert!(
        purchase
            .iter()
            .all(|line| line.contains("card_purchase") && line.contains("Invented Market"))
    );
    assert!(
        purchase
            .iter()
            .any(|line| line.contains(";-50;") && line.contains("principal")),
        "{csv}"
    );
    assert!(
        csv.lines()
            .any(|line| line.contains("card-refund:R") && line.contains(";52;")),
        "a refund comes back with a plus: {csv}"
    );
}
