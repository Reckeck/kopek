//! "Where it went" (Money 1 · 6): where the period's money went — spent, lent,
//! moved between the user's own wallets, invested, lost to fees — each with
//! what it was, in the units it moved in.

use std::collections::BTreeMap;

use kopek_base::Amount;
use kopek_base::time::secs_or_now;
use kopek_model::{AccountRef, DebtEffect, Transaction};

use kopek_model::VaultDoc;
use kopek_money::books::Books;
use kopek_money::rates::RateBook;
use kopek_money::tree::find_store;
use kopek_money::worth::FlowClass;

use super::overview::{Ctx, ReportMeta, loss_report, report_flows};

/// Items a row lists by name; the rest only counts.
pub const WHERE_ITEMS: usize = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum WhereKind {
    Spending,
    Lent,
    Moved,
    Invested,
    Losses,
}

/// One thing behind a row: a category, a loan, a move, a buy.
#[derive(Debug, Default, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct WhereItem {
    /// A category key (spending), a contact (lent), the source wallet (moved,
    /// invested).
    pub label: String,
    /// The other wallet: the receiving one of a move, the paying one of a loan.
    pub to: Option<String>,
    /// The receiving wallet of a move, so the row can open it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub to_store_id: Option<String>,
    /// What left, in its own units; zero for a category.
    pub qty: Amount,
    pub unit: String,
    /// What came back: a buy, a conversion between wallets.
    pub got_qty: Option<Amount>,
    pub got_unit: Option<String>,
    /// In the report currency; `None` without a price that day.
    pub value: Option<Amount>,
    pub comment: String,
    /// The operation's moment, RFC3339; empty for a category's total.
    #[serde(default)]
    pub at: String,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct WhereRow {
    pub kind: WhereKind,
    /// In the report currency: the priced part when `partial`.
    pub value: Amount,
    pub count: u32,
    /// Biggest first, at most [`WHERE_ITEMS`].
    pub items: Vec<WhereItem>,
    /// Some of it had no price.
    pub partial: bool,
    /// The items add up to more than `value`: an operation in several
    /// categories counts once in the row and once in each of them.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub overlap: bool,
}

#[derive(Debug, Default, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct WhereReport {
    pub meta: ReportMeta,
    pub income: Amount,
    /// Only the directions that had anything, in a fixed order.
    pub rows: Vec<WhereRow>,
    /// Income not spent: it stays, or went into the rows below spending.
    pub left: Amount,
}

impl WhereRow {
    fn new(kind: WhereKind) -> Self {
        Self {
            kind,
            value: Amount::ZERO,
            count: 0,
            items: Vec::new(),
            partial: false,
            overlap: false,
        }
    }

    fn add(&mut self, item: WhereItem) {
        match item.value {
            Some(value) => self.value += value,
            None => self.partial = true,
        }
        self.count += 1;
        self.items.push(item);
    }

    /// Biggest first; a row with nothing is dropped.
    fn finish(mut self) -> Option<Self> {
        if self.count == 0 && self.value.is_zero() {
            return None;
        }
        self.items.sort_by(|left, right| {
            right
                .value
                .unwrap_or_default()
                .cmp(&left.value.unwrap_or_default())
        });
        self.items.truncate(WHERE_ITEMS);
        Some(self)
    }
}

