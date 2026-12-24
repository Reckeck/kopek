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
        discount: None,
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
fn a_typed_name_is_linked_to_a_live_product_and_nothing_else_is_touched() {
    let mut doc = VaultDoc {
        products: vec![product("rice", "Brown rice"), product("old", "Tea")],
        ..VaultDoc::default()
    };
    doc.products[1].archived = true;
    let mut tx = buy(Buy {
        id: "t1",
        at: "2026-11-01T10:00:00Z",
        paid: "50",
        receipt: None,
        to: None,
        category: "groceries",
        items: vec![
            line(" brown   RICE", "10", None),
            line("Brown rice", "10", Some("old")),
            line("Tea", "10", None),
            line("", "10", None),
            line("Brown rice cakes", "10", None),
            line("brown rice", "10", Some("gone")),
            line("Salt", "10", Some("gone")),
        ],
    });
    link_typed_products(&doc, &mut tx);
    let links: Vec<_> = tx
        .meta()
        .items
        .iter()
        .map(|line| line.product_id.as_deref())
        .collect();
    assert_eq!(
        links,
        [
            Some("rice"),
            Some("old"),
            None,
            None,
            None,
            Some("rice"),
            None
        ]
    );
    assert_eq!(tx.meta().items[0].title, " brown   RICE");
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

/// Salt bought three times: twice by a product another device deleted, once by a free title.
fn doc_with_a_gone_product() -> VaultDoc {
    let salt = |id: &'static str, at: &'static str, price: &str, product: Option<&str>| {
        buy(Buy {
            id,
            at,
            paid: "50",
            receipt: None,
            to: Some(AccountRef::Raw("Market".into())),
            category: "food",
            items: vec![line("Salt", price, product)],
        })
    };
    VaultDoc {
        products: vec![product("rice", "Rice")],
        transactions: vec![
            salt("s1", "2026-12-01T10:00:00Z", "3", Some("gone")),
            salt("s2", "2026-12-02T10:00:00Z", "4", None),
            salt("s3", "2026-12-03T10:00:00Z", "5", Some("gone")),
        ],
        ..VaultDoc::default()
    }
}

#[test]
fn a_line_whose_product_is_gone_is_suggested_and_adopted_as_a_free_title() {
    let doc = doc_with_a_gone_product();
    let rows = suggest_products(&doc, "sa", "usd", None, 10);
    assert_eq!(rows.len(), 1);
    let salt = &rows[0];
    assert!(salt.is_title_only && salt.product_id.is_none());
    assert_eq!(salt.purchase_count, 3);
    assert_eq!(salt.last_price, Some(amount("5")));
    assert_eq!(title_matches(&doc, "salt"), [0, 1, 2]);
    let now = kopek_base::time::unix_secs("2026-12-10T00:00:00Z").unwrap();
    assert!(top_products(&doc, "food", "usd", 5, now).is_empty());
}

#[test]
fn the_last_list_hands_back_no_product_that_is_gone() {
    let doc = doc_with_a_gone_product();
    let list = last_purchase_list(&doc, Some(&raw_place("market").key), None).unwrap();
    assert_eq!(list.tx_id, "s3");
    assert_eq!(list.items, [line("Salt", "5", None)]);
}

/// Rice three times: linked, typed by name and with a link to a product that is gone; then a free title.
fn read_by_name() -> VaultDoc {
    let bought = |id: &'static str, at: &'static str, item: PurchaseItem| {
        buy(Buy {
            id,
            at,
            paid: "5",
            receipt: None,
            to: None,
            category: "food",
            items: vec![item],
        })
    };
    VaultDoc {
        products: vec![product("rice", "Brown rice")],
        transactions: vec![
            bought(
                "one",
                "2026-11-01T10:00:00Z",
                line("a bag", "3", Some("rice")),
            ),
            bought(
                "two",
                "2026-11-02T10:00:00Z",
                line("brown  RICE", "4", None),
            ),
            bought(
                "gone",
                "2026-11-03T10:00:00Z",
                line(" Brown rice", "5", Some("gone")),
            ),
            bought(
                "free",
                "2026-11-04T10:00:00Z",
                line("Rice", "6", Some("gone")),
            ),
        ],
        ..VaultDoc::default()
    }
}

#[test]
fn every_read_takes_a_line_titled_as_a_product_for_that_product() {
    let mut doc = read_by_name();
    let rows = suggest_products(&doc, "", "usd", Some("food"), 8);
    let told: Vec<_> = rows
        .iter()
        .map(|row| (row.name.as_str(), row.purchase_count, row.last_price))
        .collect();
    assert_eq!(
        told,
        [
            ("Brown rice", 3, Some(amount("5"))),
            ("Rice", 1, Some(amount("6")))
        ]
    );
    let detail = product_detail(&doc, "rice").unwrap();
    assert_eq!(detail.purchase_count, 3);
    let now = crate::products::purchases(&doc)[3].secs;
    assert_eq!(
        top_products(&doc, "food", "usd", 8, now)[0].purchase_count,
        3
    );
    let last = doc.transactions.pop();
    assert!(last.is_some());
    let list = last_purchase_list(&doc, None, Some("food")).unwrap();
    assert_eq!(list.items[0].product_id.as_deref(), Some("rice"));
}

#[test]
fn an_archived_product_is_read_by_its_link_only() {
    let mut doc = read_by_name();
    doc.products[0].archived = true;
    assert_eq!(product_detail(&doc, "rice").unwrap().purchase_count, 1);
}

#[test]
fn the_history_counts_what_a_line_paid_after_its_discounts_and_a_new_list_takes_none() {
    let discounted = buy(Buy {
        id: "sale",
        at: "2026-12-01T09:00:00Z",
        paid: "9",
        receipt: None,
        to: shop("market"),
        category: "food",
        items: vec![
            PurchaseItem {
                quantity: Some(amount("2")),
                discount: Some(amount("2")),
                ..line("Rice", "8", Some("rice"))
            },
            line("Milk", "4", Some("milk")),
        ],
    });
    let mut discounted = discounted;
    discounted.meta_mut().items_discount = Some(amount("1"));
    let doc = VaultDoc {
        products: vec![product("rice", "Rice"), product("milk", "Milk")],
        transactions: vec![discounted],
        ..VaultDoc::default()
    };
    let detail = product_detail(&doc, "rice").unwrap();
    let point = &detail.history[0].points[0];
    // 8 - 2 = 6, then 6 of the 10 the lines paid take 0.6 of the receipt's 1.
    assert_eq!(point.price, amount("5.4"));
    assert_eq!(point.unit_price, Some(amount("2.7")));
    assert_eq!(detail.places[0].last_price, amount("5.4"));
    let list = last_purchase_list(&doc, Some(&raw_place("market").key), None).unwrap();
    assert!(list.items.iter().all(|item| item.discount.is_none()));
}
