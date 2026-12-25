//! The month as one flow (budget rework W3a): income → mandatory → put aside → flexible → other, every part "actual
//! of planned" in the budget currency, from one set of flows and one plan. The plan is the daily budget's own
//! (`month_plan_items`, `month_allowance`), so the pool here is the pool the day allowance stands on. The "usual"
//! level is the median of the last six full months that have data (decision D11).

use std::collections::{BTreeMap, HashMap};

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_base::time::secs_or_now;
use kopek_household::utilities::payment_month;
use kopek_model::{BudgetPeriod, BudgetTarget, CategoryTree, Transaction};
use kopek_money::books::Books;
use kopek_money::worth::{FlowClass, goal_store_ids};
use kopek_planning::automation_plan::automations;
use kopek_planning::budget::budget_currency;
use kopek_planning::daily_budget::{month_allowance, scheduled_daily_by_category};
use kopek_planning::flows::{Basis, Flow, flows_for_basis, native_amount, period_months};
use kopek_planning::period::months_back;
use kopek_planning::plan_items::{PlannedItem, PlannedSource, automation_id_of, month_plan_items};
use kopek_planning::savings::{FUND_KEY, live_rule, split_put_aside};

use crate::budget_overview::{Timeline, category_name, month_limit};
use crate::overview::{ReportFilter, report_ctx};
use crate::where_went::{WhereKind, where_report};

/// Full months the "usual" level looks back over.
pub const USUAL_MONTHS: usize = 6;
/// Fewer months than this give no baseline: «мало истории».
pub const MIN_USUAL_MONTHS: usize = 2;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct MonthFlow {
    pub currency: String,
    /// `YYYY-MM`.
    pub month: String,
    /// The month is the running one: its figures are partial, `days_elapsed` of `days_total`.
    pub running: bool,
    /// Days lived, today included; 0 for a month ahead, `days_total` for a closed one.
    pub days_elapsed: u32,
    pub days_total: u32,
    /// `YYYY-MM` of the first operation in the vault; months before it have no data and are not drawn.
    pub first_data_month: Option<String>,
    /// How many months the "usual" figures are the median of; 0 — too little history, no baseline.
    pub usual_months: u32,
    pub free: FlowFree,
    /// Always five, in the order income, fixed, put aside, flexible, other.
    pub groups: Vec<FlowGroup>,
    /// Flexible spending day by day, growing, next to the usual month's.
    pub cumulative: Vec<CumDay>,
    /// Mandatory and flexible spending per currency it was paid in, as booked (not converted), by code.
    pub spent_native: Vec<NativeAmount>,
    /// Amounts left out for want of a rate: planned payments and booked operations.
    pub skipped_no_rate: u32,
    /// The operations the two readings count differently in this month, by money date then id: counted in it by
    /// one reading only, or spread over several months (in it by both, with another sum).
    pub moved: Vec<MovedOperation>,
}

/// An operation «По периоду» and «По дате денег» count differently in the shown month.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct MovedOperation {
    pub tx_id: String,
    /// `YYYY-MM` the money moved in.
    pub money_month: String,
    /// The months (`YYYY-MM`, oldest first) the operation counts in by its period: one, or the months of a spread.
    pub months: Vec<String>,
    /// What it adds to the shown month under the reading the flow was read by; zero when it counts elsewhere.
    pub here: Amount,
    /// The same under the other reading.
    pub other: Amount,
}

