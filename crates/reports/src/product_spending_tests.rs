//! «Товары» of a budget category (purchase-items W2.4): the lines are valued as their operation is, the category
//! total is the Budget page's, the rest is what no line names, and the lines never change the page.

use kopek_base::Amount;
use kopek_model::{
    AssetRef, Category, CategoryGroup, Fee, PriceStamp, Product, PurchaseItem, ReceiptAmount,
    StoreKind, Transaction, VaultDoc,
};
use kopek_money::books::Books;
use kopek_planning::flows::Basis;
use kopek_testkit::builders::store;

use crate::budget_overview::budget_overview;
use crate::budget_overview_tests::{Source, money, payment};
use crate::product_spending::products_spending;

const ZONE: &str = "Europe/Moscow";
/// 2026-11-20 12:00 UTC.
const NOW: i64 = 1_795_262_400;

fn line(title: &str, price: &str, product_id: Option<&str>) -> PurchaseItem {
    PurchaseItem {
        title: title.into(),
        price: money(price),
        quantity: None,
        product_id: product_id.map(Into::into),
        discount: None,
    }
}

fn with_items(mut tx: Transaction, receipt: Option<&str>, items: Vec<PurchaseItem>) -> Transaction {
    tx.meta_mut().receipt = receipt.map(|raw| ReceiptAmount {
        amount: money(raw),
        currency: "thb".into(),
        estimated: false,
    });
    tx.meta_mut().items = items;
    tx
}

/// November groceries: 36 USD paid for a 1200 THB receipt (rice 600, milk 300 named), 52 USD with a 2 USD fee (rice
/// 25 of 50 named), 30 USD without lines. Dining 40 with a line that must not count in groceries.
fn doc(items: bool) -> VaultDoc {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    doc.categories = vec![
        Category::builtin("groceries", CategoryGroup::Daily),
        Category::builtin("dining", CategoryGroup::Daily),
    ];
    doc.products = vec![
        Product {
            id: "rice".into(),
            name: "Rice".into(),
            unit: Some("kg".into()),
            category_id: Some("groceries".into()),
            archived: false,
            created_at: String::new(),
        },
        Product {
            id: "milk".into(),
            name: "Milk".into(),
            unit: None,
            category_id: None,
            archived: false,
            created_at: String::new(),
        },
    ];
    let id = bank.id.clone();
    let pick = |lines: Vec<PurchaseItem>| if items { lines } else { Vec::new() };
    let mut with_fee = payment(&id, "50", &["groceries"], "2026-11-06T09:00:00Z");
    if let Transaction::Payment(inner) = &mut with_fee {
        inner.fee = Some(Fee {
            asset: AssetRef::fiat("USD", "US Dollar"),
            amount: money("2"),
            price: PriceStamp {
                price_usd: Some(money("1")),
                ..PriceStamp::default()
            },
        });
    }
    doc.transactions = vec![
        with_items(
            payment(&id, "36", &["groceries"], "2026-11-03T09:00:00Z"),
            items.then_some("1200"),
            pick(vec![
                line("Rice", "600", Some("rice")),
                line("milk", "300", Some("milk")),
            ]),
        ),
        with_items(with_fee, None, pick(vec![line("Rice", "25", Some("rice"))])),
        payment(&id, "30", &["groceries"], "2026-11-08T09:00:00Z"),
        with_items(
            payment(&id, "40", &["dining"], "2026-11-10T09:00:00Z"),
            None,
            pick(vec![line("Lunch", "40", None)]),
        ),
        with_items(
            payment(&id, "10", &["groceries"], "2026-10-10T09:00:00Z"),
            None,
            pick(vec![line("Rice", "10", Some("rice"))]),
        ),
    ];
    doc.stores.push(bank);
    doc
}

