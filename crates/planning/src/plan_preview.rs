//! The month plan as a draft (budget rework W4, decisions D5 and D6): what the plan's settings give before and
//! after a change — the split of the income, the day allowance, what every goal gets — and the balance of the
//! everyday accounts day by day to the month's end, with its lowest point. It reads the books, never transacts.

use std::collections::{BTreeMap, HashSet};

use chrono::{Duration, Months, NaiveDate};

use crate::automation_plan::automations;
use crate::automations::automation_draft;
use crate::budget::{amount_of_days, budget_currency};
use crate::daily_budget::{daily_budget_with, month_allowance_with};
use crate::emergency::EmergencyStatus;
use crate::flows::flows_between;
use crate::goals::GoalProgress;
use crate::plan_items::{PlannedItem, PlannedSource, month_plan_items};
use crate::savings::{FUND_KEY, check_rule, goal_key, goal_target_total, split_put_aside};
use kopek_base::calendar::{self, Calendar, first_of_month};
use kopek_base::time::secs_or_now;
use kopek_base::{Amount, Error, Result};
use kopek_model::{
    AssetRef, Automation, DailyBudgetMode, PutAsideRule, Settings, draft_to_transaction,
};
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
    /// How the put-aside is split between the pots; `None` keeps the stored rule.
    #[serde(default)]
    pub put_aside: Option<PutAsideRule>,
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
    /// The pot's key: `fund`, `goal:<id>` or `envelope:<id>`.
    #[serde(default)]
    pub pot: String,
    /// The goal's or the envelope's id; `fund` for the emergency fund — or the id of the goal that is the fund,
    /// whose line of the rule and target this row then carries.
    pub goal_id: String,
    /// Empty for the fund: the interface words it.
    pub name: String,
    /// The pot's currency; `adds_*` are in it.
    pub currency: String,
    pub adds_before: Amount,
    pub adds_after: Amount,
    /// The month (`YYYY-MM`) the target is reached when every month adds as much; `None` when nothing is added.
    pub reach_before: Option<String>,
    pub reach_after: Option<String>,
    /// The fund: months of mandatory spending covered once the draft's month is added.
    #[serde(default)]
    pub months_covered: Option<Amount>,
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
    /// Filled by the caller that has the goals' progress ([`pot_effects`]).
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
        put_aside: Some(settings.put_aside.clone()),
    }
}

/// The rule a draft means: its own, else the stored one.
pub fn rule_of<'rule>(draft: &'rule PlanDraft, settings: &'rule Settings) -> &'rule PutAsideRule {
    draft.put_aside.as_ref().unwrap_or(&settings.put_aside)
}

