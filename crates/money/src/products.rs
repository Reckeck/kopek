//! The product directory (purchase-items W2): the rules of a product's name, the link of a purchase line to a
//! product, and what the past purchases say about a product (suggestions, the last list at a place, the most bought,
//! the price history). Pure: the scenarios in `usecases::money::products` write; the budget block lives in
//! `kopek-reports::product_spending`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_base::time::unix_secs;
use kopek_model::{AccountRef, CategoryTree, Product, PurchaseItem, Transaction, VaultDoc};

use crate::purchase_items::MAX_TITLE_CHARS;

/// Most suggestions one request returns.
pub const SUGGEST_CAP: usize = 50;
/// The window «most bought» counts in (W2.3), in days.
pub const TOP_WINDOW_DAYS: i64 = 90;

const DAY_SECS: i64 = 86_400;

/// A name as it compares: trimmed, inner spaces collapsed, lower case.
pub fn normalize_name(name: &str) -> String {
    clean_name(name).to_lowercase()
}

/// A name as it is stored: trimmed, inner spaces collapsed, the case kept.
pub fn clean_name(name: &str) -> String {
    name.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn find_product<'doc>(doc: &'doc VaultDoc, id: &str) -> Option<&'doc Product> {
    doc.products.iter().find(|product| product.id == id)
}

/// The product named `name` (case- and space-insensitive), archived ones included.
pub fn product_named<'doc>(doc: &'doc VaultDoc, name: &str) -> Option<&'doc Product> {
    let wanted = normalize_name(name);
    doc.products
        .iter()
        .find(|product| normalize_name(&product.name) == wanted)
}

/// The stored form of a new name: not empty, not too long, not taken by another product (`except` is the product
/// being renamed).
pub fn check_name(doc: &VaultDoc, name: &str, except: Option<&str>) -> Result<String> {
    let cleaned = clean_name(name);
    if cleaned.is_empty() {
        return Err(invalid("a product needs a name"));
    }
    if cleaned.chars().count() > MAX_TITLE_CHARS {
        return Err(invalid("the name of a product is too long"));
    }
    if product_named(doc, &cleaned).is_some_and(|taken| Some(taken.id.as_str()) != except) {
        return Err(Error::AlreadyExists(format!(
            "a product named «{cleaned}» exists"
        )));
    }
    Ok(cleaned)
}

/// W2.2: a line that names a product names one of the directory.
pub fn check_item_products(doc: &VaultDoc, tx: &Transaction) -> Result<()> {
    for line in &tx.meta().items {
        if let Some(id) = &line.product_id
            && find_product(doc, id).is_none()
        {
            return Err(Error::Missing(format!("product {id}")));
        }
    }
    Ok(())
}

/// Where a purchase was made: the counterparty of the payment (a contact or a typed name), else the contact of the
/// operation. The key compares, the label is shown.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Place {
    pub key: String,
    pub label: String,
}

/// The place a payment names; `None` without a counterparty.
pub fn place_of(doc: &VaultDoc, tx: &Transaction) -> Option<Place> {
    let Transaction::Payment(payment) = tx else {
        return None;
    };
    let contact = |id: &str| Place {
        key: format!("contact:{id}"),
        label: doc
            .contacts
            .iter()
            .find(|contact| contact.id == id)
            .map(|contact| contact.name.clone())
            .unwrap_or_default(),
    };
    match &payment.to {
        Some(AccountRef::Contact { contact_id, .. }) => Some(contact(contact_id)),
        Some(AccountRef::Raw(name)) if !name.trim().is_empty() => Some(raw_place(name)),
        _ => payment.meta.contact_id.as_deref().map(contact),
    }
}

/// The place of a name typed as the payee.
pub fn raw_place(name: &str) -> Place {
    Place {
        key: format!("raw:{}", normalize_name(name)),
        label: clean_name(name),
    }
}

/// The place of a contact.
pub fn contact_place_key(contact_id: &str) -> String {
    format!("contact:{contact_id}")
}

/// One line of a past purchase with what it was bought in and when.
#[derive(Debug, Clone)]
pub struct Bought<'doc> {
    pub tx: &'doc Transaction,
    pub line: &'doc PurchaseItem,
    /// The price currency of the purchase, lower case.
    pub currency: String,
    pub secs: i64,
}

/// The price currency of a payment's lines: the receipt's, else the paid asset (lower case).
pub fn price_currency(tx: &Transaction) -> Option<String> {
    let Transaction::Payment(payment) = tx else {
        return None;
    };
    Some(
        payment
            .meta
            .receipt
            .as_ref()
            .map_or(payment.asset.symbol.as_str(), |receipt| {
                receipt.currency.as_str()
            })
            .trim()
            .to_lowercase(),
    )
}

