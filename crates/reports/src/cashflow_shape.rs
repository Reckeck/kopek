//! What the cash-flow report says about its months as a whole (budget rework W6, chart Q5): where the data
//! begins, the usual month (decision D11), the best and the worst month, and the running month as a partial
//! one with the spending it is heading to. Counted for the report the «Поток» page asks, not inside
//! `cashflow_report`, which other reports call for its sums only.

use kopek_base::Amount;
use kopek_base::calendar;
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;

use crate::month_flow::{
    FlowGroupKind, MIN_USUAL_MONTHS, USUAL_MONTHS, first_data_month, median, month_flow,
};
use crate::overview::{CashflowReport, CashflowRow, Ctx, report_flows};

/// The running month inside the report: its sums are partial.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RunningMonth {
    /// `YYYY-MM`.
    pub month: String,
    pub days_elapsed: u32,
    pub days_total: u32,
    /// Spending at the month's end: the mandatory payments planned or already above the plan, and the flexible
    /// spending at its pace. `None` when the report is cut by wallets or restated in today's money.
    pub forecast_spent: Option<Amount>,
}

#[derive(Debug, Default, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CashflowShape {
    /// `YYYY-MM` of the first operation in the vault: the months before it are not drawn.
    pub first_data_month: Option<String>,
    /// The finished months with data the usual month is the median of: six at most, none with fewer than two.
    pub usual_months: u32,
    /// The usual month's spending (`fixed + daily`).
    pub usual_spent: Option<Amount>,
    /// What usually stays (`net`).
    pub usual_net: Option<Amount>,
    /// The finished month with the biggest `net`, and with the smallest; `None` with fewer than two.
    pub best_month: Option<String>,
    pub worst_month: Option<String>,
    pub running: Option<RunningMonth>,
    /// Operations of the report's months left out of its sums for want of a rate (they count as zero).
    #[serde(default)]
    pub skipped_no_rate: u32,
}

fn spent(row: &CashflowRow) -> Amount {
    row.fixed + row.daily
}

pub fn cashflow_shape(books: &Books, ctx: &Ctx, report: &CashflowReport) -> CashflowShape {
    let first_data = first_data_month(books, &ctx.cal);
    let current = calendar::month_key(ctx.today);
    // A month without operations after the first one is a real zero; the running month is not a full one.
    let full: Vec<&CashflowRow> = report
        .rows
        .iter()
        .filter(|row| {
            first_data
                .as_deref()
                .is_some_and(|first| row.month.as_str() >= first)
                && row.month < current
        })
        .collect();
    let usual: &[&CashflowRow] = if full.len() < MIN_USUAL_MONTHS {
        &[]
    } else {
        &full[full.len().saturating_sub(USUAL_MONTHS)..]
    };
    let median_of = |pick: &dyn Fn(&CashflowRow) -> Amount| {
        median(&usual.iter().map(|row| pick(row)).collect::<Vec<_>>())
    };
    let extreme = |best: bool| {
        (full.len() >= MIN_USUAL_MONTHS)
            .then(|| {
                let by_net = |row: &&&CashflowRow| row.net;
                if best {
                    // The earliest of equal months, both ways.
                    full.iter().rev().max_by_key(by_net)
                } else {
                    full.iter().min_by_key(by_net)
                }
            })
            .flatten()
            .map(|row| row.month.clone())
    };
    let running = report
        .rows
        .iter()
        .find(|row| row.month == current)
        .map(|row| {
            let first = calendar::first_of_month(ctx.today);
            let days_total = calendar::next_month(first)
                .signed_duration_since(first)
                .num_days() as u32;
            RunningMonth {
                month: row.month.clone(),
                days_elapsed: chrono::Datelike::day(&ctx.today),
                days_total,
                forecast_spent: forecast(books, ctx, row),
            }
        });
    CashflowShape {
        first_data_month: first_data,
        usual_months: usual.len() as u32,
        usual_spent: median_of(&spent),
        usual_net: median_of(&|row| row.net),
        best_month: extreme(true),
        worst_month: extreme(false),
        running,
        skipped_no_rate: skipped_no_rate(books, ctx),
    }
}

/// The flows the report sums that have no rate, in its months.
fn skipped_no_rate(books: &Books, ctx: &Ctx) -> u32 {
    report_flows(books, ctx, ctx.start(), ctx.end())
        .iter()
        .filter(|flow| {
            flow.class != FlowClass::Ignored
                && !flow.priced()
                && ctx.index_of(Ctx::flow_month(flow)).is_some()
        })
        .count() as u32
}

/// The month flow's own forecast, so «Поток» and «Месяц» name one number; never below what is already spent.
fn forecast(books: &Books, ctx: &Ctx, row: &CashflowRow) -> Option<Amount> {
    if ctx.is_cut() {
        return None;
    }
    let flow = month_flow(books, &row.month, ctx.basis, ctx.now, ctx.cal.zone_name()).ok()?;
    let fixed = flow
        .groups
        .iter()
        .find(|group| group.kind == FlowGroupKind::Fixed)
        .map(|group| group.planned.max(group.actual))?;
    let flexible = flow.free.forecast.unwrap_or(flow.free.spent);
    Some((fixed + flexible).max(spent(row)))
}
