//! The month plan as a draft (budget rework W4, decisions D5 and D6): what the plan's settings give before and
//! after a change — the split of the income, the day allowance, what every goal gets — and the balance of the
//! everyday accounts day by day to the month's end, with its lowest point. It reads the books, never transacts.

use std::collections::{BTreeMap, HashSet};

use chrono::{Duration, Months, NaiveDate};

use crate::automation_plan::automations;
use crate::automations::automation_draft;
use crate::budget::{amount_of_days, budget_currency};
use crate::daily_budget::{daily_budget_with, month_allowance_with};
use crate::flows::flows_between;
use crate::goals::GoalProgress;
use crate::plan_items::{PlannedItem, PlannedSource, month_plan_items};
use kopek_base::calendar::{self, Calendar, first_of_month};
use kopek_base::time::secs_or_now;
use kopek_base::{Amount, Error, Result};
use kopek_model::{AssetRef, Automation, DailyBudgetMode, Settings, draft_to_transaction};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;

/// What the plan dialog edits; nothing is stored until it is applied.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlanDraft {
    /// Share of the income put aside, 0..1.
    pub savings_rate: Amount,
    pub daily_budget_mode: DailyBudgetMode,
    /// A usual month's income while there is no history; `None` clears it.
    #[serde(default)]
    pub manual_income: Option<Amount>,
    #[serde(default)]
    pub manual_expenses: Option<Amount>,
    /// The month (`YYYY-MM`) the unspent is carried over from; `None` = not carried.
    #[serde(default)]
    pub carry_since: Option<String>,
}

/// The income of the month split three ways, and what one day may spend.
#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlanParts {
    pub income: Amount,
    pub fixed: Amount,
    pub put_aside: Amount,
    /// `income − fixed − put_aside`.
    pub flexible: Amount,
    pub per_day: Amount,
}

/// The balance at the end of one day of the month.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProjectionDay {
    /// `YYYY-MM-DD`.
    pub date: String,
    /// Under the stored plan.
    pub before: Amount,
    /// Under the draft; equal to `before` up to today.
    pub after: Amount,
    /// `false` for today and the days behind (what the accounts really held), `true` for the days ahead.
    pub projected: bool,
}

/// The lowest balance from today to the month's end.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProjectionLow {
    pub date: String,
    pub balance: Amount,
    /// The first scheduled income after that day.
    pub next_income: Option<String>,
    pub next_income_name: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum MarkerKind {
    Income,
    Fixed,
    PutAside,
    /// A move the shown accounts feel that is neither: between own accounts, out of the budget, a flexible payment.
    Other,
}

/// A scheduled income or payment ahead that moves the shown balance.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProjectionMarker {
    pub date: String,
    pub name: String,
    /// Signed: what it adds to the shown accounts.
    pub amount: Amount,
    pub kind: MarkerKind,
}

/// What the month's put-aside gives one goal.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GoalEffect {
    pub goal_id: String,
    pub name: String,
    /// The goal's currency; `adds_*` are in it.
    pub currency: String,
    pub adds_before: Amount,
    pub adds_after: Amount,
    /// The month (`YYYY-MM`) the target is reached when every month adds as much; `None` when nothing is added.
    pub reach_before: Option<String>,
    pub reach_after: Option<String>,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlanPreview {
    /// The budget currency of every sum here.
    pub currency: String,
    /// `YYYY-MM`, the running month.
    pub month: String,
    /// `YYYY-MM-DD`.
    pub today: String,
    /// Whether the draft differs from the stored plan.
    pub changed: bool,
    pub before: PlanParts,
    pub after: PlanParts,
    /// One entry per day of the month.
    pub projection: Vec<ProjectionDay>,
    pub lowest_before: ProjectionLow,
    pub lowest_after: ProjectionLow,
    pub markers: Vec<ProjectionMarker>,
    /// Filled by the caller that has the goals' progress ([`goal_effects`]).
    pub goals: Vec<GoalEffect>,
    /// Planned amounts and balances left out for want of a rate.
    pub skipped_no_rate: u32,
}

/// The stored plan as a draft: the dialog starts from it, and a preview of it changes nothing.
pub fn draft_of(settings: &Settings) -> PlanDraft {
    PlanDraft {
        savings_rate: settings.savings_rate,
        daily_budget_mode: settings.daily_budget_mode,
        manual_income: settings.manual_income,
        manual_expenses: settings.manual_expenses,
        carry_since: settings.carry_since.clone(),
    }
}

