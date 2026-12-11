//! The categories report: spending and income by category and month, with
//! one level of subcategories (spec «Subcategories»).
//!
//! The counting rule: an operation counts once in every category it carries
//! and once in the parent of each of those. Group totals are the sum of
//! distinct operations, never the sum of the rows, so rows may add up to
//! more than their group (`overlap`) and subcategories to more than their
//! parent (`children_overlap`).

use std::collections::{BTreeMap, BTreeSet};

use kopek_base::Amount;
use kopek_model::{CategoryGroup, CategoryTree};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;

use super::overview::{
    CategoriesReport, CategoryGroupBlock, CategoryRow, Ctx, UnpricedSpending, count, hundred, pct,
    report_flows,
};

/// One row while it is being summed.
struct Cells {
    /// Per report month.
    cells: Vec<Amount>,
    /// The operations in the category itself, without a subcategory; per month.
    direct: Vec<Amount>,
    /// The previous period of the same length.
    previous: Amount,
    /// Operations of the period without a rate.
    unpriced: u32,
}

impl Cells {
    fn new(span: usize) -> Self {
        Self {
            cells: vec![Amount::ZERO; span],
            direct: vec![Amount::ZERO; span],
            previous: Amount::ZERO,
            unpriced: 0,
        }
    }
}

const GROUPS: [CategoryGroup; 5] = [
    CategoryGroup::Income,
    CategoryGroup::Fixed,
    CategoryGroup::Daily,
    CategoryGroup::Savings,
    CategoryGroup::Service,
];

fn order(group: CategoryGroup) -> usize {
    GROUPS.iter().position(|known| *known == group).unwrap_or(0)
}

fn group_of(class: FlowClass) -> Option<CategoryGroup> {
    match class {
        FlowClass::Income => Some(CategoryGroup::Income),
        FlowClass::Fixed => Some(CategoryGroup::Fixed),
        FlowClass::Daily => Some(CategoryGroup::Daily),
        FlowClass::Savings => Some(CategoryGroup::Savings),
        _ => None,
    }
}

/// The keys an operation counts in: every carried category and its parent,
/// each once; `""` for an operation without a category.
fn counted_in(tree: &CategoryTree<'_>, categories: &[String]) -> BTreeSet<String> {
    if categories.is_empty() {
        return BTreeSet::from([String::new()]);
    }
    tree.rollup(categories)
}

fn sum(cells: &[Amount]) -> Amount {
    cells.iter().fold(Amount::ZERO, |total, cell| total + *cell)
}