/// The headline: what is free for flexible spending.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FlowFree {
    /// Income − mandatory − put aside, planned; `None` without income to plan from.
    pub pool: Option<Amount>,
    pub spent: Amount,
    pub left: Option<Amount>,
    /// `left` over the days after today; the running month only.
    pub per_day: Option<Amount>,
    /// What an even pace would have spent by today less what is spent: positive — under the pace.
    pub pace_delta: Option<Amount>,
    /// Flexible spending at the month's end (the sum of the rows' forecasts); the running month only.
    pub forecast: Option<Amount>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum FlowGroupKind {
    Income,
    Fixed,
    PutAside,
    Flexible,
    Other,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FlowGroup {
    pub kind: FlowGroupKind,
    /// Income and mandatory: the larger of plan and fact; put aside: the savings plan; flexible: what is left of
    /// the income, so `income = fixed + put_aside + flexible`; other: its actual (it is outside the split).
    pub planned: Amount,
    /// The sum of the group's booked operations.
    pub actual: Amount,
    /// The usual whole month; `None` without a baseline.
    pub usual: Option<Amount>,
    /// The usual month by this day of it.
    pub usual_to_date: Option<Amount>,
    pub rows: Vec<FlowRow>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum FlowSource {
    /// One occurrence of a scheduled payment or income.
    Automation,
    /// A rent no automation pays.
    Utility,
    /// A loan's monthly payment no automation pays.
    Loan,
    Category,
    /// A savings store of a goal.
    Goal,
    /// A pot of «Копилки» the put-aside rule gives a part of this month's put-aside.
    Pot,
    /// One income operation nobody planned.
    Operation,
    /// Own transfers out of the budget.
    Transfer,
    Lent,
    ExchangeLoss,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum FlowStatus {
    /// Planned and booked.
    Done,
    /// Planned for today or later.
    Ahead,
    /// Planned for a day that has passed, not booked.
    Overdue,
    /// Booked without a plan.
    Unplanned,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FlowOccurrence {
    /// The day the money moves, `YYYY-MM-DD`.
    pub date: String,
    /// The schedule's own date when a day off moved it: a payday of 5 January paid on 31 December counts in
    /// December (decision D9) and says so here.
    pub planned_date: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NativeAmount {
    /// Upper case.
    pub currency: String,
    pub amount: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FlowRow {
    /// `automation:<id>:<date>`, `utility:<id>`, `loan:<store>`, `category:<key>`, `goal:<store>`, `pot:<pot key>`,
    /// `operation:<tx>`, `transfer`, `lent`, `exchange_loss`.
    pub key: String,
    /// The record's own name; a built-in category gives its key.
    pub name: String,
    pub source: FlowSource,
    pub planned: Option<Amount>,
    pub actual: Amount,
    /// The amount in its own currency when that is not the budget currency (and one for the whole row).
    pub native: Option<NativeAmount>,
    /// Day of the month the money moved or is planned to.
    pub day: Option<u32>,
    pub status: FlowStatus,
    /// An automation row: which run of the schedule it is.
    pub occurrence: Option<FlowOccurrence>,
    /// A flexible category's month limit.
    pub limit: Option<Amount>,
    /// A category row: the full months before this one that have data, oldest first, six at most.
    pub months: Vec<Amount>,
    /// A category row: the median of `months`; `None` with fewer than two.
    pub usual: Option<Amount>,
    /// A category row: the median of what those months had spent by this day of the month.
    pub usual_to_date: Option<Amount>,
    /// A flexible category in the running month: its spending at the month's end.
    pub forecast: Option<Amount>,
    /// The operations `actual` is the sum of.
    pub tx_ids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CumDay {
    /// Day of the month, from 1.
    pub day: u32,
    /// Spent from the 1st through this day; `None` for the days ahead.
    pub spent: Option<Amount>,
    /// The usual month through this day; `None` without a baseline.
    pub usual: Option<Amount>,
    /// The lowest of the usual months through this day; `None` without a baseline.
    pub usual_low: Option<Amount>,
    /// The highest of the usual months through this day; `None` without a baseline.
    pub usual_high: Option<Amount>,
}

/// The median; the mean of the two middle values for an even count.
pub fn median(values: &[Amount]) -> Option<Amount> {
    let mut sorted = values.to_vec();
    sorted.sort();
    let middle = sorted.len() / 2;
    match sorted.len() {
        0 => None,
        count if count % 2 == 1 => Some(sorted[middle]),
        _ => Some(((sorted[middle - 1] + sorted[middle]) / Amount::from(2u32)).round(2)),
    }
}

/// `YYYY-MM` of the first operation in the vault.
pub fn first_data_month(books: &Books<'_>, cal: &Calendar) -> Option<String> {
    books
        .spending_transactions()
        .map(|tx| secs_or_now(&tx.meta().timestamp))
        .min()
        .map(|secs| calendar::month_key(cal.date_of(secs)))
}

/// The full months before the month of `first` that have data, oldest first, [`USUAL_MONTHS`] at most: the one
/// baseline every "usual" figure reads (D11). A month without operations after the first one is a real zero.
pub fn usual_months(first: NaiveDate, today: NaiveDate, first_data: Option<&str>) -> Vec<String> {
    let Some(first_data) = first_data else {
        return Vec::new();
    };
    let current = calendar::month_key(today);
    (1..=USUAL_MONTHS as u32)
        .rev()
        .map(|back| calendar::month_key(months_back(first, back)))
        .filter(|key| key.as_str() >= first_data && *key < current)
        .collect()
}

/// The day of its month a flow counts on: its money day, or the month's edge when the period basis moved it.
fn day_of(flow: &Flow) -> u32 {
    let own = calendar::month_key(flow.date);
    match own.as_str().cmp(flow.month.as_str()) {
        std::cmp::Ordering::Equal => flow.date.day(),
        std::cmp::Ordering::Less => 1,
        std::cmp::Ordering::Greater => 31,
    }
}

fn sum<'flow>(flows: impl IntoIterator<Item = &'flow Flow>) -> Amount {
    flows
        .into_iter()
        .fold(Amount::ZERO, |total, flow| total + flow.value)
}

/// Everything one read of a month shares.
struct Scope<'books, 'doc> {
    books: &'books Books<'doc>,
    cal: Calendar,
    zone: String,
    first: NaiveDate,
    today: NaiveDate,
    now: i64,
    currency: String,
    month: String,
    timeline: Timeline,
    running: bool,
    first_data_month: Option<String>,
    /// The months before the shown one that have data.
    history: Vec<String>,
    /// The history months and the shown one, read by the basis.
    flows: Vec<Flow>,
}

impl<'books, 'doc> Scope<'books, 'doc> {
    fn new(
        books: &'books Books<'doc>,
        month: &str,
        basis: Basis,
        now: i64,
        zone: &str,
    ) -> Result<Self> {
        let first = calendar::parse_month(month)
            .ok_or_else(|| Error::InvalidInput(format!("month {month}: expected YYYY-MM")))?;
        let cal = Calendar::new(zone);
        let today = cal.date_of(now);
        let currency = budget_currency(books);
        let first_data_month = first_data_month(books, &cal);
        let history = usual_months(first, today, first_data_month.as_deref());
        let (from, _) = cal.month_bounds(months_back(first, USUAL_MONTHS as u32));
        let (_, to) = cal.month_bounds(first);
        let flows = flows_for_basis(books, &cal, &currency, from, to, basis);
        Ok(Self {
            books,
            first,
            today,
            now,
            month: calendar::month_key(first),
            timeline: Timeline::of(first, today),
            running: calendar::first_of_month(today) == first,
            first_data_month,
            history,
            flows,
            currency,
            cal,
            zone: zone.to_owned(),
        })
    }

    fn baseline(&self) -> &[String] {
        if self.history.len() < MIN_USUAL_MONTHS {
            &[]
        } else {
            &self.history
        }
    }

    fn shown(&self) -> impl Iterator<Item = &Flow> {
        self.flows.iter().filter(|flow| flow.month == self.month)
    }

    /// What `pick` added up to in each history month, through day `upto` when given.
    fn months_of(&self, upto: Option<u32>, pick: &dyn Fn(&Flow) -> bool) -> Vec<Amount> {
        self.history
            .iter()
            .map(|key| {
                sum(self.flows.iter().filter(|flow| {
                    flow.month == *key && pick(flow) && upto.is_none_or(|day| day_of(flow) <= day)
                }))
            })
            .collect()
    }

    /// The usual whole month and the usual month by this day of it.
    fn usual(&self, pick: &dyn Fn(&Flow) -> bool) -> (Option<Amount>, Option<Amount>) {
        if self.baseline().is_empty() {
            return (None, None);
        }
        let to_date = (self.timeline.elapsed > 0)
            .then(|| median(&self.months_of(Some(self.timeline.elapsed), pick)))
            .flatten();
        (median(&self.months_of(None, pick)), to_date)
    }

    fn native(&self, native: Option<(Amount, String)>) -> Option<NativeAmount> {
        native
            .filter(|(_, code)| !code.eq_ignore_ascii_case(&self.currency))
            .map(|(amount, currency)| NativeAmount { currency, amount })
    }

    fn status_of(&self, date: Option<NaiveDate>) -> FlowStatus {
        let due = date.unwrap_or_else(|| {
            calendar::next_month(self.first)
                .pred_opt()
                .unwrap_or(self.first)
        });
        if due < self.today {
            FlowStatus::Overdue
        } else {
            FlowStatus::Ahead
        }
    }

    /// `pick` summed day by day next to the usual month.
    fn cumulative(&self, pick: &dyn Fn(&Flow) -> bool) -> Vec<CumDay> {
        let total = self.timeline.total;
        let through = |month: &str, day: u32| {
            sum(self
                .flows
                .iter()
                .filter(|flow| flow.month == month && pick(flow) && day_of(flow).min(total) <= day))
        };
        (1..=total)
            .map(|day| {
                let months: Vec<Amount> = self
                    .baseline()
                    .iter()
                    .map(|key| through(key, day))
                    .collect();
                CumDay {
                    day,
                    spent: (day <= self.timeline.elapsed).then(|| through(&self.month, day)),
                    usual: median(&months),
                    usual_low: months.iter().copied().min(),
                    usual_high: months.iter().copied().max(),
                }
            })
            .collect()
    }
}

type Transactions<'doc> = HashMap<&'doc str, &'doc Transaction>;

fn root_category(tree: &CategoryTree<'_>, flow: &Flow) -> String {
    // The most specific category, once, as the Budget page folds it.
    let part = tree
        .fold(&flow.categories)
        .into_iter()
        .next()
        .unwrap_or_default();
    tree.root_of(&part).to_owned()
}

fn blank_row(key: String, name: String, source: FlowSource) -> FlowRow {
    FlowRow {
        key,
        name,
        source,
        planned: None,
        actual: Amount::ZERO,
        native: None,
        day: None,
        status: FlowStatus::Unplanned,
        occurrence: None,
        limit: None,
        months: Vec::new(),
        usual: None,
        usual_to_date: None,
        forecast: None,
        tx_ids: Vec::new(),
    }
}

fn booked_by(
    scope: &Scope<'_, '_>,
    item: &PlannedItem,
    flow: &Flow,
    txs: &Transactions<'_>,
) -> bool {
    match item.source {
        PlannedSource::Automation => txs
            .get(flow.tx_id.as_str())
            .and_then(|tx| automation_id_of(tx))
            .is_some_and(|id| id == item.id),
        PlannedSource::Loan => flow.stores.contains(&item.id),
        // A rent paid by hand names its item and the month it is for.
        PlannedSource::Utility | PlannedSource::UtilityBill => {
            txs.get(flow.tx_id.as_str()).is_some_and(|tx| {
                let meta = tx.meta();
                meta.utility_item_id.as_deref() == Some(item.id.as_str())
                    && payment_month(meta, &scope.cal) == scope.month
            })
        }
    }
}

/// One row per planned item of `class`, each taking the first booked flow that is its own out of `left`.
fn planned_rows(
    scope: &Scope<'_, '_>,
    items: &[PlannedItem],
    class: FlowClass,
    left: &mut Vec<&Flow>,
    txs: &Transactions<'_>,
) -> Vec<FlowRow> {
    let mut planned: Vec<&PlannedItem> = items.iter().filter(|item| item.class == class).collect();
    planned.sort_by_key(|item| item.date);
    planned
        .into_iter()
        .map(|item| {
            let booked = left
                .iter()
                .position(|flow| booked_by(scope, item, flow, txs))
                .map(|index| left.remove(index));
            let (source, key) = match item.source {
                PlannedSource::Automation => (FlowSource::Automation, automation_key(item)),
                PlannedSource::Utility => (FlowSource::Utility, format!("utility:{}", item.id)),
                PlannedSource::Loan => (FlowSource::Loan, format!("loan:{}", item.id)),
                PlannedSource::UtilityBill => (
                    FlowSource::Utility,
                    format!("utility:{}:{}", item.id, calendar::month_key(scope.first)),
                ),
            };
            let own = booked
                .and_then(|flow| txs.get(flow.tx_id.as_str()))
                .and_then(|tx| native_amount(tx, class));
            FlowRow {
                planned: Some(item.value),
                actual: booked.map_or(Amount::ZERO, |flow| flow.value),
                native: scope.native(own.or_else(|| item.native.clone())),
                day: booked
                    .map(|flow| day_of(flow).min(scope.timeline.total))
                    .or(item.date.map(|date| date.day())),
                status: match booked {
                    Some(_) => FlowStatus::Done,
                    None => scope.status_of(item.date),
                },
                occurrence: (item.source == PlannedSource::Automation)
                    .then(|| {
                        item.date.map(|date| FlowOccurrence {
                            date: date.to_string(),
                            planned_date: item.planned_date.map(|own| own.to_string()),
                        })
                    })
                    .flatten(),
                tx_ids: booked.map(|flow| flow.tx_id.clone()).into_iter().collect(),
                ..blank_row(key, item.name.clone(), source)
            }
        })
        .collect()
}

/// What a flow moved in its own currency; a refunded card purchase moved it back, so it is negative (D17).
fn native_of_flow(
    scope: &Scope<'_, '_>,
    flow: &Flow,
    class: FlowClass,
    txs: &Transactions<'_>,
) -> Option<(Amount, String)> {
    let (amount, code) = native_amount(txs.get(flow.tx_id.as_str())?, class)?;
    let refund = scope.books.crypto_purchases().refunds.contains(&flow.tx_id);
    Some((if refund { -amount } else { amount }, code))
}

/// The row's one foreign currency, when every operation behind it was paid in the same one.
fn shared_native(
    scope: &Scope<'_, '_>,
    flows: &[&Flow],
    class: FlowClass,
    txs: &Transactions<'_>,
) -> Option<NativeAmount> {
    let mut total: Option<(Amount, String)> = None;
    for flow in flows {
        let (amount, code) = native_of_flow(scope, flow, class, txs)?;
        total = match total {
            None => Some((amount, code)),
            Some((sum, held)) if held == code => Some((sum + amount, held)),
            Some(_) => return None,
        };
    }
    scope.native(total)
}

/// Booked flows nobody planned, one row per top-level category, biggest first.
fn category_rows(
    scope: &Scope<'_, '_>,
    flows: &[&Flow],
    class: FlowClass,
    txs: &Transactions<'_>,
) -> Vec<FlowRow> {
    let doc = scope.books.doc();
    let tree = CategoryTree::new(&doc.categories);
    let mut by_root: BTreeMap<String, Vec<&Flow>> = BTreeMap::new();
    for flow in flows {
        by_root
            .entry(root_category(&tree, flow))
            .or_default()
            .push(flow);
    }
    if class == FlowClass::Daily {
        // A category with a limit or a history is a row even before its first spending of the month.
        for budget in &doc.budgets {
            if let (true, BudgetPeriod::Month, BudgetTarget::Category(key)) =
                (budget.active, budget.period, &budget.target)
            {
                by_root.entry(key.clone()).or_default();
            }
        }
        for flow in scope.flows.iter().filter(|flow| flow.class == class) {
            if scope.history.contains(&flow.month) {
                by_root.entry(root_category(&tree, flow)).or_default();
            }
        }
    }
    let scheduled = if scope.running && class == FlowClass::Daily {
        scheduled_daily_by_category(scope.books, scope.now, &scope.zone, &scope.currency)
    } else {
        BTreeMap::new()
    };
    let mut rows: Vec<FlowRow> = by_root
        .into_iter()
        .filter_map(|(key, own)| {
            let pick = |flow: &Flow| flow.class == class && root_category(&tree, flow) == key;
            let actual = sum(own.iter().copied());
            let months = scope.months_of(None, &pick);
            let limit = (class == FlowClass::Daily)
                .then(|| month_limit(scope.books, &key, &scope.currency, scope.now))
                .flatten();
            if own.is_empty() && limit.is_none() && months.iter().all(|value| value.is_zero()) {
                return None;
            }
            let (usual, usual_to_date) = scope.usual(&pick);
            let forecast =
                (scope.running && class == FlowClass::Daily).then(|| match scheduled.get(&key) {
                    Some(rest) => actual + *rest,
                    None => scope.timeline.linear(actual),
                });
            Some(FlowRow {
                actual,
                native: shared_native(scope, &own, class, txs),
                limit,
                months,
                usual,
                usual_to_date,
                forecast,
                tx_ids: own.iter().map(|flow| flow.tx_id.clone()).collect(),
                ..blank_row(
                    format!("category:{key}"),
                    category_name(&tree, &key),
                    FlowSource::Category,
                )
            })
        })
        .collect();
    rows.sort_by(|left, right| {
        right
            .actual
            .cmp(&left.actual)
            .then(left.key.cmp(&right.key))
    });
    rows
}

/// Incomes nobody planned, one row per operation, by day.
fn operation_rows(scope: &Scope<'_, '_>, flows: &[&Flow], txs: &Transactions<'_>) -> Vec<FlowRow> {
    let tree = CategoryTree::new(&scope.books.doc().categories);
    let mut rows: Vec<FlowRow> = flows
        .iter()
        .map(|flow| FlowRow {
            actual: flow.value,
            native: shared_native(scope, &[flow], FlowClass::Income, txs),
            day: Some(day_of(flow).min(scope.timeline.total)),
            tx_ids: vec![flow.tx_id.clone()],
            ..blank_row(
                format!("operation:{}", flow.tx_id),
                category_name(&tree, &root_category(&tree, flow)),
                FlowSource::Operation,
            )
        })
        .collect();
    rows.sort_by(|left, right| left.day.cmp(&right.day).then(left.key.cmp(&right.key)));
    rows
}

/// Savings nobody planned: one row per goal store, the rest by category.
fn put_aside_rows(scope: &Scope<'_, '_>, flows: &[&Flow], txs: &Transactions<'_>) -> Vec<FlowRow> {
    let doc = scope.books.doc();
    let goal_stores = goal_store_ids(doc);
    let mut by_store: BTreeMap<String, Vec<&Flow>> = BTreeMap::new();
    let mut rest: Vec<&Flow> = Vec::new();
    for flow in flows {
        match flow.stores.iter().find(|id| goal_stores.contains(*id)) {
            Some(id) => by_store.entry(id.clone()).or_default().push(flow),
            None => rest.push(flow),
        }
    }
    let mut rows: Vec<FlowRow> = by_store
        .into_iter()
        .map(|(id, own)| FlowRow {
            actual: sum(own.iter().copied()),
            native: shared_native(scope, &own, FlowClass::Savings, txs),
            tx_ids: own.iter().map(|flow| flow.tx_id.clone()).collect(),
            ..blank_row(
                format!("goal:{id}"),
                doc.stores
                    .iter()
                    .find(|store| store.id == id)
                    .map(|store| store.name.clone())
                    .unwrap_or_default(),
                FlowSource::Goal,
            )
        })
        .collect();
    rows.extend(category_rows(scope, &rest, FlowClass::Savings, txs));
    rows
}

/// The accounts a pot of the rule keeps its money on.
fn pot_stores(doc: &kopek_model::VaultDoc, key: &str) -> (String, Vec<String>) {
    if key == FUND_KEY {
        return (String::new(), doc.emergency_fund.scope.store_ids.clone());
    }
    if let Some(id) = key.strip_prefix("goal:") {
        let Some(goal) = doc.goals.iter().find(|goal| goal.id == id) else {
            return (String::new(), Vec::new());
        };
        let mut stores = goal.scope.store_ids.clone();
        stores.extend(
            doc.envelopes
                .iter()
                .filter(|envelope| envelope.goal_id.as_deref() == Some(id))
                .map(|envelope| envelope.store_id.clone()),
        );
        return (goal.name.clone(), stores);
    }
    doc.envelopes
        .iter()
        .find(|envelope| key.strip_prefix("envelope:") == Some(envelope.id.as_str()))
        .map(|envelope| (envelope.name.clone(), vec![envelope.store_id.clone()]))
        .unwrap_or_default()
}

/// The scheduled savings transfers of the month: their rows in «Отложить» and the items they were made of.
struct Scheduled<'plan> {
    rows: &'plan [FlowRow],
    items: &'plan [PlannedItem],
}

impl Scheduled<'_> {
    /// What the schedule brings to `stores` this month: the booked transfers as they came and the runs still
    /// ahead (or missed) by their plan.
    fn brought_to(&self, stores: &[String], flows: &[&Flow]) -> Amount {
        let into = |flow: &&Flow| flow.stores.iter().any(|id| stores.contains(id));
        let booked = sum(flows.iter().copied().filter(|flow| {
            into(flow) && self.rows.iter().any(|row| row.tx_ids.contains(&flow.tx_id))
        }));
        let waiting = self
            .items
            .iter()
            .filter(|item| {
                item.class == FlowClass::Savings
                    && item.source == PlannedSource::Automation
                    && item.into.as_ref().is_some_and(|id| stores.contains(id))
                    && self
                        .rows
                        .iter()
                        .any(|row| row.tx_ids.is_empty() && row.key == automation_key(item))
            })
            .fold(Amount::ZERO, |total, item| total + item.value);
        booked + waiting
    }
}

/// The key of an automation occurrence's row.
fn automation_key(item: &PlannedItem) -> String {
    format!(
        "automation:{}:{}",
        item.id,
        item.date.map(|date| date.to_string()).unwrap_or_default()
    )
}

/// The put-aside by the stored rule (budget rework W5c): a row per pot the rule gives a part of `pool`, with what
/// went to the pot's accounts outside a schedule. What a scheduled transfer brings to those accounts — booked
/// already or still to run — is taken off the pot's plan, so a pot filled by its auto-transfer adds no second
/// row. The rule is today's: a finished month keeps its rows as they were. Takes its flows out of `left`.
fn pot_rows<'flow>(
    scope: &Scope<'_, '_>,
    pool: Amount,
    planned: &Scheduled<'_>,
    left: &mut Vec<&'flow Flow>,
    flows: &[&'flow Flow],
    txs: &Transactions<'_>,
) -> Vec<FlowRow> {
    if scope.first < calendar::first_of_month(scope.today) {
        return Vec::new();
    }
    let doc = scope.books.doc();
    let rule = live_rule(doc, &doc.settings.put_aside);
    let mut rows = Vec::new();
    for (key, share) in split_put_aside(&rule, pool) {
        let (name, stores) = pot_stores(doc, &key);
        let into = |flow: &&Flow| flow.stores.iter().any(|id| stores.contains(id));
        let scheduled = planned.brought_to(&stores, flows);
        let own: Vec<&Flow> = left.iter().copied().filter(|flow| into(flow)).collect();
        left.retain(|flow| !into(flow));
        let plan = (share - scheduled).max(Amount::ZERO);
        let actual = sum(own.iter().copied());
        if !plan.is_positive() && !actual.is_positive() {
            continue;
        }
        rows.push(FlowRow {
            planned: Some(plan),
            actual,
            native: shared_native(scope, &own, FlowClass::Savings, txs),
            status: if actual.is_positive() && actual >= plan {
                FlowStatus::Done
            } else {
                FlowStatus::Ahead
            },
            tx_ids: own.iter().map(|flow| flow.tx_id.clone()).collect(),
            ..blank_row(format!("pot:{key}"), name, FlowSource::Pot)
        });
    }
    rows
}

/// Money that left without being spent: own transfers out of the budget, lent, exchange losses.
fn other_rows(scope: &Scope<'_, '_>, basis: Basis) -> Result<Vec<FlowRow>> {
    let purchases = &scope.books.crypto_purchases().outside_budget;
    let moved: Vec<&Flow> = scope
        .shown()
        .filter(|flow| match flow.class {
            FlowClass::BudgetOut => true,
            // Only a card purchase takes back what the top-up of its wallet set aside (D19); a move
            // from savings made by hand stays out of this row.
            FlowClass::BudgetIn => purchases.contains(&flow.tx_id),
            _ => false,
        })
        .collect();
    let net_moved = moved.iter().fold(Amount::ZERO, |total, flow| {
        if flow.class == FlowClass::BudgetIn {
            total - flow.value
        } else {
            total + flow.value
        }
    });
    let mut moved_ids: Vec<String> = moved.iter().map(|flow| flow.tx_id.clone()).collect();
    moved_ids.dedup();
    let filter = ReportFilter {
        from: Some(scope.month.clone()),
        to: Some(scope.month.clone()),
        currency: Some(scope.currency.clone()),
        basis: Some(basis),
        ..ReportFilter::default()
    };
    let report = where_report(
        scope.books,
        &report_ctx(scope.books, &filter, scope.now, &scope.zone)?,
    );
    let of = |kind: WhereKind| {
        report
            .rows
            .iter()
            .find(|row| row.kind == kind)
            .map_or(Amount::ZERO, |row| row.value)
    };
    let rows = [
        FlowRow {
            actual: net_moved,
            tx_ids: moved_ids,
            ..blank_row("transfer".into(), String::new(), FlowSource::Transfer)
        },
        FlowRow {
            actual: of(WhereKind::Lent),
            ..blank_row("lent".into(), String::new(), FlowSource::Lent)
        },
        FlowRow {
            actual: of(WhereKind::Losses),
            ..blank_row(
                "exchange_loss".into(),
                String::new(),
                FlowSource::ExchangeLoss,
            )
        },
    ];
    Ok(rows
        .into_iter()
        .filter(|row| !row.actual.is_zero())
        .collect())
}

/// The operations whose sum in the shown month depends on the reading.
fn moved_operations(
    scope: &Scope<'_, '_>,
    basis: Basis,
    txs: &Transactions<'_>,
) -> Vec<MovedOperation> {
    let other_basis = match basis {
        Basis::Period => Basis::MoneyDate,
        Basis::MoneyDate => Basis::Period,
    };
    let (from, to) = scope.cal.month_bounds(scope.first);
    let theirs = flows_for_basis(
        scope.books,
        &scope.cal,
        &scope.currency,
        from,
        to,
        other_basis,
    );
    let mut sums: BTreeMap<(NaiveDate, &str), (Amount, Amount)> = BTreeMap::new();
    for flow in scope.shown() {
        sums.entry((flow.date, flow.tx_id.as_str())).or_default().0 += flow.value;
    }
    for flow in theirs.iter().filter(|flow| flow.month == scope.month) {
        sums.entry((flow.date, flow.tx_id.as_str())).or_default().1 += flow.value;
    }
    sums.into_iter()
        .filter(|(_, (here, other))| here != other)
        .map(|((date, tx_id), (here, other))| {
            let money_month = calendar::month_key(date);
            let months = txs
                .get(tx_id)
                .map(|tx| period_months(tx, &money_month))
                .unwrap_or_else(|| vec![money_month.clone()]);
            MovedOperation {
                tx_id: tx_id.to_owned(),
                money_month,
                months,
                here,
                other,
            }
        })
        .collect()
}

fn spent_native(scope: &Scope<'_, '_>, txs: &Transactions<'_>) -> Vec<NativeAmount> {
    let mut by_code: BTreeMap<String, Amount> = BTreeMap::new();
    for flow in scope
        .shown()
        .filter(|flow| matches!(flow.class, FlowClass::Fixed | FlowClass::Daily))
    {
        if let Some((amount, code)) = native_of_flow(scope, flow, flow.class, txs) {
            *by_code.entry(code).or_default() += amount;
        }
    }
    by_code
        .into_iter()
        .map(|(currency, amount)| NativeAmount { currency, amount })
        .collect()
}

/// `month` (`YYYY-MM`) as one flow read by `basis`, in the budget currency.
pub fn month_flow(
    books: &Books<'_>,
    month: &str,
    basis: Basis,
    now: i64,
    zone: &str,
) -> Result<MonthFlow> {
    let scope = Scope::new(books, month, basis, now, zone)?;
    let txs: Transactions<'_> = books
        .spending_transactions()
        .map(|tx| (tx.meta().id.as_str(), tx))
        .collect();
    let shown: Vec<Flow> = scope.shown().cloned().collect();
    let allowance = month_allowance(books, &scope.cal, scope.first, &scope.currency, &shown);
    let items = month_plan_items(
        books,
        &automations(books),
        &scope.cal,
        scope.first,
        &scope.currency,
    );
    let of_class = |class: FlowClass| -> Vec<&Flow> {
        let mut flows: Vec<&Flow> = shown.iter().filter(|flow| flow.class == class).collect();
        flows.sort_by_key(|flow| flow.date);
        flows
    };
    let group = |kind, class: FlowClass, planned: Amount, rows: Vec<FlowRow>| {
        let (usual, usual_to_date) = scope.usual(&|flow: &Flow| flow.class == class);
        FlowGroup {
            kind,
            planned,
            actual: sum(shown.iter().filter(|flow| flow.class == class)),
            usual,
            usual_to_date,
            rows,
        }
    };

    let mut left = of_class(FlowClass::Income);
    let mut income_rows = planned_rows(&scope, &items, FlowClass::Income, &mut left, &txs);
    income_rows.extend(operation_rows(&scope, &left, &txs));
    income_rows.sort_by_key(|row| row.day);

    let mut left = of_class(FlowClass::Fixed);
    let mut fixed_rows = planned_rows(&scope, &items, FlowClass::Fixed, &mut left, &txs);
    fixed_rows.extend(category_rows(&scope, &left, FlowClass::Fixed, &txs));

    let savings = of_class(FlowClass::Savings);
    let mut left = savings.clone();
    let mut aside_rows = planned_rows(&scope, &items, FlowClass::Savings, &mut left, &txs);
    let pots = pot_rows(
        &scope,
        allowance.savings_plan,
        &Scheduled {
            rows: &aside_rows,
            items: &items,
        },
        &mut left,
        &savings,
        &txs,
    );
    aside_rows.extend(pots);
    aside_rows.extend(put_aside_rows(&scope, &left, &txs));

    let flexible_rows = category_rows(&scope, &of_class(FlowClass::Daily), FlowClass::Daily, &txs);
    let forecast = scope.running.then(|| {
        flexible_rows
            .iter()
            .filter_map(|row| row.forecast)
            .fold(Amount::ZERO, |total, value| total + value)
    });
    let other = other_rows(&scope, basis)?;
    let other_total = other
        .iter()
        .fold(Amount::ZERO, |total, row| total + row.actual);

    let flexible_planned = allowance.income - allowance.fixed - allowance.savings_plan;
    let spent = sum(shown.iter().filter(|flow| flow.class == FlowClass::Daily));
    let pool = allowance.income.is_positive().then_some(flexible_planned);
    let timeline = &scope.timeline;
    let free = FlowFree {
        pool,
        spent,
        left: pool.map(|pool| pool - spent),
        per_day: pool
            .filter(|_| scope.running && timeline.ahead() > 0)
            .map(|pool| ((pool - spent) / Amount::from(timeline.ahead())).round(2)),
        pace_delta: pool.filter(|_| scope.running).map(|pool| {
            (pool * Amount::from(timeline.elapsed) / Amount::from(timeline.total) - spent).round(2)
        }),
        forecast,
    };
    let unpriced = shown.iter().filter(|flow| !flow.priced()).count() as u32;
    let groups = vec![
        group(
            FlowGroupKind::Income,
            FlowClass::Income,
            allowance.income,
            income_rows,
        ),
        group(
            FlowGroupKind::Fixed,
            FlowClass::Fixed,
            allowance.fixed,
            fixed_rows,
        ),
        group(
            FlowGroupKind::PutAside,
            FlowClass::Savings,
            allowance.savings_plan,
            aside_rows,
        ),
        group(
            FlowGroupKind::Flexible,
            FlowClass::Daily,
            flexible_planned,
            flexible_rows,
        ),
        FlowGroup {
            kind: FlowGroupKind::Other,
            planned: other_total,
            actual: other_total,
            usual: None,
            usual_to_date: None,
            rows: other,
        },
    ];
    Ok(MonthFlow {
        cumulative: scope.cumulative(&|flow: &Flow| flow.class == FlowClass::Daily),
        spent_native: spent_native(&scope, &txs),
        skipped_no_rate: allowance.skipped_no_rate + unpriced,
        moved: moved_operations(&scope, basis, &txs),
        running: scope.running,
        days_elapsed: timeline.elapsed,
        days_total: timeline.total,
        usual_months: scope.baseline().len() as u32,
        first_data_month: scope.first_data_month.clone(),
        free,
        groups,
        month: scope.month.clone(),
        currency: scope.currency.clone(),
    })
}

/// One part of the flow day by day next to its usual month, for the panel's cumulative line: `key` is a row's
/// `category:<key>` (its mandatory and flexible spending), or the group `flexible` or `fixed`.
pub fn flow_row_days(
    books: &Books<'_>,
    month: &str,
    basis: Basis,
    key: &str,
    now: i64,
    zone: &str,
) -> Result<Vec<CumDay>> {
    let scope = Scope::new(books, month, basis, now, zone)?;
    let tree = CategoryTree::new(&books.doc().categories);
    match (key, key.strip_prefix("category:")) {
        ("flexible", _) => Ok(scope.cumulative(&|flow: &Flow| flow.class == FlowClass::Daily)),
        ("fixed", _) => Ok(scope.cumulative(&|flow: &Flow| flow.class == FlowClass::Fixed)),
        (_, Some(category)) => Ok(scope.cumulative(&|flow: &Flow| {
            matches!(flow.class, FlowClass::Fixed | FlowClass::Daily)
                && root_category(&tree, flow) == category
        })),
        _ => Err(Error::InvalidInput(format!(
            "flow row {key}: expected category:<key>, flexible or fixed"
        ))),
    }
}