#[test]
fn lines_are_valued_as_their_operation_and_the_rest_is_without_items() {
    let source = Source(doc(true));
    let block = products_spending(
        &Books::new(&source),
        "groceries",
        "2026-11",
        Basis::Period,
        ZONE,
    )
    .unwrap();
    // 36 + 52 (fee included) + 30.
    assert_eq!(block.category_total, money("118"));
    let rice = &block.products[0];
    assert_eq!(rice.product_id.as_deref(), Some("rice"));
    // 600 of 1200 THB of 36 USD = 18; 25 of 50 USD of the principal = 25 (the fee stays in the rest).
    assert_eq!(rice.total, money("43"));
    assert_eq!(rice.count, 2);
    assert_eq!(rice.average_price, money("21.5"));
    assert_eq!(rice.unit.as_deref(), Some("kg"));
    let milk = &block.products[1];
    assert_eq!(milk.name, "Milk");
    assert_eq!(milk.total, money("9"));
    assert_eq!(block.items_total, money("52"));
    assert_eq!(block.without_items, money("66"));
    assert_eq!(block.products.len(), 2, "dining's line is not here");
}

#[test]
fn the_category_total_is_the_budget_pages_and_lines_change_nothing_there() {
    let with = Source(doc(true));
    let without = Source(doc(false));
    let page_with =
        budget_overview(&Books::new(&with), "2026-11", Basis::Period, NOW, ZONE).unwrap();
    let page_without =
        budget_overview(&Books::new(&without), "2026-11", Basis::Period, NOW, ZONE).unwrap();
    let spent = |page: &crate::budget_overview::BudgetOverview| {
        page.categories
            .iter()
            .find(|row| row.category_id == "groceries")
            .map(|row| (row.spent, row.limit))
            .unwrap()
    };
    // The receipt moves the 36 USD payment's value only when the budget is in THB; in USD both read 118.
    assert_eq!(spent(&page_with), spent(&page_without));
    assert_eq!(page_with.hero, page_without.hero);
    let block = products_spending(
        &Books::new(&with),
        "groceries",
        "2026-11",
        Basis::Period,
        ZONE,
    )
    .unwrap();
    assert_eq!(block.category_total, spent(&page_with).0);
}

#[test]
fn an_empty_month_has_nothing_and_a_bad_month_is_refused() {
    let source = Source(doc(true));
    let books = Books::new(&source);
    let empty = products_spending(&books, "groceries", "2026-06", Basis::Period, ZONE).unwrap();
    assert!(empty.products.is_empty());
    assert_eq!(empty.without_items, Amount::ZERO);
    assert!(products_spending(&books, "groceries", "June", Basis::Period, ZONE).is_err());
}

#[test]
fn a_line_whose_product_is_gone_is_a_free_title() {
    let mut doc = doc(true);
    doc.products.retain(|product| product.id != "milk");
    let source = Source(doc);
    let books = Books::new(&source);
    let block = products_spending(&books, "groceries", "2026-11", Basis::Period, ZONE).unwrap();
    let milk = &block.products[1];
    assert_eq!(
        (milk.product_id.as_deref(), milk.name.as_str()),
        (None, "milk")
    );
    assert_eq!(milk.total, money("9"));
}

#[test]
fn a_line_is_valued_by_what_it_paid_after_its_discounts() {
    let mut discounted = doc(true);
    let first = discounted.transactions[0].meta_mut();
    first.items = vec![
        PurchaseItem {
            discount: Some(money("100")),
            ..line("Rice", "700", Some("rice"))
        },
        line("milk", "400", Some("milk")),
    ];
    first.items_discount = Some(money("100"));
    let source = Source(discounted);
    let block = products_spending(
        &Books::new(&source),
        "groceries",
        "2026-11",
        Basis::Period,
        ZONE,
    )
    .unwrap();
    // Rice paid 600 - 60 = 540, milk 400 - 40 = 360 of the 1200 THB receipt for 36 USD: 16.2 and 10.8.
    let rice = &block.products[0];
    assert_eq!(rice.total, money("41.2"));
    assert_eq!(block.products[1].total, money("10.8"));
}
