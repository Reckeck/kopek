//! The Budget page's «what to do» list (budget rework B2): what the month says to act on, most important first,
//! each item with the numbers and the entity its button needs. The categories come from the overview (one source),
//! the goals from the goals' progress, the repeating payments from the detector in `planning::recurring_detect`.
//! A dismissed item stays hidden for the month it was dismissed in.

use std::collections::BTreeMap;

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::Amount;
use crate::calendar::{self, Calendar};
use crate::error::{Error, Result};
use crate::money::books::Books;
use crate::planning::budget::budget_currency;
use crate::planning::flows::{Basis, flows_for_basis};
use crate::planning::period::months_back;
use crate::planning::recurring_detect::unautomated_recurring;
use crate::reports::budget_overview::{BudgetCategory, OVERVIEW_MONTHS, budget_overview};
use crate::service::Session;
use crate::usecases::reports::budget_goal_actions::goal_actions;

/// Months in a row a category must have grown to be flagged.
const GROWTH_MONTHS: usize = 3;

/// Which kind of item it is; the order here is the order of importance.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum BudgetActionCode {
    /// A category is over its limit.
    Overspent,
    /// Within the limit so far, but the pace carries it over.
    ForecastOver,
    /// A goal gets less than it needs.
    GoalBehind,
    /// A payment repeats every month and no automation makes it.
    RecurringUnautomated,
    /// A category without a limit has grown for months.
    GrowingUnlimited,
}

impl BudgetActionCode {
    fn as_str(self) -> &'static str {
        match self {
            Self::Overspent => "overspent",
            Self::ForecastOver => "forecast_over",
            Self::GoalBehind => "goal_behind",
            Self::RecurringUnautomated => "recurring_unautomated",
            Self::GrowingUnlimited => "growing_unlimited",
        }
    }
}

