//! The product directory's pure rules (purchase-items W2): names, links, suggestions, the last list, the most bought
//! and the price history.

use kopek_base::Amount;
use kopek_model::{
    AccountRef, AssetRef, KindDetails, PaymentTx, PriceStamp, Product, PurchaseItem, ReceiptAmount,
    Transaction, TxMeta, VaultDoc,
};

use crate::products::*;

fn amount(raw: &str) -> Amount {
    Amount::parse(raw).unwrap()
}

fn product(id: &str, name: &str) -> Product {
    Product {
        id: id.into(),
        name: name.into(),
        unit: None,
        category_id: None,
        archived: false,
        created_at: String::new(),
    }
}

fn line(title: &str, price: &str, product_id: Option<&str>) -> PurchaseItem {
    PurchaseItem {
        title: title.into(),
        price: amount(price),
        quantity: None,
        product_id: product_id.map(Into::into),
    }
}

struct Buy<'raw> {
    id: &'raw str,
    at: &'raw str,
    paid: &'raw str,
    receipt: Option<(&'raw str, &'raw str)>,
    to: Option<AccountRef>,
    category: &'raw str,
    items: Vec<PurchaseItem>,
}

fn buy(spec: Buy<'_>) -> Transaction {
    let mut meta = TxMeta::new("shop");
    meta.id = spec.id.into();
    meta.timestamp = spec.at.into();
    meta.categories = vec![spec.category.into()];
    meta.receipt = spec.receipt.map(|(raw, currency)| ReceiptAmount {
        amount: amount(raw),
        currency: currency.into(),
        estimated: false,
    });
    meta.items = spec.items;
    Transaction::Payment(PaymentTx {
        meta,
        store_id: "card".into(),
        asset: AssetRef::fiat("usd", "US Dollar"),
        amount: amount(spec.paid),
        fee: None,
        to: spec.to,
        details: KindDetails::default(),
        price: PriceStamp::default(),
    })
}

fn shop(name: &str) -> Option<AccountRef> {
    Some(AccountRef::Raw(name.into()))
}

/// Rice bought three times (twice in USD at Market, once in THB at Bazaar), Milk once, and an old free title «Bread».
fn doc() -> VaultDoc {
    VaultDoc {
        products: vec![product("rice", "Rice"), product("milk", "Milk")],
        transactions: doc_transactions(),
        ..VaultDoc::default()
    }
}

fn doc_transactions() -> Vec<Transaction> {
    vec![
        buy(Buy {
            id: "t1",
            at: "2026-11-01T10:00:00Z",
            paid: "10",
            receipt: None,
            to: shop("Market"),
            category: "food",
            items: vec![line("Rice", "4", Some("rice")), line("bread", "2", None)],
        }),
        buy(Buy {
            id: "t2",
            at: "2026-11-20T10:00:00Z",
            paid: "10",
            receipt: None,
            to: shop("market "),
            category: "food",
            items: vec![PurchaseItem {
                quantity: Some(amount("2")),
                ..line("Rice", "5", Some("rice"))
            }],
        }),
        buy(Buy {
            id: "t3",
            at: "2026-12-01T10:00:00Z",
            paid: "10",
            receipt: Some(("300", "thb")),
            to: shop("Bazaar"),
            category: "food",
            items: vec![
                line("Rice", "120", Some("rice")),
                line("Milk", "60", Some("milk")),
            ],
        }),
        buy(Buy {
            id: "t4",
            at: "2026-12-05T10:00:00Z",
            paid: "3",
            receipt: None,
            to: None,
            category: "home",
            items: vec![line(" Bread ", "3", None)],
        }),
    ]
}

#[test]
fn names_compare_without_case_and_extra_spaces() {
    let doc = doc();
    assert_eq!(normalize_name("  Big   RICE "), "big rice");
    assert_eq!(product_named(&doc, " rICE ").unwrap().id, "rice");
    assert!(check_name(&doc, "rice", None).is_err());
    assert_eq!(check_name(&doc, "rice", Some("rice")).unwrap(), "rice");
    assert_eq!(
        check_name(&doc, "  Brown   rice ", None).unwrap(),
        "Brown rice"
    );
    assert!(check_name(&doc, "   ", None).is_err());
}

#[test]
fn a_line_naming_a_missing_product_is_refused() {
    let doc = doc();
    let good = buy(Buy {
        id: "x",
        at: "2026-12-10T10:00:00Z",
        paid: "5",
        receipt: None,
        to: None,
        category: "food",
        items: vec![line("Rice", "5", Some("rice")), line("Anything", "0", None)],
    });
    assert!(check_item_products(&doc, &good).is_ok());
    let mut bad = good.clone();
    bad.meta_mut().items[0].product_id = Some("gone".into());
    assert!(matches!(
        check_item_products(&doc, &bad),
        Err(kopek_base::error::Error::Missing(_))
    ));
}