/// Every line of every payment, in the order of the operations.
pub fn purchases(doc: &VaultDoc) -> Vec<Bought<'_>> {
    doc.transactions
        .iter()
        .filter_map(|tx| Some((tx, price_currency(tx)?)))
        .flat_map(|(tx, currency)| {
            let secs = unix_secs(&tx.meta().timestamp).unwrap_or(0);
            tx.meta().items.iter().map(move |line| Bought {
                tx,
                line,
                currency: currency.clone(),
                secs,
            })
        })
        .collect()
}

/// What a line is of: its product, else its normalized title (`None` for a bare price tag).
fn line_key(line: &PurchaseItem) -> Option<String> {
    match &line.product_id {
        Some(id) => Some(format!("product:{id}")),
        None => {
            let name = normalize_name(&line.title);
            (!name.is_empty()).then(|| format!("title:{name}"))
        }
    }
}

/// One row of the combobox (W2.2): a product of the directory or an old free title not in it yet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductSuggestion {
    /// `None` for an old title.
    pub product_id: Option<String>,
    pub name: String,
    pub unit: Option<String>,
    pub category_id: Option<String>,
    /// An old free title: picking it adopts it (`adopt_title`).
    pub is_title_only: bool,
    /// The last price in the requested currency; `None` when never bought in it.
    pub last_price: Option<Amount>,
    /// The quantity of that last purchase.
    pub last_quantity: Option<Amount>,
    /// How many lines name it, in any currency.
    pub purchase_count: u32,
    /// RFC3339 of the last purchase in any currency.
    pub last_date: Option<String>,
}

struct Tally<'doc> {
    count: u32,
    last: Option<&'doc Bought<'doc>>,
    last_in: Option<&'doc Bought<'doc>>,
    in_category: bool,
}

fn tally<'doc>(
    bought: &'doc [Bought<'doc>],
    currency: &str,
    in_category: impl Fn(&Transaction) -> bool,
) -> BTreeMap<String, Tally<'doc>> {
    let mut out: BTreeMap<String, Tally<'doc>> = BTreeMap::new();
    for item in bought {
        let Some(key) = line_key(item.line) else {
            continue;
        };
        let entry = out.entry(key).or_insert(Tally {
            count: 0,
            last: None,
            last_in: None,
            in_category: false,
        });
        entry.count += 1;
        entry.in_category |= in_category(item.tx);
        if entry.last.is_none_or(|last| last.secs <= item.secs) {
            entry.last = Some(item);
        }
        if item.currency.eq_ignore_ascii_case(currency.trim())
            && entry.last_in.is_none_or(|last| last.secs <= item.secs)
        {
            entry.last_in = Some(item);
        }
    }
    out
}

fn suggestion(
    product: Option<&Product>,
    title: &str,
    tally: Option<&Tally<'_>>,
) -> ProductSuggestion {
    ProductSuggestion {
        product_id: product.map(|product| product.id.clone()),
        name: product.map_or_else(|| clean_name(title), |product| product.name.clone()),
        unit: product.and_then(|product| product.unit.clone()),
        category_id: product.and_then(|product| product.category_id.clone()),
        is_title_only: product.is_none(),
        last_price: tally.and_then(|found| found.last_in.map(|item| item.line.price)),
        last_quantity: tally.and_then(|found| found.last_in.and_then(|item| item.line.quantity)),
        purchase_count: tally.map_or(0, |found| found.count),
        last_date: tally.and_then(|found| found.last.map(|item| item.tx.meta().timestamp.clone())),
    }
}