/// The rules the settings' own setters hold a value to.
pub fn check_draft(draft: &PlanDraft) -> Result<()> {
    if let Some(rule) = &draft.put_aside {
        check_rule(rule)?;
    }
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

/// The running month's split under the stored plan: what «Копилки» reads its put-aside from.
pub fn stored_parts(books: &Books<'_>, now: i64, zone: &str) -> PlanParts {
    let automations = automations(books);
    let stored = draft_of(&books.doc().settings);
    parts_of(books, (now, zone), &automations, &stored).0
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
        changed: PlanDraft {
            put_aside: Some(rule_of(draft, &books.doc().settings).clone()),
            ..draft.clone()
        } != stored,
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

/// How a month's put-aside of `pool` goes to the pots, in the budget currency. With a rule it is the rule's
/// split; without one the goals not reached yet share it in proportion to what each asks a month (its
/// commitment, else what its deadline needs, else a twelfth of what is left).
fn allocation(
    books: &Books<'_>,
    progress: &[GoalProgress],
    rule: &PutAsideRule,
    pool: Amount,
    currency: &str,
    now: i64,
) -> Vec<(String, Amount)> {
    if !rule.is_empty() {
        return split_put_aside(rule, pool);
    }
    let book = books.rate_book();
    let open: Vec<(String, Amount)> = progress
        .iter()
        .filter_map(|item| {
            let left = goal_target_total(books, &item.goal, now) - item.saved;
            let asks = item
                .goal
                .monthly_commitment
                .or(item.need_per_month)
                .filter(Amount::is_positive)
                .unwrap_or(left / amount_of_days(12));
            // Weighed in one currency, or a goal in baht would outweigh one in dollars.
            let weight = book.convert(asks, &item.goal.currency, currency, now)?;
            (left.is_positive() && weight.is_positive()).then(|| (goal_key(&item.goal.id), weight))
        })
        .collect();
    let total = open
        .iter()
        .fold(Amount::ZERO, |sum, (_, weight)| sum + *weight);
    open.into_iter()
        .map(|(key, weight)| (key, pool.max(Amount::ZERO) * weight / total))
        .collect()
}

/// What a pot is to the preview: its name, the currency it saves in and what it still lacks (`None` = no cap).
struct PotTarget {
    id: String,
    name: String,
    currency: String,
    left: Option<Amount>,
}

fn pot_target(
    books: &Books<'_>,
    progress: &[GoalProgress],
    key: &str,
    budget: &str,
    now: i64,
) -> Option<PotTarget> {
    if key == FUND_KEY {
        return Some(PotTarget {
            id: FUND_KEY.into(),
            name: String::new(),
            currency: budget.to_string(),
            left: None,
        });
    }
    if let Some(id) = key.strip_prefix("goal:") {
        let item = progress.iter().find(|item| item.goal.id == id)?;
        let left = goal_target_total(books, &item.goal, now) - item.saved;
        return Some(PotTarget {
            id: id.to_string(),
            name: item.goal.name.clone(),
            currency: item.goal.currency.clone(),
            left: Some(left.max(Amount::ZERO)),
        });
    }
    let id = key.strip_prefix("envelope:")?;
    let envelope = books
        .doc()
        .envelopes
        .iter()
        .find(|envelope| envelope.id == id)?;
    Some(PotTarget {
        id: id.to_string(),
        name: envelope.name.clone(),
        currency: envelope.asset.symbol.to_lowercase(),
        left: envelope
            .target
            .map(|target| (target - envelope.allocated).max(Amount::ZERO)),
    })
}

/// The stored plan's and the draft's put-aside: the sum in the budget currency and the rule that splits it.
pub struct PutAside<'rule> {
    pub pool: Amount,
    pub rule: &'rule PutAsideRule,
}

/// What the month's put-aside gives every pot, under the stored plan and under the draft: the pots of the rule
/// (the emergency fund among them), or — while no rule is stored — the goals not reached yet.
pub fn pot_effects(
    books: &Books<'_>,
    progress: &[GoalProgress],
    fund: Option<&EmergencyStatus>,
    (before, after): (PutAside<'_>, PutAside<'_>),
    currency: &str,
    now: i64,
    today: NaiveDate,
) -> Vec<GoalEffect> {
    let book = books.rate_book();
    // The goal that is the fund (W5c) is the fund's row: its line of the rule joins the fund's.
    let fund_goal = fund
        .and_then(|status| status.fund.goal_id.as_deref())
        .map(goal_key)
        .filter(|key| pot_target(books, progress, key, currency, now).is_some());
    let folded = |side: Vec<(String, Amount)>| fold_fund_line(side, fund_goal.as_deref());
    let was = folded(allocation(
        books,
        progress,
        before.rule,
        before.pool,
        currency,
        now,
    ));
    let will = folded(allocation(
        books, progress, after.rule, after.pool, currency, now,
    ));
    let mut keys: Vec<&String> = will.iter().map(|(key, _)| key).collect();
    for (key, _) in &was {
        if !keys.contains(&key) {
            keys.push(key);
        }
    }
    let of = |side: &[(String, Amount)], key: &str| {
        side.iter()
            .find(|(pot, _)| pot == key)
            .map_or(Amount::ZERO, |(_, amount)| *amount)
    };
    keys.into_iter()
        .filter_map(|key| {
            let is_fund = key == FUND_KEY;
            // The fund saves towards its goal's target while that is not reached; then it is a pot without one.
            let linked = fund_goal
                .as_deref()
                .filter(|_| is_fund)
                .and_then(|goal| pot_target(books, progress, goal, currency, now))
                .filter(|goal| goal.left.is_some_and(|left| left.is_positive()));
            let pot = match linked {
                Some(goal) => PotTarget {
                    name: String::new(),
                    ..goal
                },
                None => pot_target(books, progress, key, currency, now)?,
            };
            if pot.left.is_some_and(|left| !left.is_positive()) {
                return None;
            }
            let adds = |amount: Amount| {
                book.convert(amount, currency, &pot.currency, now)
                    .map(|value| pot.left.map_or(value, |left| value.min(left)))
            };
            let adds_before = adds(of(&was, key))?;
            let adds_after = adds(of(&will, key))?;
            let reach = |adds: Amount| pot.left.and_then(|left| reach_month(left, adds, today));
            let months_covered = fund.filter(|_| is_fund).and_then(|status| {
                let month = status.e_mand.filter(|value| value.is_positive())?;
                let added = book.convert(adds_after, &pot.currency, currency, now)?;
                Some(((status.total + added) / month).round(1))
            });
            Some(GoalEffect {
                pot: key.clone(),
                goal_id: pot.id,
                name: pot.name,
                currency: pot.currency,
                adds_before,
                adds_after,
                reach_before: reach(adds_before),
                reach_after: reach(adds_after),
                months_covered,
            })
        })
        .collect()
}

/// One side's split with the line of the goal that is the fund added to the fund's line, in the place of
/// whichever of the two comes first.
fn fold_fund_line(side: Vec<(String, Amount)>, fund_goal: Option<&str>) -> Vec<(String, Amount)> {
    let Some(goal) = fund_goal else { return side };
    let mut out: Vec<(String, Amount)> = Vec::with_capacity(side.len());
    for (key, amount) in side {
        let key = if key == goal {
            FUND_KEY.to_string()
        } else {
            key
        };
        match out.iter_mut().find(|(pot, _)| *pot == key) {
            Some(line) => line.1 += amount,
            None => out.push((key, amount)),
        }
    }
    out
}

#[cfg(test)]
#[path = "plan_preview_tests.rs"]
mod tests;
