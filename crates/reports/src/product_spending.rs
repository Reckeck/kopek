//! «Товары» in a category's detail on the Budget page (purchase-items W2.4): what the lines of the category's
//! purchases cost per product in the month, in the budget currency, and the rest of the category («без товаров»).
//!
//! The numbers come from the same flows the Budget page reads (`flows_for_basis`, the same category attribution as
//! `budget_overview::fold_flows`), so the category total here is the category's `spent` there. A line is valued as its
//! share of what its operation's flow is worth: the principal's part of the flow (the fee stays in the rest) times
//! the share of the price the line paid after its discounts (item-discount). The principal is valued exactly as the
//! budget values it (the receipt amount when it is in the budget currency, else the leg at its stamped or cached
//! price). The lines never change a limit or a total.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_base::time::secs_or_now;
use kopek_model::{CategoryTree, LegRole, Transaction};
use kopek_money::books::Books;
use kopek_money::products::{ProductIndex, normalize_name};
use kopek_money::purchase_items::{items_total, paid_prices};
use kopek_money::rates::RateBook;
use kopek_money::receipt::receipt_override;
use kopek_money::worth::FlowClass;
use kopek_planning::budget::budget_currency;
use kopek_planning::flows::{Basis, Flow, flows_for_basis, leg_value_in};

/// One product's row of the block.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductSpending {
    /// `None` for lines named by a free title (or not named: `name` is then empty).
    pub product_id: Option<String>,
    pub name: String,
    pub unit: Option<String>,
    /// In the budget currency.
    pub total: Amount,
    /// Lines bought.
    pub count: u32,
    /// `total / count`, in the budget currency.
    pub average_price: Amount,
}

/// The «Товары» block of one category and month.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductsSpending {
    /// The budget currency, upper case as the Budget page has it.
    pub currency: String,
    /// `YYYY-MM`.
    pub month: String,
    pub category_id: String,
    /// The category's spending in the month: the Budget page's `spent`.
    pub category_total: Amount,
    /// What the lines add up to.
    pub items_total: Amount,
    /// `category_total - items_total`: what no line names.
    pub without_items: Amount,
    /// The biggest first.
    pub products: Vec<ProductSpending>,
}

/// The top-level category a spending flow counts in, as the Budget page attributes it.
fn flow_root(tree: &CategoryTree<'_>, flow: &Flow) -> String {
    let part = tree
        .fold(&flow.categories)
        .into_iter()
        .next()
        .unwrap_or_default();
    tree.root_of(&part).to_owned()
}

/// The part of `flow` the lines of `tx` share: the principal's part (fees excluded), or `None` when it cannot be
/// told (a side without a rate).
fn principal_part(
    book: &RateBook,
    tx: &Transaction,
    flow: &Flow,
    currency: &str,
) -> Option<Amount> {
    let secs = secs_or_now(&tx.meta().timestamp);
    let mut principal = Amount::ZERO;
    let mut fees = Amount::ZERO;
    for leg in tx.legs() {
        if leg.amount.is_zero() || leg.amount.is_positive() {
            continue;
        }
        match leg.role {
            LegRole::Principal => {
                principal += match receipt_override(tx, currency) {
                    Some(receipt) => receipt,
                    None => leg_value_in(book, &leg, currency, secs)?,
                };
            }
            LegRole::Fee => fees += leg_value_in(book, &leg, currency, secs)?,
            _ => {}
        }
    }
    let whole = principal + fees;
    if !whole.is_positive() {
        return None;
    }
    Some(flow.value * principal / whole)
}

/// W2.4: the products of `category_id` (a top-level `Category::key`) in `month` (`YYYY-MM`) read by `basis`.
pub fn products_spending(
    books: &Books<'_>,
    category_id: &str,
    month: &str,
    basis: Basis,
    zone: &str,
) -> Result<ProductsSpending> {
    let first = calendar::parse_month(month)
        .ok_or_else(|| Error::InvalidInput(format!("month {month}: expected YYYY-MM")))?;
    let cal = Calendar::new(zone);
    let (from, to) = cal.month_bounds(first);
    let currency = budget_currency(books);
    let doc = books.doc();
    let tree = CategoryTree::new(&doc.categories);
    let index = ProductIndex::new(&doc.products);
    let mut category_total = Amount::ZERO;
    let mut rows: BTreeMap<String, ProductSpending> = BTreeMap::new();
    for flow in flows_for_basis(books, &cal, &currency, from, to, basis) {
        if !matches!(flow.class, FlowClass::Daily | FlowClass::Fixed)
            || flow.month != calendar::month_key(first)
            || flow_root(&tree, &flow) != category_id
        {
            continue;
        }
        category_total += flow.value;
        let Some(tx) = doc
            .transactions
            .iter()
            .find(|tx| tx.meta().id == flow.tx_id)
        else {
            continue;
        };
        if tx.meta().items.is_empty() {
            continue;
        }
        let (Some(price), Some(part)) = (
            items_total(tx),
            principal_part(books.rate_book(), tx, &flow, &currency),
        ) else {
            continue;
        };
        if !price.is_positive() {
            continue;
        }
        let paid = paid_prices(&tx.meta().items, tx.meta().items_discount);
        for (line, line_paid) in tx.meta().items.iter().zip(paid) {
            let value = (part * line_paid / price).round(2);
            let product = index.product_of(line);
            let key = match product {
                Some(product) => format!("product:{}", product.id),
                None => format!("title:{}", normalize_name(&line.title)),
            };
            let row = rows.entry(key).or_insert_with(|| ProductSpending {
                product_id: product.map(|product| product.id.clone()),
                name: product.map_or_else(
                    || kopek_money::products::clean_name(&line.title),
                    |product| product.name.clone(),
                ),
                unit: product.and_then(|product| product.unit.clone()),
                total: Amount::ZERO,
                count: 0,
                average_price: Amount::ZERO,
            });
            row.total += value;
            row.count += 1;
        }
    }
    let mut products: Vec<ProductSpending> = rows
        .into_values()
        .map(|row| ProductSpending {
            average_price: (row.total / Amount::from(row.count.max(1))).round(2),
            ..row
        })
        .collect();
    products.sort_by(|left, right| {
        right
            .total
            .cmp(&left.total)
            .then(left.name.cmp(&right.name))
    });
    let items_total = products
        .iter()
        .fold(Amount::ZERO, |sum, row| sum + row.total);
    Ok(ProductsSpending {
        currency,
        month: calendar::month_key(first),
        category_id: category_id.to_owned(),
        category_total,
        items_total,
        without_items: category_total - items_total,
        products,
    })
}
