//! The Budget page in one read (budget rework B1): hero, flexible categories, six months of structure, spending by
//! day and where the income went, all in the budget currency from one set of flows. Built on the cash-flow
//! classification, the spending calendar (the one `left` / per-day source) and the where-went report; nothing here
//! recomputes what those already know.

use std::collections::BTreeMap;

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_model::{BudgetPeriod, BudgetTarget, CategoryTree};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;
use kopek_planning::budget::budget_currency;
use kopek_planning::daily_budget::{days_to_payday, scheduled_daily_by_category};
use kopek_planning::flows::{Basis, Flow, flows_for_basis};
use kopek_planning::period::months_back;

use crate::overview::{CalendarMonth, ReportFilter, calendar_month, report_ctx};
use crate::where_went::{WhereKind, where_report};

/// Months in the structure bars and the category sparklines.
pub const OVERVIEW_MONTHS: usize = 6;
/// Previous full months the «usual» level of a category is the mean of.
const AVERAGE_MONTHS: usize = 3;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetOverview {
    pub currency: String,
    /// `YYYY-MM`.
    pub month: String,
    pub hero: BudgetHero,
    /// Left for everyday spending at the end of each day lived so far.
    pub burn: Vec<BurnPoint>,
    /// Everyday (flexible) categories, biggest spending first.
    pub categories: Vec<BudgetCategory>,
    /// Oldest first, the shown month last.
    pub structure: Vec<StructureMonth>,
    /// Every day of the month.
    pub days: Vec<BudgetDay>,
    /// The rows add up to the income exactly.
    #[serde(rename = "where")]
    #[cfg_attr(feature = "ts", ts(rename = "where"))]
    pub where_went: BudgetWhere,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetHero {
    /// What is left for everyday spending to the month's end: the month's pool less what is spent. `None` without
    /// income to plan from.
    pub left: Option<Amount>,
    /// `left` spread over the days after the day shown: the same number the pace screen reads.
    pub per_day: Option<Amount>,
    /// What an even pace would leave by now.
    pub plan_left_today: Option<Amount>,
    /// Left at the month's end at the pace so far; negative is a shortfall.
    pub forecast_end: Option<Amount>,
    pub income: Amount,
    /// Mandatory plus everyday.
    pub spent: Amount,
    pub spent_fixed: Amount,
    pub spent_flexible: Amount,
    /// Moved to savings and goal stores.
    pub put_aside: Amount,
    /// Share of the income not spent, percent.
    pub savings_rate_pct: Amount,
    /// The plan's savings share, percent, when one is set.
    pub savings_target_pct: Option<Amount>,
    /// Days to the next planned income (the running month only).
    pub days_to_payday: Option<u32>,
    pub upcoming: UpcomingTotal,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UpcomingTotal {
    pub count: u32,
    pub amount: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BurnPoint {
    /// Day of the month, from 1.
    pub day: u32,
    pub left: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetCategory {
    /// `Category::key` of a top-level category; empty for operations without one.
    pub category_id: String,
    pub name: String,
    pub spent: Amount,
    /// The month limit in the budget currency.
    pub limit: Option<Amount>,
    /// Mean of the three previous full months.
    pub avg3: Amount,
    /// Six months, oldest first; the shown month's slot is its forecast.
    pub months: Vec<Amount>,
    /// The month's end: the pace so far, or what is spent plus what is scheduled for a category paid by schedule.
    pub forecast: Amount,
    /// Where `spent` is made of: each operation once, so they add up to `spent`.
    pub subcategories: Vec<BudgetSubcategory>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetSubcategory {
    pub id: String,
    pub name: String,
    pub spent: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct StructureMonth {
    /// `YYYY-MM`.
    pub month: String,
    pub fixed: Amount,
    pub flexible: Amount,
    pub put_aside: Amount,
    pub income: Amount,
    /// The shown month only: everyday spending at its end (the sum of the categories' forecasts).
    pub flexible_forecast: Option<Amount>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetDay {
    /// Day of the month, from 1.
    pub day: u32,
    /// Mandatory plus everyday.
    pub spent: Amount,
    /// A scheduled payment falls on (or fell on) the day.
    pub scheduled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum BudgetWhereKind {
    Spent,
    PutAside,
    Invested,
    Lent,
    ExchangeLosses,
    Left,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetWhereRow {
    pub kind: BudgetWhereKind,
    pub value: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetWhere {
    pub income: Amount,
    pub rows: Vec<BudgetWhereRow>,
}

/// One month of flows, folded the way the page shows them.
#[derive(Default, Clone, Copy)]
struct MonthTotals {
    income: Amount,
    fixed: Amount,
    flexible: Amount,
    put_aside: Amount,
}

/// A top-level category's spending over the months and, for the shown month, by the category operations carry.
#[derive(Default)]
struct CategoryTotals {
    months: [Amount; OVERVIEW_MONTHS],
    parts: BTreeMap<String, Amount>,
}

/// Everything the flows of the six months fold into.
struct Folded {
    months: [MonthTotals; OVERVIEW_MONTHS],
    categories: BTreeMap<String, CategoryTotals>,
}

fn fold_flows(flows: &[Flow], keys: &[String], tree: &CategoryTree<'_>) -> Folded {
    let mut folded = Folded {
        months: [MonthTotals::default(); OVERVIEW_MONTHS],
        categories: BTreeMap::new(),
    };
    for flow in flows {
        let Some(slot) = keys.iter().position(|key| *key == flow.month) else {
            continue;
        };
        let totals = &mut folded.months[slot];
        match flow.class {
            FlowClass::Income => totals.income += flow.value,
            FlowClass::Fixed => totals.fixed += flow.value,
            FlowClass::Savings => totals.put_aside += flow.value,
            FlowClass::Daily => {
                totals.flexible += flow.value;
                // The most specific category, once: parts then add up to the spending.
                let part = tree
                    .fold(&flow.categories)
                    .into_iter()
                    .next()
                    .unwrap_or_default();
                let root = tree.root_of(&part).to_owned();
                let entry = folded.categories.entry(root).or_default();
                entry.months[slot] += flow.value;
                if slot == OVERVIEW_MONTHS - 1 {
                    *entry.parts.entry(part).or_default() += flow.value;
                }
            }
            _ => {}
        }
    }
    folded
}

/// Where the shown month stands in time: lived days and days in all.
pub(crate) struct Timeline {
    pub(crate) elapsed: u32,
    pub(crate) total: u32,
}

impl Timeline {
    pub(crate) fn of(first: NaiveDate, today: NaiveDate) -> Self {
        let total = calendar::days_in_month(first);
        let elapsed = if today < first {
            0
        } else if calendar::first_of_month(today) == first {
            today.day()
        } else {
            total
        };
        Self { elapsed, total }
    }

    pub(crate) fn ahead(&self) -> u32 {
        self.total - self.elapsed
    }

    /// `spent` carried to the month's end at the pace so far; what is spent when the month is not running.
    pub(crate) fn linear(&self, spent: Amount) -> Amount {
        if self.elapsed == 0 || self.ahead() == 0 {
            return spent;
        }
        (spent / Amount::from(self.elapsed) * Amount::from(self.total)).round(2)
    }
}

fn subcategories(
    parts: &BTreeMap<String, Amount>,
    root: &str,
    tree: &CategoryTree<'_>,
) -> Vec<BudgetSubcategory> {
    if parts.keys().all(|key| key == root) {
        return Vec::new();
    }
    let mut rows: Vec<BudgetSubcategory> = parts
        .iter()
        .map(|(key, spent)| BudgetSubcategory {
            id: key.clone(),
            name: category_name(tree, key),
            spent: *spent,
        })
        .collect();
    rows.sort_by_key(|row| std::cmp::Reverse(row.spent));
    rows
}

pub(crate) fn category_name(tree: &CategoryTree<'_>, key: &str) -> String {
    tree.find(key)
        .and_then(|category| category.name.clone())
        .unwrap_or_else(|| key.to_owned())
}

pub(crate) fn month_limit(
    books: &Books<'_>,
    key: &str,
    currency: &str,
    now: i64,
) -> Option<Amount> {
    let book = books.rate_book();
    books
        .doc()
        .budgets
        .iter()
        .filter(|budget| budget.active && budget.period == BudgetPeriod::Month)
        .find(|budget| matches!(&budget.target, BudgetTarget::Category(target) if target == key))
        .and_then(|budget| book.convert(budget.limit, &budget.currency, currency, now))
}

struct Pace<'a> {
    timeline: &'a Timeline,
    scheduled: &'a BTreeMap<String, Amount>,
    running: bool,
}

fn category_rows(
    books: &Books<'_>,
    folded: Folded,
    pace: &Pace<'_>,
    (currency, now): (&str, i64),
) -> Vec<BudgetCategory> {
    let tree = CategoryTree::new(&books.doc().categories);
    let last = OVERVIEW_MONTHS - 1;
    let mut rows: Vec<BudgetCategory> = folded
        .categories
        .into_iter()
        .filter_map(|(key, totals)| {
            let spent = totals.months[last];
            let limit = month_limit(books, &key, currency, now);
            if spent.is_zero()
                && limit.is_none()
                && totals.months.iter().all(|value| value.is_zero())
            {
                return None;
            }
            let forecast = match pace.scheduled.get(&key) {
                Some(rest) if pace.running => spent + *rest,
                _ => pace.timeline.linear(spent),
            };
            let mut months = totals.months.to_vec();
            months[last] = forecast;
            let usual = totals.months[last - AVERAGE_MONTHS..last]
                .iter()
                .fold(Amount::ZERO, |sum, value| sum + *value);
            Some(BudgetCategory {
                name: category_name(&tree, &key),
                spent,
                limit,
                avg3: (usual / Amount::from(AVERAGE_MONTHS as u32)).round(2),
                months,
                forecast,
                subcategories: subcategories(&totals.parts, &key, &tree),
                category_id: key,
            })
        })
        .collect();
    rows.sort_by_key(|row| std::cmp::Reverse(row.spent));
    rows
}

/// The day of the calendar the hero reads: today inside the running month, else its first or last day.
fn reference_day(calendar: &CalendarMonth, timeline: &Timeline) -> Option<usize> {
    let index = timeline.elapsed.saturating_sub(1) as usize;
    (!calendar.days.is_empty()).then_some(index.min(calendar.days.len() - 1))
}

fn upcoming_total(
    books: &Books<'_>,
    calendar: &CalendarMonth,
    currency: &str,
    now: i64,
) -> UpcomingTotal {
    let book = books.rate_book();
    let mut total = UpcomingTotal {
        count: 0,
        amount: Amount::ZERO,
    };
    for item in &calendar.upcoming {
        let (Some(amount), Some(asset)) = (item.amount, item.asset.as_ref()) else {
            continue;
        };
        if !amount.is_negative() {
            continue;
        }
        total.count += 1;
        total.amount += book
            .convert(amount.abs(), &asset.symbol, currency, now)
            .unwrap_or(Amount::ZERO);
    }
    total
}

fn hero_figures(
    calendar: &CalendarMonth,
    timeline: &Timeline,
    spent_so_far_rate: Option<Amount>,
) -> (
    Option<Amount>,
    Option<Amount>,
    Option<Amount>,
    Option<Amount>,
) {
    let day = reference_day(calendar, timeline).and_then(|index| calendar.days.get(index));
    let left = day.and_then(|day| day.left);
    let per_day = day
        .and_then(|day| day.per_day_left)
        .or(left.map(|_| Amount::ZERO));
    let plan_left_today = calendar.budget.map(|pool| {
        (pool * Amount::from(timeline.ahead()) / Amount::from(timeline.total)).round(2)
    });
    let forecast_end = left.map(|rest| match spent_so_far_rate {
        Some(rate) => (rest - rate * Amount::from(timeline.ahead())).round(2),
        None => rest,
    });
    (left, per_day, plan_left_today, forecast_end)
}

/// `month` (`YYYY-MM`) of the Budget page read by `basis`, in the budget currency.
pub fn budget_overview(
    books: &Books<'_>,
    month: &str,
    basis: Basis,
    now: i64,
    zone: &str,
) -> Result<BudgetOverview> {
    let first = calendar::parse_month(month)
        .ok_or_else(|| Error::InvalidInput(format!("month {month}: expected YYYY-MM")))?;
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    let currency = budget_currency(books);
    let timeline = Timeline::of(first, today);
    let running = calendar::first_of_month(today) == first;
    let keys: Vec<String> = (0..OVERVIEW_MONTHS)
        .map(|slot| calendar::month_key(months_back(first, (OVERVIEW_MONTHS - 1 - slot) as u32)))
        .collect();
    let (from, _) = cal.month_bounds(months_back(first, (OVERVIEW_MONTHS - 1) as u32));
    let (_, to) = cal.month_bounds(first);
    let flows = flows_for_basis(books, &cal, &currency, from, to, basis);
    let tree = CategoryTree::new(&books.doc().categories);
    let folded = fold_flows(&flows, &keys, &tree);
    let last = OVERVIEW_MONTHS - 1;
    let shown = folded.months[last];
    let totals: Vec<MonthTotals> = folded.months.to_vec();

    let scheduled = if running {
        scheduled_daily_by_category(books, now, zone, &currency)
    } else {
        BTreeMap::new()
    };
    let pace = Pace {
        timeline: &timeline,
        scheduled: &scheduled,
        running,
    };
    let categories = category_rows(books, folded, &pace, (&currency, now));
    let flexible_forecast = categories
        .iter()
        .fold(Amount::ZERO, |sum, row| sum + row.forecast);

    let calendar = calendar_month(books, month, now, zone)?;
    let day = reference_day(&calendar, &timeline).and_then(|index| calendar.days.get(index));
    let rate = calendar
        .budget
        .zip(day.and_then(|day| day.left))
        .and_then(|(pool, rest)| {
            (timeline.elapsed > 0).then(|| (pool - rest) / Amount::from(timeline.elapsed))
        });
    let (left, per_day, plan_left_today, forecast_end) = hero_figures(&calendar, &timeline, rate);

    let spent = shown.fixed + shown.flexible;
    let saved_pct = if shown.income.is_positive() {
        ((shown.income - spent) / shown.income * Amount::from(100u32)).round(1)
    } else {
        Amount::ZERO
    };
    let target = books.doc().settings.savings_rate;
    let hero = BudgetHero {
        left,
        per_day,
        plan_left_today,
        forecast_end,
        income: shown.income,
        spent,
        spent_fixed: shown.fixed,
        spent_flexible: shown.flexible,
        put_aside: shown.put_aside,
        savings_rate_pct: saved_pct,
        savings_target_pct: target
            .is_positive()
            .then(|| (target * Amount::from(100u32)).round(1)),
        days_to_payday: running.then(|| days_to_payday(books, now, zone)).flatten(),
        upcoming: upcoming_total(books, &calendar, &currency, now),
    };
    let burn = calendar
        .days
        .iter()
        .enumerate()
        .filter(|(_, day)| !day.forecast)
        .filter_map(|(index, day)| {
            day.left.map(|left| BurnPoint {
                day: index as u32 + 1,
                left,
            })
        })
        .collect();
    let scheduled_days: Vec<u32> = calendar
        .upcoming
        .iter()
        .filter_map(|item| item.date.get(8..10)?.parse().ok())
        .collect();
    let days = calendar
        .days
        .iter()
        .enumerate()
        .map(|(index, day)| BudgetDay {
            day: index as u32 + 1,
            spent: day.spent,
            scheduled: scheduled_days.contains(&(index as u32 + 1)) || day.spent > day.daily,
        })
        .collect();
    let structure = totals
        .iter()
        .zip(&keys)
        .enumerate()
        .map(|(slot, (month_totals, key))| StructureMonth {
            month: key.clone(),
            fixed: month_totals.fixed,
            flexible: month_totals.flexible,
            put_aside: month_totals.put_aside,
            income: month_totals.income,
            flexible_forecast: (slot == last).then_some(flexible_forecast),
        })
        .collect();
    let where_went = where_split(books, month, &currency, basis, now, zone, &hero)?;
    Ok(BudgetOverview {
        currency,
        month: calendar::month_key(first),
        hero,
        burn,
        categories,
        structure,
        days,
        where_went,
    })
}

/// The income split: what the page's own figures say (spent, put aside) next to the where-went report's invested,
/// lent and exchange losses; `left` is what remains, so the rows always add up to the income.
fn where_split(
    books: &Books<'_>,
    month: &str,
    currency: &str,
    basis: Basis,
    now: i64,
    zone: &str,
    hero: &BudgetHero,
) -> Result<BudgetWhere> {
    let filter = ReportFilter {
        from: Some(month.to_owned()),
        to: Some(month.to_owned()),
        currency: Some(currency.to_owned()),
        basis: Some(basis),
        ..ReportFilter::default()
    };
    let report = where_report(books, &report_ctx(books, &filter, now, zone)?);
    let of = |kind: WhereKind| {
        report
            .rows
            .iter()
            .find(|row| row.kind == kind)
            .map_or(Amount::ZERO, |row| row.value)
    };
    let (invested, lent, losses) = (
        of(WhereKind::Invested),
        of(WhereKind::Lent),
        of(WhereKind::Losses),
    );
    let left = hero.income - hero.spent - hero.put_aside - invested - lent - losses;
    let row = |kind, value| BudgetWhereRow { kind, value };
    Ok(BudgetWhere {
        income: hero.income,
        rows: vec![
            row(BudgetWhereKind::Spent, hero.spent),
            row(BudgetWhereKind::PutAside, hero.put_aside),
            row(BudgetWhereKind::Invested, invested),
            row(BudgetWhereKind::Lent, lent),
            row(BudgetWhereKind::ExchangeLosses, losses),
            row(BudgetWhereKind::Left, left),
        ],
    })
}