#[test]
fn suggestions_rank_prefix_then_count_and_carry_the_last_price_per_currency() {
    let doc = doc();
    let all = suggest_products(&doc, "", "usd", None, 10);
    let names: Vec<&str> = all.iter().map(|row| row.name.as_str()).collect();
    // Rice ×3, then Bread (two old lines, one title), then Milk ×1.
    assert_eq!(names, ["Rice", "bread", "Milk"]);
    let rice = &all[0];
    assert_eq!(rice.purchase_count, 3);
    assert_eq!(rice.last_price, Some(amount("5")));
    assert_eq!(rice.last_quantity, Some(amount("2")));
    assert_eq!(rice.last_date.as_deref(), Some("2026-12-01T10:00:00Z"));
    let bread = &all[1];
    assert!(bread.is_title_only && bread.product_id.is_none());
    assert_eq!(bread.purchase_count, 2);
    assert_eq!(bread.last_price, Some(amount("3")));
    let milk = &all[2];
    assert_eq!(milk.last_price, None, "never bought in usd");

    let in_baht = suggest_products(&doc, "ri", "THB", None, 10);
    assert_eq!(in_baht.len(), 1);
    assert_eq!(in_baht[0].last_price, Some(amount("120")));

    let middle = suggest_products(&doc, "il", "usd", None, 10);
    assert_eq!(middle[0].name, "Milk");
}

#[test]
fn suggestions_prefer_the_given_category_and_skip_archived() {
    let mut doc = doc();
    let by_home = suggest_products(&doc, "", "usd", Some("home"), 10);
    assert_eq!(normalize_name(&by_home[0].name), "bread");
    doc.products[0].archived = true;
    let rows = suggest_products(&doc, "ri", "usd", None, 10);
    assert!(
        rows.iter()
            .all(|row| row.product_id.as_deref() != Some("rice"))
    );
    assert!(
        rows.iter().all(|row| !row.is_title_only),
        "a linked line is not an old title"
    );
}

#[test]
fn an_old_title_equal_to_a_product_is_not_offered_twice() {
    let mut doc = doc();
    doc.products.push(product("bread", "BREAD"));
    let rows = suggest_products(&doc, "bre", "usd", None, 10);
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].product_id.as_deref(), Some("bread"));
}

#[test]
fn the_last_list_is_found_by_place_then_by_category() {
    let doc = doc();
    let market = raw_place("MARKET");
    let found = last_purchase_list(&doc, Some(&market.key), Some("home")).unwrap();
    assert_eq!(found.tx_id, "t2");
    assert!(found.by_place);
    assert_eq!(found.place.as_deref(), Some("market"));
    assert_eq!(found.price_currency, "usd");
    let elsewhere = last_purchase_list(&doc, Some("raw:nowhere"), Some("food")).unwrap();
    assert_eq!(elsewhere.tx_id, "t3");
    assert!(!elsewhere.by_place);
    assert_eq!(elsewhere.price_currency, "thb");
    assert_eq!(elsewhere.items.len(), 2);
    assert!(last_purchase_list(&doc, None, Some("travel")).is_none());
    assert!(last_purchase_list(&doc, None, None).is_none());
}

#[test]
fn the_most_bought_count_only_the_window_and_the_category() {
    let doc = doc();
    let now = kopek_base::time::unix_secs("2026-12-10T00:00:00Z").unwrap();
    let top = top_products(&doc, "food", "usd", 5, now);
    assert_eq!(top.len(), 2);
    assert_eq!(top[0].product_id.as_deref(), Some("rice"));
    assert_eq!(top[0].purchase_count, 3);
    let later = kopek_base::time::unix_secs("2027-02-25T00:00:00Z").unwrap();
    let top_later = top_products(&doc, "food", "usd", 5, later);
    assert_eq!(top_later.len(), 2, "t3 is still inside 90 days");
    assert_eq!(top_later[0].purchase_count, 1);
    assert!(top_products(&doc, "home", "usd", 5, now).is_empty());
}

#[test]
fn the_detail_has_the_history_per_currency_and_the_places() {
    let doc = doc();
    let detail = product_detail(&doc, "rice").unwrap();
    assert_eq!(detail.purchase_count, 3);
    assert_eq!(detail.history.len(), 2);
    assert_eq!(detail.history[0].currency, "usd");
    let usd = &detail.history[0].points;
    assert_eq!(usd[0].tx_id, "t1");
    assert_eq!(usd[1].unit_price, Some(amount("2.5")));
    assert_eq!(usd[1].place.as_deref(), Some("market"));
    assert_eq!(detail.history[1].points[0].price, amount("120"));
    assert_eq!(detail.places.len(), 2);
    assert_eq!(detail.places[0].count, 2);
    assert_eq!(detail.places[0].last_price, amount("5"));
    assert_eq!(detail.places[1].label, "Bazaar");
    assert!(product_detail(&doc, "gone").is_err());
}

#[test]
fn a_title_matches_trimmed_and_without_case_and_only_unlinked_lines() {
    let doc = doc();
    assert_eq!(title_matches(&doc, "BREAD"), [0, 3]);
    assert!(title_matches(&doc, "rice").is_empty());
    assert_eq!(product_uses(&doc, "rice"), [0, 1, 2]);
}

#[test]
fn the_palette_finds_products_and_marks_the_archived() {
    let mut doc = doc();
    doc.products[1].archived = true;
    let found: Vec<_> = crate::search::search_index(&doc)
        .into_iter()
        .filter(|entry| entry.target.kind == kopek_model::EntityKind::Product)
        .collect();
    assert_eq!(found.len(), 2);
    assert_eq!(found[0].label, "Rice");
    assert!(found[1].archived);
}