/// W2.2: the directory and the old free titles not in it, filtered by `query`, ranked by a prefix match, then the
/// category given, then how often it was bought, then how recently. Archived products are left out.
pub fn suggest_products(
    doc: &VaultDoc,
    query: &str,
    currency: &str,
    category_id: Option<&str>,
    limit: usize,
) -> Vec<ProductSuggestion> {
    let bought = purchases(doc);
    let tree = CategoryTree::new(&doc.categories);
    let covers = |tx: &Transaction| {
        category_id.is_some_and(|target| tree.covers(target, &tx.meta().categories))
    };
    let tallies = tally(&bought, currency, covers);
    let wanted = normalize_name(query);
    let mut rows: Vec<(u8, bool, ProductSuggestion, i64)> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    let mut push = |row: ProductSuggestion, in_category: bool, secs: i64| {
        let name = normalize_name(&row.name);
        let rank = if wanted.is_empty() || name.starts_with(&wanted) {
            0
        } else if name.contains(&wanted) {
            1
        } else {
            return;
        };
        rows.push((rank, in_category, row, secs));
    };
    for product in doc.products.iter().filter(|product| !product.archived) {
        let found = tallies.get(&format!("product:{}", product.id));
        let in_category = found.is_some_and(|found| found.in_category)
            || (category_id.is_some() && product.category_id.as_deref() == category_id);
        let secs = found
            .and_then(|found| found.last)
            .map_or(0, |item| item.secs);
        seen.push(normalize_name(&product.name));
        push(suggestion(Some(product), "", found), in_category, secs);
    }
    for item in &bought {
        if item.line.product_id.is_some() {
            continue;
        }
        let name = normalize_name(&item.line.title);
        if name.is_empty() || seen.contains(&name) {
            continue;
        }
        seen.push(name.clone());
        let found = tallies.get(&format!("title:{name}"));
        let in_category = found.is_some_and(|found| found.in_category);
        let secs = found
            .and_then(|found| found.last)
            .map_or(0, |item| item.secs);
        push(suggestion(None, &item.line.title, found), in_category, secs);
    }
    rows.sort_by(|left, right| {
        left.0
            .cmp(&right.0)
            .then(right.1.cmp(&left.1))
            .then(right.2.purchase_count.cmp(&left.2.purchase_count))
            .then(right.3.cmp(&left.3))
            .then(left.2.name.cmp(&right.2.name))
    });
    rows.into_iter()
        .take(limit.clamp(1, SUGGEST_CAP))
        .map(|(_, _, row, _)| row)
        .collect()
}

/// W2.3: the most bought products of a category in the last [`TOP_WINDOW_DAYS`] days, with their last price in
/// `currency`. Archived products are left out.
pub fn top_products(
    doc: &VaultDoc,
    category_id: &str,
    currency: &str,
    limit: usize,
    now: i64,
) -> Vec<ProductSuggestion> {
    let since = now - TOP_WINDOW_DAYS * DAY_SECS;
    let tree = CategoryTree::new(&doc.categories);
    let recent: Vec<Bought<'_>> = purchases(doc)
        .into_iter()
        .filter(|item| item.secs >= since && item.line.product_id.is_some())
        .filter(|item| tree.covers(category_id, &item.tx.meta().categories))
        .collect();
    let tallies = tally(&recent, currency, |_| true);
    let mut rows: Vec<(ProductSuggestion, i64)> = doc
        .products
        .iter()
        .filter(|product| !product.archived)
        .filter_map(|product| {
            let found = tallies.get(&format!("product:{}", product.id))?;
            let secs = found.last.map_or(0, |item| item.secs);
            Some((suggestion(Some(product), "", Some(found)), secs))
        })
        .collect();
    rows.sort_by(|left, right| {
        right
            .0
            .purchase_count
            .cmp(&left.0.purchase_count)
            .then(right.1.cmp(&left.1))
    });
    rows.into_iter()
        .take(limit.clamp(1, SUGGEST_CAP))
        .map(|(row, _)| row)
        .collect()
}

/// «Как в прошлый раз» (W2.3): the lines of one past purchase.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct LastPurchaseList {
    pub tx_id: String,
    /// RFC3339.
    pub date: String,
    /// The currency of the prices, lower case.
    pub price_currency: String,
    /// Where it was bought, when the payment names it.
    pub place: Option<String>,
    /// Whether it was found by the place (else by the category).
    pub by_place: bool,
    pub items: Vec<PurchaseItem>,
}

/// W2.3: the lines of the most recent purchase at `place_key` (see [`place_of`]); else of the most recent purchase in
/// `category_id`; `None` when neither has one.
pub fn last_purchase_list(
    doc: &VaultDoc,
    place_key: Option<&str>,
    category_id: Option<&str>,
) -> Option<LastPurchaseList> {
    let tree = CategoryTree::new(&doc.categories);
    let latest = |pick: &dyn Fn(&Transaction) -> bool| {
        doc.transactions
            .iter()
            .filter(|tx| !tx.meta().items.is_empty() && price_currency(tx).is_some())
            .filter(|tx| pick(tx))
            .max_by_key(|tx| unix_secs(&tx.meta().timestamp).unwrap_or(0))
    };
    let by_place = place_key.and_then(|key| {
        latest(&|tx: &Transaction| place_of(doc, tx).is_some_and(|place| place.key == key))
    });
    let (tx, found_by_place) = match by_place {
        Some(tx) => (tx, true),
        None => {
            let target = category_id?;
            (
                latest(&|tx: &Transaction| tree.covers(target, &tx.meta().categories))?,
                false,
            )
        }
    };
    Some(LastPurchaseList {
        tx_id: tx.meta().id.clone(),
        date: tx.meta().timestamp.clone(),
        price_currency: price_currency(tx)?,
        place: place_of(doc, tx).map(|place| place.label),
        by_place: found_by_place,
        items: tx.meta().items.clone(),
    })
}