/// What only some codes carry.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum BudgetActionExtra {
    Growing {
        /// Spending of the first and the last month of the growth.
        first: Amount,
        last: Amount,
        /// Months it grew over.
        months: u32,
    },
    Goal {
        /// What the goal needs each month, in the budget currency.
        need_per_month: Option<Amount>,
        /// Put into the goal this month, in the budget currency.
        contributed: Amount,
        /// The pace misses the deadline.
        projected_miss: bool,
        /// An automation or a saving workflow already funds it.
        automated: bool,
    },
    Recurring {
        category_id: Option<String>,
        category_name: Option<String>,
        /// Typical day of the month.
        day: u32,
        /// Months in a row it repeated.
        months: u32,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BudgetAction {
    pub code: BudgetActionCode,
    /// The category, goal or payee the item is about: what a button opens and what a dismissal names.
    pub subject_id: Option<String>,
    pub subject_name: Option<String>,
    /// The headline sum: the overrun, the forecast overrun, the growth, the monthly gap or the typical payment.
    pub amount: Option<Amount>,
    pub limit: Option<Amount>,
    pub forecast: Option<Amount>,
    /// The mean of the three previous months.
    pub usual: Option<Amount>,
    pub extra: Option<BudgetActionExtra>,
}

impl BudgetAction {
    pub(crate) fn new(code: BudgetActionCode, subject_id: &str, subject_name: &str) -> Self {
        Self {
            code,
            subject_id: Some(subject_id.to_owned()),
            subject_name: Some(subject_name.to_owned()),
            amount: None,
            limit: None,
            forecast: None,
            usual: None,
            extra: None,
        }
    }
}

fn dismissal_key(month: &str, code: BudgetActionCode, subject_id: Option<&str>) -> String {
    format!(
        "{month}|{}|{}",
        code.as_str(),
        subject_id.unwrap_or_default()
    )
}

fn category_action(row: &BudgetCategory, running: bool) -> Option<BudgetAction> {
    let limit = row.limit?;
    let code = if row.spent > limit {
        BudgetActionCode::Overspent
    } else if running && row.forecast > limit {
        BudgetActionCode::ForecastOver
    } else {
        return None;
    };
    let over = if code == BudgetActionCode::Overspent {
        row.spent - limit
    } else {
        row.forecast - limit
    };
    Some(BudgetAction {
        amount: Some(over),
        limit: Some(limit),
        forecast: Some(row.forecast),
        usual: Some(row.avg3),
        ..BudgetAction::new(code, &row.category_id, &row.name)
    })
}

/// The newest run of at least [`GROWTH_MONTHS`] rises in a row, as `(first, last)` spending.
fn growth(series: &[Amount]) -> Option<(Amount, Amount, usize)> {
    let rises = series
        .windows(2)
        .rev()
        .take_while(|pair| pair[0].is_positive() && pair[1] > pair[0])
        .count();
    if rises < GROWTH_MONTHS {
        return None;
    }
    let first = series[series.len() - 1 - rises];
    first
        .is_positive()
        .then(|| (first, series[series.len() - 1], rises))
}

fn growing_action(row: &BudgetCategory, running: bool) -> Option<BudgetAction> {
    if row.limit.is_some() {
        return None;
    }
    // The running month's last slot is a forecast, not a month yet.
    let full = if running {
        &row.months[..OVERVIEW_MONTHS - 1]
    } else {
        &row.months[..]
    };
    let (first, last, rises) = growth(full)?;
    Some(BudgetAction {
        amount: Some(last - first),
        usual: Some(row.avg3),
        extra: Some(BudgetActionExtra::Growing {
            first,
            last,
            months: rises as u32,
        }),
        ..BudgetAction::new(
            BudgetActionCode::GrowingUnlimited,
            &row.category_id,
            &row.name,
        )
    })
}

fn recurring_actions(
    books: &Books<'_>,
    first: NaiveDate,
    basis: Basis,
    (now, zone): (i64, &str),
) -> Vec<BudgetAction> {
    let cal = Calendar::new(zone);
    let currency = budget_currency(books);
    let window: Vec<String> = (1..=OVERVIEW_MONTHS as u32)
        .rev()
        .map(|back| calendar::month_key(months_back(first, back)))
        .collect();
    let (from, _) = cal.month_bounds(months_back(first, OVERVIEW_MONTHS as u32));
    let (_, to) = cal.month_bounds(months_back(first, 1));
    let flows = flows_for_basis(books, &cal, &currency, from, to, basis);
    let names: BTreeMap<&str, String> = books
        .doc()
        .categories
        .iter()
        .filter_map(|category| Some((category.key.as_str(), category.name.clone()?)))
        .collect();
    unautomated_recurring(books, &flows, &window, &currency, now)
        .into_iter()
        .map(|found| BudgetAction {
            amount: Some(found.amount),
            extra: Some(BudgetActionExtra::Recurring {
                category_name: found
                    .category
                    .as_deref()
                    .and_then(|key| names.get(key).cloned()),
                category_id: found.category,
                day: found.day,
                months: found.months,
            }),
            ..BudgetAction::new(
                BudgetActionCode::RecurringUnautomated,
                &found.payee_key,
                &found.payee,
            )
        })
        .collect()
}

/// The month's items, most important first and, inside one code, the biggest sum first; without the dismissed.
pub fn budget_actions(
    books: &Books<'_>,
    month: &str,
    basis: Basis,
    now: i64,
    zone: &str,
) -> Result<Vec<BudgetAction>> {
    let first = calendar::parse_month(month)
        .ok_or_else(|| Error::InvalidInput(format!("month {month}: expected YYYY-MM")))?;
    let today = Calendar::new(zone).date_of(now);
    let running = calendar::first_of_month(today) == first;
    let overview = budget_overview(books, month, basis, now, zone)?;
    let mut actions: Vec<BudgetAction> = overview
        .categories
        .iter()
        .flat_map(|row| [category_action(row, running), growing_action(row, running)])
        .flatten()
        .collect();
    actions.extend(goal_actions(books, first, &overview.currency, now, zone));
    actions.extend(recurring_actions(books, first, basis, (now, zone)));
    let dismissed = &books.doc().settings.dismissed_budget_actions;
    actions.retain(|action| {
        let key = dismissal_key(&overview.month, action.code, action.subject_id.as_deref());
        !dismissed.contains(&key)
    });
    actions.sort_by(|left, right| {
        left.code
            .cmp(&right.code)
            .then(right.amount.cmp(&left.amount))
    });
    Ok(actions)
}

/// Hide one item for `month` (`YYYY-MM`); doing it twice is the same as once.
pub fn dismiss_budget_action(
    vault: &mut Session,
    month: &str,
    code: BudgetActionCode,
    subject_id: Option<&str>,
) -> Result<()> {
    calendar::parse_month(month)
        .ok_or_else(|| Error::InvalidInput(format!("month {month}: expected YYYY-MM")))?;
    let key = dismissal_key(month, code, subject_id);
    if vault.doc.settings.dismissed_budget_actions.contains(&key) {
        return Ok(());
    }
    vault.transact(|tx| {
        tx.doc_mut().settings.dismissed_budget_actions.push(key);
        Ok(())
    })
}
