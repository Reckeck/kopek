//! The goals' share of the budget's «what to do» list: a goal is behind when this month's contributions do not
//! cover what it needs each month, or when the pace misses its deadline.

use chrono::{Datelike, NaiveDate};

use crate::Amount;
use crate::calendar::{self, Calendar};
use crate::money::books::Books;
use crate::planning::goals::{GoalProgress, goal_allocations, resolve_scope};
use crate::usecases::planning::goals::{contributions, goal_progress, goal_savers};
use crate::usecases::reports::budget_actions::{BudgetAction, BudgetActionCode, BudgetActionExtra};

/// What the goal needs each month: the larger of the plan's and the commitment's.
fn required_per_month(progress: &GoalProgress) -> Option<Amount> {
    match (progress.need_per_month, progress.goal.monthly_commitment) {
        (Some(need), Some(commitment)) => Some(need.max(commitment)),
        (need, commitment) => need.or(commitment),
    }
}

/// The target date is set, not reached, and the pace reaches it later or never.
fn misses_deadline(progress: &GoalProgress, cal: &Calendar) -> bool {
    let goal = &progress.goal;
    let Some(deadline) = goal
        .deadline
        .as_deref()
        .and_then(|iso| cal.date_of_iso(iso))
    else {
        return false;
    };
    if progress.saved >= goal.target_amount {
        return false;
    }
    match progress.forecast.as_deref() {
        Some(date) => date > deadline.format("%Y-%m-%d").to_string().as_str(),
        None => true,
    }
}

/// An automation or a saving workflow already moves money into the goal's wallets.
fn funded_automatically(books: &Books<'_>, progress: &GoalProgress, scope: &[String]) -> bool {
    use kopek_model::TransactionDraft;
    !goal_savers(books.doc(), &progress.goal).is_empty()
        || crate::planning::automation_plan::automations(books)
            .iter()
            .filter(|automation| automation.active)
            .any(|automation| match &automation.template {
                TransactionDraft::Transfer(transfer) => transfer
                    .to
                    .store_id()
                    .is_some_and(|store| scope.iter().any(|own| own == store)),
                TransactionDraft::Topup(topup) => scope.contains(&topup.store_id),
                _ => false,
            })
}

fn in_budget_currency(books: &Books<'_>, value: Amount, from: &str, to: &str, now: i64) -> Amount {
    books
        .rate_book()
        .convert(value, from, to, now)
        .unwrap_or(value)
}

/// Goals behind for the month starting `first`, in the budget currency. A running month is judged from its
/// middle on, so a goal is not «behind» on the first day; a month still ahead is not judged.
pub(crate) fn goal_actions(
    books: &Books<'_>,
    first: NaiveDate,
    currency: &str,
    now: i64,
    zone: &str,
) -> Vec<BudgetAction> {
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    let this_month = calendar::first_of_month(today);
    if first > this_month {
        return Vec::new();
    }
    let judged = first < this_month || today.day() * 2 >= calendar::days_in_month(first);
    let (from, to) = cal.month_bounds(first);
    let allocations = goal_allocations(books, &cal, now);
    goal_progress(books, now, zone)
        .into_iter()
        .filter_map(|progress| {
            let goal = &progress.goal;
            let scope = resolve_scope(books, &goal.scope);
            let (allocated, scope_value) = allocations.get(&goal.id).copied().unwrap_or_default();
            let share = if scope_value.is_zero() {
                Amount::ZERO
            } else {
                allocated / scope_value
            };
            let put =
                (contributions(books, &scope, &goal.currency, from, to) * share).max(Amount::ZERO);
            let required = required_per_month(&progress);
            let month_gap = required
                .filter(|_| judged)
                .map_or(Amount::ZERO, |needed| (needed - put).max(Amount::ZERO));
            let projected_miss = misses_deadline(&progress, &cal);
            if month_gap.is_zero() && !projected_miss {
                return None;
            }
            let plan_gap = progress.need_per_month.map_or(Amount::ZERO, |need| {
                (need - goal.monthly_commitment.unwrap_or(Amount::ZERO)).max(Amount::ZERO)
            });
            let gap = if month_gap.is_zero() {
                plan_gap
            } else {
                month_gap
            };
            let convert = |value| in_budget_currency(books, value, &goal.currency, currency, now);
            let scope_ids: Vec<String> = scope.into_iter().collect();
            Some(BudgetAction {
                amount: Some(convert(gap)),
                extra: Some(BudgetActionExtra::Goal {
                    need_per_month: progress.need_per_month.map(convert),
                    contributed: convert(put),
                    projected_miss,
                    automated: funded_automatically(books, &progress, &scope_ids),
                }),
                ..BudgetAction::new(BudgetActionCode::GoalBehind, &goal.id, &goal.name)
            })
        })
        .collect()
}