/// One purchase of a product in its price history.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductPricePoint {
    /// RFC3339.
    pub date: String,
    /// The sum of the line.
    pub price: Amount,
    pub quantity: Option<Amount>,
    /// `price / quantity` when a quantity was given.
    pub unit_price: Option<Amount>,
    pub tx_id: String,
    pub place: Option<String>,
}

/// The price history of a product in one currency, oldest first.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductPriceHistory {
    /// Lower case.
    pub currency: String,
    pub points: Vec<ProductPricePoint>,
}

/// A place a product was bought at.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductPlace {
    pub label: String,
    pub count: u32,
    pub last_price: Amount,
    pub last_currency: String,
    /// RFC3339.
    pub last_date: String,
}

/// The product page (W2.5).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductDetail {
    pub product: Product,
    pub purchase_count: u32,
    /// One per currency it was bought in, the most used first.
    pub history: Vec<ProductPriceHistory>,
    /// The most visited first.
    pub places: Vec<ProductPlace>,
}

/// W2.5: what the purchases say about one product.
pub fn product_detail(doc: &VaultDoc, id: &str) -> Result<ProductDetail> {
    let product = find_product(doc, id).ok_or_else(|| Error::Missing(format!("product {id}")))?;
    let mut bought: Vec<Bought<'_>> = purchases(doc)
        .into_iter()
        .filter(|item| item.line.product_id.as_deref() == Some(id))
        .collect();
    bought.sort_by_key(|item| item.secs);
    let mut history: Vec<ProductPriceHistory> = Vec::new();
    let mut places: Vec<(String, ProductPlace)> = Vec::new();
    for item in &bought {
        let place = place_of(doc, item.tx);
        let point = ProductPricePoint {
            date: item.tx.meta().timestamp.clone(),
            price: item.line.price,
            quantity: item.line.quantity,
            unit_price: item
                .line
                .quantity
                .filter(|quantity| quantity.is_positive())
                .and_then(|quantity| item.line.price.checked_div(quantity))
                .map(|unit| unit.round(2)),
            tx_id: item.tx.meta().id.clone(),
            place: place.as_ref().map(|place| place.label.clone()),
        };
        match history
            .iter_mut()
            .find(|series| series.currency == item.currency)
        {
            Some(series) => series.points.push(point),
            None => history.push(ProductPriceHistory {
                currency: item.currency.clone(),
                points: vec![point],
            }),
        }
        if let Some(place) = place {
            let seen = ProductPlace {
                label: place.label.clone(),
                count: 1,
                last_price: item.line.price,
                last_currency: item.currency.clone(),
                last_date: item.tx.meta().timestamp.clone(),
            };
            match places.iter_mut().find(|(key, _)| *key == place.key) {
                Some((_, known)) => {
                    *known = ProductPlace {
                        count: known.count + 1,
                        ..seen
                    };
                }
                None => places.push((place.key, seen)),
            }
        }
    }
    history.sort_by_key(|series| std::cmp::Reverse(series.points.len()));
    places.sort_by_key(|(_, place)| std::cmp::Reverse(place.count));
    Ok(ProductDetail {
        product: product.clone(),
        purchase_count: bought.len() as u32,
        history,
        places: places.into_iter().map(|(_, place)| place).collect(),
    })
}

/// Indexes of the operations with a line whose title is `title` (trimmed, case-insensitive) and no product yet:
/// what adopting the title links.
pub fn title_matches(doc: &VaultDoc, title: &str) -> Vec<usize> {
    let wanted = title.trim().to_lowercase();
    doc.transactions
        .iter()
        .enumerate()
        .filter(|(_, tx)| {
            tx.meta()
                .items
                .iter()
                .any(|line| line.product_id.is_none() && line.title.trim().to_lowercase() == wanted)
        })
        .map(|(index, _)| index)
        .collect()
}

/// Indexes of the operations with a line of product `id`.
pub fn product_uses(doc: &VaultDoc, id: &str) -> Vec<usize> {
    doc.transactions
        .iter()
        .enumerate()
        .filter(|(_, tx)| {
            tx.meta()
                .items
                .iter()
                .any(|line| line.product_id.as_deref() == Some(id))
        })
        .map(|(index, _)| index)
        .collect()
}

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}