pub(crate) fn where_report(books: &Books, ctx: &Ctx) -> WhereReport {
    let (from, to) = (ctx.start(), ctx.end());
    let tree = kopek_model::CategoryTree::new(&books.doc().categories);
    let mut income = Amount::ZERO;
    let mut categories: BTreeMap<String, Amount> = BTreeMap::new();
    let mut spending = WhereRow::new(WhereKind::Spending);
    for flow in report_flows(books, ctx, from, to) {
        let month = Ctx::flow_month(&flow);
        let value = ctx.shown(flow.value, month);
        match flow.class {
            FlowClass::Income => income += value,
            FlowClass::Fixed | FlowClass::Daily => {
                // The row counts each operation once; an item is a top-level
                // category, once per operation however many of its
                // subcategories it carries (spec «Subcategories»).
                spending.value += value;
                spending.count += 1;
                let roots = if flow.categories.is_empty() {
                    std::collections::BTreeSet::from([String::new()])
                } else {
                    tree.roots(&flow.categories)
                };
                for key in roots {
                    *categories.entry(key).or_default() += value;
                }
            }
            _ => {}
        }
    }
    let items_total = categories
        .values()
        .fold(Amount::ZERO, |sum, value| sum + *value);
    spending.overlap = items_total > spending.value;
    spending.items = categories
        .into_iter()
        .map(|(key, value)| WhereItem {
            label: key,
            value: Some(value),
            ..WhereItem::default()
        })
        .collect();
    let spent = spending.value;

    let book = books.rate_book();
    let mut lent = WhereRow::new(WhereKind::Lent);
    let mut moved = WhereRow::new(WhereKind::Moved);
    let mut invested = WhereRow::new(WhereKind::Invested);
    for tx in &books.doc().transactions {
        let secs = secs_or_now(&tx.meta().timestamp);
        if secs < from || secs >= to || !in_scope(ctx, tx) {
            continue;
        }
        match tx {
            Transaction::Transfer(inner) => {
                let value = value_of(book, &ctx.currency, inner.amount, &inner.asset.symbol, secs);
                let item = WhereItem {
                    qty: inner.amount,
                    unit: inner.asset.symbol.clone(),
                    value,
                    comment: inner.meta.comment.clone(),
                    at: inner.meta.timestamp.clone(),
                    ..WhereItem::default()
                };
                match (inner.debt, &inner.from, &inner.to) {
                    (Some(DebtEffect::Lend), from, to) => lent.add(WhereItem {
                        label: account_name(books.doc(), to),
                        to: Some(account_name(books.doc(), from)),
                        ..item
                    }),
                    (None, AccountRef::Store(from), AccountRef::Store(to)) => {
                        moved.add(WhereItem {
                            label: store_label(books.doc(), from),
                            to: Some(store_label(books.doc(), to)),
                            to_store_id: Some(to.clone()),
                            ..item
                        })
                    }
                    _ => {}
                }
            }
            Transaction::Convert(inner) => {
                if let (AccountRef::Store(from), AccountRef::Store(to)) =
                    (&inner.from.account, &inner.to.account)
                {
                    moved.add(WhereItem {
                        label: store_label(books.doc(), from),
                        to: Some(store_label(books.doc(), to)),
                        to_store_id: Some(to.clone()),
                        qty: inner.from.amount,
                        unit: inner.from.asset.symbol.clone(),
                        got_qty: Some(inner.to.amount),
                        got_unit: Some(inner.to.asset.symbol.clone()),
                        value: value_of(
                            book,
                            &ctx.currency,
                            inner.from.amount,
                            &inner.from.asset.symbol,
                            secs,
                        ),
                        comment: inner.meta.comment.clone(),
                        at: inner.meta.timestamp.clone(),
                    });
                }
            }
            Transaction::TradeSpot(inner) => invested.add(WhereItem {
                label: store_label(books.doc(), &inner.store_id),
                qty: inner.sold.qty,
                unit: inner.sold.asset.symbol.clone(),
                got_qty: Some(inner.bought.qty),
                got_unit: Some(inner.bought.asset.symbol.clone()),
                value: value_of(
                    book,
                    &ctx.currency,
                    inner.sold.qty,
                    &inner.sold.asset.symbol,
                    secs,
                ),
                comment: inner.meta.comment.clone(),
                at: inner.meta.timestamp.clone(),
                ..WhereItem::default()
            }),
            _ => {}
        }
    }
    let losses = loss_report(books, ctx);
    let mut lost = WhereRow::new(WhereKind::Losses);
    lost.value = losses.losses.total.total;
    lost.count = losses
        .losses
        .by_kind
        .iter()
        .map(|bucket| bucket.count)
        .sum();
    lost.partial = losses.losses.incomplete > 0;

    WhereReport {
        meta: ctx.meta(),
        income,
        rows: [spending, lent, moved, invested, lost]
            .into_iter()
            .filter_map(WhereRow::finish)
            .collect(),
        left: income - spent,
    }
}

fn in_scope(ctx: &Ctx, tx: &Transaction) -> bool {
    ctx.scope
        .as_ref()
        .is_none_or(|ids| tx.legs().iter().any(|leg| ids.contains(&leg.store_id)))
}

fn value_of(book: &RateBook, currency: &str, qty: Amount, unit: &str, secs: i64) -> Option<Amount> {
    book.convert(qty.abs(), unit, currency, secs)
}

fn store_label(doc: &VaultDoc, id: &str) -> String {
    find_store(doc, id)
        .map(|store| store.name.clone())
        .unwrap_or_default()
}

fn account_name(doc: &VaultDoc, account: &AccountRef) -> String {
    match account {
        AccountRef::Store(id) => store_label(doc, id),
        AccountRef::Contact { contact_id, .. } => doc
            .contacts
            .iter()
            .find(|contact| &contact.id == contact_id)
            .map(|contact| contact.name.clone())
            .unwrap_or_default(),
        AccountRef::Raw(text) => text.clone(),
    }
}