pub fn categories_report(books: &Books, ctx: &Ctx) -> CategoriesReport {
    let span = ctx.months.len();
    let tree = CategoryTree::new(&books.doc().categories);
    let flows = report_flows(
        books,
        ctx,
        ctx.cal.start_of(ctx.previous_start()),
        ctx.end(),
    );
    let mut table: BTreeMap<(usize, String), Cells> = BTreeMap::new();
    // Distinct operations per group and month: what the group totals are.
    let mut distinct: BTreeMap<usize, Vec<Amount>> = BTreeMap::new();
    let mut unpriced = UnpricedSpending::default();
    for flow in &flows {
        let Some(group) = group_of(flow.class) else {
            continue;
        };
        let month = Ctx::flow_month(flow);
        let index = ctx.index_of(month);
        if let Some(index) = index {
            distinct
                .entry(order(group))
                .or_insert_with(|| vec![Amount::ZERO; span])[index] += flow.value;
            if !flow.priced() && matches!(group, CategoryGroup::Fixed | CategoryGroup::Daily) {
                unpriced.count += 1;
                unpriced.days.push(flow.date.format("%Y-%m-%d").to_string());
                unpriced.currencies.extend(flow.missing.iter().cloned());
            }
        }
        for key in counted_in(&tree, &flow.categories) {
            let direct = !key.is_empty() && tree.exact(&key, &flow.categories);
            let entry = table
                .entry((order(group), key))
                .or_insert_with(|| Cells::new(span));
            match index {
                Some(index) => {
                    entry.cells[index] += flow.value;
                    if direct {
                        entry.direct[index] += flow.value;
                    }
                    if !flow.priced() {
                        entry.unpriced += 1;
                    }
                }
                None => entry.previous += ctx.restated(flow.value, month),
            }
        }
    }
    unpriced.days.sort();
    unpriced.days.dedup();
    unpriced.currencies.sort();
    unpriced.currencies.dedup();

    // Today's money is applied to each month's sum once, and the previous period's flows
    // are restated the same way so the two sides compare like with like.
    let shown = |cells: &mut Vec<Amount>| {
        for (cell, month) in cells.iter_mut().zip(&ctx.months) {
            *cell = ctx.shown(*cell, *month);
        }
    };
    let mut rows_by_group: BTreeMap<usize, Vec<CategoryRow>> = BTreeMap::new();
    for ((group_order, key), mut cells) in table {
        shown(&mut cells.cells);
        shown(&mut cells.direct);
        if ctx.real {
            cells.previous = cells.previous.round(2);
        }
        let total = sum(&cells.cells);
        if total.is_zero() && cells.previous.is_zero() && cells.unpriced == 0 {
            continue;
        }
        let parent = (!key.is_empty())
            .then(|| tree.parent_of(&key).map(str::to_string))
            .flatten();
        let previous = cells.previous;
        rows_by_group
            .entry(group_order)
            .or_default()
            .push(CategoryRow {
                parent,
                group: Some(GROUPS[group_order]),
                // Over the months it had spending, not over quiet ones.
                average: (total
                    / count(
                        cells
                            .cells
                            .iter()
                            .filter(|cell| !cell.is_zero())
                            .count()
                            .max(1),
                    ))
                .round(2),
                total,
                share: Amount::ZERO,
                delta_pct: (!previous.is_zero())
                    .then(|| ((total - previous) / previous.abs() * hundred()).round(1)),
                direct: if tree.has_children(&key) {
                    sum(&cells.direct)
                } else {
                    Amount::ZERO
                },
                children_overlap: false,
                unpriced: cells.unpriced,
                cells: cells.cells,
                key,
            });
    }

    let mut blocks: Vec<CategoryGroupBlock> = Vec::new();
    for (group_order, rows) in rows_by_group {
        let mut totals = distinct
            .remove(&group_order)
            .unwrap_or_else(|| vec![Amount::ZERO; span]);
        shown(&mut totals);
        let total = sum(&totals);
        blocks.push(block(GROUPS[group_order], rows, totals, total));
    }

    let mut top: Vec<CategoryRow> = blocks
        .iter()
        .filter(|block| {
            matches!(
                block.group,
                Some(CategoryGroup::Fixed | CategoryGroup::Daily)
            )
        })
        .flat_map(|block| {
            block
                .rows
                .iter()
                .filter(|row| row.parent.is_none())
                .cloned()
        })
        .collect();
    top.sort_by(|left, right| right.total.cmp(&left.total).then(left.key.cmp(&right.key)));
    top.truncate(5);
    CategoriesReport {
        meta: ctx.meta(),
        groups: blocks,
        top,
        unpriced,
    }
}

/// A group's block: shares of its distinct total, the overlap flags, and
/// every top-level row followed by its subcategories, biggest first.
fn block(
    group: CategoryGroup,
    mut rows: Vec<CategoryRow>,
    totals: Vec<Amount>,
    total: Amount,
) -> CategoryGroupBlock {
    for row in &mut rows {
        // A refund can leave a row or the whole below zero: a share is a part of the spending, within 0..=100.
        row.share = if total.is_positive() {
            pct(row.total, total).max(Amount::ZERO).min(hundred())
        } else {
            Amount::ZERO
        };
    }
    let biggest_first = |left: &CategoryRow, right: &CategoryRow| {
        right.total.cmp(&left.total).then(left.key.cmp(&right.key))
    };
    rows.sort_by(biggest_first);
    let (top_level, mut children): (Vec<CategoryRow>, Vec<CategoryRow>) =
        rows.into_iter().partition(|row| row.parent.is_none());
    let overlap = sum(&top_level.iter().map(|row| row.total).collect::<Vec<_>>()) > total;
    let mut ordered = Vec::with_capacity(top_level.len() + children.len());
    for mut parent in top_level {
        let (own, rest): (Vec<CategoryRow>, Vec<CategoryRow>) = children
            .into_iter()
            .partition(|child| child.parent.as_deref() == Some(parent.key.as_str()));
        children = rest;
        let children_total = sum(&own.iter().map(|child| child.total).collect::<Vec<_>>());
        parent.children_overlap = children_total > parent.total;
        ordered.push(parent);
        ordered.extend(own);
    }
    // A subcategory whose parent counted nothing in this group still shows.
    ordered.extend(children);
    CategoryGroupBlock {
        group: Some(group),
        rows: ordered,
        totals,
        total,
        overlap,
    }
}