/// The rules the settings' own setters hold a value to.
pub fn check_draft(draft: &PlanDraft) -> Result<()> {
    if draft.savings_rate.is_negative() || draft.savings_rate > Amount::from(1u32) {
        return Err(Error::InvalidInput(
            "the savings rate must be between 0 and 100%".into(),
        ));
    }
    if [draft.manual_income, draft.manual_expenses]
        .iter()
        .flatten()
        .any(Amount::is_negative)
    {
        return Err(Error::InvalidInput(
            "the monthly income and spending cannot be negative".into(),
        ));
    }
    Ok(())
}

fn day_key(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

/// What one unit of an asset is worth in `currency` today (5.6: every account at today's rate).
fn unit_value(books: &Books<'_>, asset: &AssetRef, currency: &str, now: i64) -> Option<Amount> {
    if asset.is_fiat() && asset.symbol.eq_ignore_ascii_case(currency) {
        return Some(Amount::from(1u32));
    }
    let book = books.rate_book();
    let usd = book.price_at(&asset.key(), now)?;
    book.convert(usd, "usd", currency, now)
}

/// The accounts a projection sums, and how to value what moves on them.
struct Scope<'books, 'vault> {
    books: &'books Books<'vault>,
    stores: HashSet<String>,
    /// All everyday accounts (D6) rather than picked ones.
    whole: bool,
    currency: String,
    now: i64,
}

impl Scope<'_, '_> {
    fn value(&self, store_id: &str, asset: &AssetRef, quantity: Amount) -> Option<Amount> {
        if !self.stores.contains(store_id) || asset.is_derivative() {
            return Some(Amount::ZERO);
        }
        unit_value(self.books, asset, &self.currency, self.now).map(|unit| quantity * unit)
    }

    /// What the accounts hold now; the second number counts holdings without a rate.
    fn balance(&self) -> (Amount, u32) {
        let mut total = Amount::ZERO;
        let mut skipped = 0;
        for holding in &self.books.doc().holdings {
            match self.value(&holding.store_id, &holding.asset, holding.quantity) {
                Some(value) => total += value,
                None => skipped += 1,
            }
        }
        (total, skipped)
    }

    /// What the booked operations of `[from, now]` moved on the accounts, by day.
    fn booked_moves(&self, cal: &Calendar, from: i64) -> BTreeMap<NaiveDate, Amount> {
        let mut days: BTreeMap<NaiveDate, Amount> = BTreeMap::new();
        for tx in &self.books.doc().transactions {
            let tx_secs = secs_or_now(&tx.meta().timestamp);
            for leg in tx.legs() {
                let secs = leg.secs(tx_secs);
                if secs < from || secs > self.now {
                    continue;
                }
                if let Some(value) = self.value(&leg.store_id, &leg.asset, leg.amount)
                    && !value.is_zero()
                {
                    *days.entry(cal.date_of(secs)).or_default() += value;
                }
            }
        }
        days
    }

    /// What one occurrence of a planned item adds to the accounts: the legs of what an automation books; a rent or
    /// a loan payment without an automation names no account, so it counts only for all accounts together.
    fn planned_move(&self, item: &PlannedItem, automations: &[Automation]) -> Amount {
        if item.source != PlannedSource::Automation {
            return if self.whole {
                Amount::ZERO - item.value
            } else {
                Amount::ZERO
            };
        }
        let Some(automation) = automations.iter().find(|one| one.id == item.id) else {
            return Amount::ZERO;
        };
        draft_to_transaction(&automation_draft(automation), "", "", "")
            .legs()
            .iter()
            .filter_map(|leg| self.value(&leg.store_id, &leg.asset, leg.amount))
            .fold(Amount::ZERO, |sum, value| sum + value)
    }
}

/// A scheduled move ahead, on the shown accounts.
struct Step {
    date: NaiveDate,
    name: String,
    class: FlowClass,
    amount: Amount,
}

fn marker_kind(class: FlowClass) -> MarkerKind {
    match class {
        FlowClass::Income => MarkerKind::Income,
        FlowClass::Fixed => MarkerKind::Fixed,
        FlowClass::Savings => MarkerKind::PutAside,
        _ => MarkerKind::Other,
    }
}

/// The balance at the end of every day after `today` to `last`: scheduled moves on their days, the part of every
/// income the plan puts aside that no scheduled transfer already moves, and the flexible allowance spent every day.
fn project(
    start: Amount,
    (today, last): (NaiveDate, NaiveDate),
    steps: &[Step],
    savings_rate: Amount,
    per_day: Amount,
) -> Vec<Amount> {
    let sum_of = |class: FlowClass| {
        steps
            .iter()
            .filter(|step| step.class == class)
            .fold(Amount::ZERO, |sum, step| sum + step.amount)
    };
    let aside = sum_of(FlowClass::Income).max(Amount::ZERO) * savings_rate;
    let scheduled = sum_of(FlowClass::Savings).abs();
    // The share of every income's put-aside that still has to leave by hand.
    let by_hand = (aside - scheduled)
        .max(Amount::ZERO)
        .checked_div(aside)
        .unwrap_or(Amount::ZERO);
    let mut balance = start;
    let mut out = Vec::new();
    let mut day = today + Duration::days(1);
    while day <= last {
        for step in steps.iter().filter(|step| step.date == day) {
            balance += step.amount;
            if step.class == FlowClass::Income && step.amount.is_positive() {
                balance -= step.amount * savings_rate * by_hand;
            }
        }
        balance -= per_day;
        out.push(balance);
        day += Duration::days(1);
    }
    out
}

fn lowest(today: (NaiveDate, Amount), ahead: &[Amount], steps: &[Step]) -> ProjectionLow {
    let (mut date, mut balance) = today;
    for (offset, value) in ahead.iter().enumerate() {
        if *value < balance {
            balance = *value;
            date = today.0 + Duration::days(offset as i64 + 1);
        }
    }
    let income = steps
        .iter()
        .filter(|step| step.class == FlowClass::Income && step.date > date)
        .min_by_key(|step| step.date);
    ProjectionLow {
        date: day_key(date),
        balance,
        next_income: income.map(|step| day_key(step.date)),
        next_income_name: income.map(|step| step.name.clone()),
    }
}

/// The part of the flexible allowance the picked accounts pay: their share of this month's flexible spending;
/// everything for all everyday accounts, and for picked ones that have not spent yet when one of them is everyday.
fn flexible_share(scope: &Scope<'_, '_>, cal: &Calendar, today: NaiveDate) -> Amount {
    if scope.whole {
        return Amount::from(1u32);
    }
    let (from, to) = cal.month_bounds(today);
    let mut total = Amount::ZERO;
    let mut picked = Amount::ZERO;
    for flow in flows_between(scope.books, cal, &scope.currency, from, to) {
        if flow.class != FlowClass::Daily {
            continue;
        }
        total += flow.value;
        if flow.stores.iter().any(|id| scope.stores.contains(id)) {
            picked += flow.value;
        }
    }
    picked.checked_div(total).unwrap_or_else(|| {
        let everyday = scope
            .books
            .doc()
            .stores
            .iter()
            .any(|store| store.in_budget() && scope.stores.contains(&store.id));
        Amount::from(u32::from(everyday))
    })
}

fn parts_of(
    books: &Books<'_>,
    (now, zone): (i64, &str),
    automations: &[Automation],
    draft: &PlanDraft,
) -> (PlanParts, u32) {
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    let currency = budget_currency(books);
    let (from, to) = cal.month_bounds(today);
    let flows = flows_between(books, &cal, &currency, from, to);
    let allowance = month_allowance_with(
        books,
        automations,
        &cal,
        today,
        &currency,
        &flows,
        draft.savings_rate,
    );
    let budget = daily_budget_with(
        books,
        now,
        zone,
        draft.daily_budget_mode,
        draft.savings_rate,
    );
    let parts = PlanParts {
        income: allowance.income,
        fixed: allowance.fixed,
        put_aside: allowance.savings_plan,
        flexible: allowance.income - allowance.fixed - allowance.savings_plan,
        per_day: budget.per_day,
    };
    (parts, allowance.skipped_no_rate)
}

/// What the stored plan gives and what `draft` would, for the running month. `store_ids` narrows the projection to
/// picked accounts; empty = all everyday accounts summed, where a move between own accounts is no dip (D6).
pub fn plan_preview(
    books: &Books<'_>,
    now: i64,
    zone: &str,
    draft: &PlanDraft,
    store_ids: &[String],
) -> PlanPreview {
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    let first = first_of_month(today);
    let last = calendar::next_month(first) - Duration::days(1);
    let currency = budget_currency(books);
    let automations = automations(books);
    let stored = draft_of(&books.doc().settings);
    let (before, skipped_plan) = parts_of(books, (now, zone), &automations, &stored);
    let (after, _) = parts_of(books, (now, zone), &automations, draft);

    let whole = store_ids.is_empty();
    let stores: HashSet<String> = if whole {
        books
            .doc()
            .stores
            .iter()
            .filter(|store| store.in_budget() && !store.archived)
            .map(|store| store.id.clone())
            .collect()
    } else {
        store_ids.iter().cloned().collect()
    };
    let scope = Scope {
        books,
        stores,
        whole,
        currency: currency.clone(),
        now,
    };
    let (balance, skipped_balance) = scope.balance();
    let mut steps: Vec<Step> = month_plan_items(books, &automations, &cal, today, &currency)
        .iter()
        .filter_map(|item| {
            let date = item.date.unwrap_or(last);
            let amount = scope.planned_move(item, &automations);
            (date > today && !amount.is_zero()).then(|| Step {
                date,
                name: item.name.clone(),
                class: item.class,
                amount,
            })
        })
        .collect();
    steps.sort_by_key(|step| step.date);

    // Behind today: what the accounts held, walked back from the balance of now.
    let moves = scope.booked_moves(&cal, cal.start_of(first));
    let mut projection = Vec::new();
    let mut held = balance;
    let mut day = today;
    loop {
        projection.push(ProjectionDay {
            date: day_key(day),
            before: held,
            after: held,
            projected: false,
        });
        if day == first {
            break;
        }
        held -= moves.get(&day).copied().unwrap_or(Amount::ZERO);
        day -= Duration::days(1);
    }
    projection.reverse();

    let share = flexible_share(&scope, &cal, today);
    let ahead = |parts: &PlanParts, plan: &PlanDraft| {
        project(
            balance,
            (today, last),
            &steps,
            plan.savings_rate,
            parts.per_day.max(Amount::ZERO) * share,
        )
    };
    let ahead_before = ahead(&before, &stored);
    let ahead_after = ahead(&after, draft);
    for (offset, (was, will)) in ahead_before.iter().zip(&ahead_after).enumerate() {
        projection.push(ProjectionDay {
            date: day_key(today + Duration::days(offset as i64 + 1)),
            before: *was,
            after: *will,
            projected: true,
        });
    }
    PlanPreview {
        currency,
        month: calendar::month_key(first),
        today: day_key(today),
        changed: *draft != stored,
        before,
        after,
        projection,
        lowest_before: lowest((today, balance), &ahead_before, &steps),
        lowest_after: lowest((today, balance), &ahead_after, &steps),
        markers: steps
            .iter()
            .map(|step| ProjectionMarker {
                date: day_key(step.date),
                name: step.name.clone(),
                amount: step.amount,
                kind: marker_kind(step.class),
            })
            .collect(),
        goals: Vec::new(),
        skipped_no_rate: skipped_plan + skipped_balance,
    }
}

/// The month a goal reaches its target when every month adds `adds`, this month the first.
fn reach_month(left: Amount, adds: Amount, today: NaiveDate) -> Option<String> {
    if !adds.is_positive() {
        return None;
    }
    let months = (left.to_f64() / adds.to_f64()).ceil().clamp(1.0, 1200.0) as u32;
    first_of_month(today)
        .checked_add_months(Months::new(months - 1))
        .map(calendar::month_key)
}

/// What the month's put-aside (in `currency`, under the stored plan and under the draft) gives every goal that is
/// not reached yet. No stored rule splits it, so it goes in proportion to what each goal asks a month: its
/// commitment, else what its deadline needs, else a twelfth of what is left.
pub fn goal_effects(
    books: &Books<'_>,
    progress: &[GoalProgress],
    (before, after): (Amount, Amount),
    currency: &str,
    now: i64,
    today: NaiveDate,
) -> Vec<GoalEffect> {
    let book = books.rate_book();
    let open: Vec<(&GoalProgress, Amount, Amount)> = progress
        .iter()
        .filter_map(|item| {
            let left = item.goal.target_amount - item.saved;
            let asks = item
                .goal
                .monthly_commitment
                .or(item.need_per_month)
                .filter(Amount::is_positive)
                .unwrap_or(left / amount_of_days(12));
            // Weighed in one currency, or a goal in baht would outweigh one in dollars.
            let weight = book.convert(asks, &item.goal.currency, currency, now)?;
            (left.is_positive() && weight.is_positive()).then_some((item, left, weight))
        })
        .collect();
    let total = open
        .iter()
        .fold(Amount::ZERO, |sum, (_, _, weight)| sum + *weight);
    open.iter()
        .filter_map(|(item, left, weight)| {
            let adds = |pool: Amount| {
                let part = pool.max(Amount::ZERO) * *weight / total;
                book.convert(part, currency, &item.goal.currency, now)
                    .map(|value| value.min(*left))
            };
            let adds_before = adds(before)?;
            let adds_after = adds(after)?;
            Some(GoalEffect {
                goal_id: item.goal.id.clone(),
                name: item.goal.name.clone(),
                currency: item.goal.currency.clone(),
                adds_before,
                adds_after,
                reach_before: reach_month(*left, adds_before, today),
                reach_after: reach_month(*left, adds_after, today),
            })
        })
        .collect()
}

#[cfg(test)]
#[path = "plan_preview_tests.rs"]
mod tests;
