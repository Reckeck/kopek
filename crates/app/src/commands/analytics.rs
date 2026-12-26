//! Analytics (plan F6): reports, their CSV export and the spending calendar.
//! The reports live in core; this only adds «now», the zone and the user's
//! reference inflation from the app settings.

use crate::commands::State;
use tauri::AppHandle;

use chrono::NaiveDate;
use kopek_base::Amount;
use kopek_base::calendar::{Calendar, month_key, now_secs};
use kopek_household::relations::{EntityCard, EntityRef};
use kopek_model::DashPeriod;
use kopek_model::Pinned;
use kopek_money::month_balance::MonthBalance;
use kopek_money::search::{PinnedView, SearchEntry};
use kopek_planning::flows::Basis;
use kopek_reports::budget_overview::{self, BudgetOverview};
use kopek_reports::capital_at::{self, CapitalAt};
use kopek_reports::capital_change::{self, CapitalChange};
use kopek_reports::dashboard::SpendingOverview;
use kopek_reports::dashboard_tiles::{MonthPace, NetWorthTrend};
use kopek_reports::dashboard_today::{DashboardToday, ScenarioStatus};
use kopek_reports::health::HealthReport;
use kopek_reports::insights::ReportOverview;
use kopek_reports::money_by_currency::{self, MoneyByCurrency};
use kopek_reports::month_flow::{self, CumDay, MonthFlow};
use kopek_reports::overview::{CalendarMonth, Report, ReportFilter, ReportKind, report_csv};
use kopek_reports::spending_by_account::{self, SpendingByAccount};
use kopek_usecases::usecases::reports::budget_actions::{self, BudgetAction, BudgetActionCode};

use kopek_money::search;
use kopek_reports::{dashboard, dashboard_tiles, dashboard_today, insights, overview};
use kopek_usecases::usecases::household::{month_balance, relations, search as search_scenarios};
use kopek_usecases::usecases::planning::health;

use crate::commands::AppState;
use crate::commands::app_settings::current_zone;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

fn build_report(
    app: &AppHandle,
    state: &State<'_, AppState>,
    kind: ReportKind,
    filter: &ReportFilter,
) -> Result<Report, IpcError> {
    let zone = current_zone(app);
    with_vault(state, |vault| {
        overview::report(&vault.books(), kind, filter, now_secs(), &zone)
    })
}

#[tauri::command]
pub async fn get_report(
    kind: ReportKind,
    filter: ReportFilter,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Report, IpcError> {
    build_report(&app, &state, kind, &filter)
}

/// The analytics start screen: one card per question, the filter's last
/// month against the one before.
#[tauri::command]
pub async fn get_report_overview(
    filter: ReportFilter,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ReportOverview, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        insights::report_overview(&vault.books(), &filter, now_secs(), &zone)
    })
}

/// The capital checkup (plan C4): the light, the fund, loans and DTI, the
/// savings rate, passive income and the freedom index.
#[tauri::command]
pub async fn capital_health(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<HealthReport, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        kopek_reports::health::capital_health(&vault.books(), now_secs(), &zone)
    })
}

/// The yearly return the freedom potential assumes; `None` = the key rate.
#[tauri::command]
pub async fn health_settings_set(
    expected_return: Option<Amount>,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        health::set_freedom_rate(vault, expected_return)
    })
}

/// Save a report as CSV through the native save dialog. `None` when the
/// user closed the dialog. The webview cannot download files itself.
#[tauri::command]
pub async fn export_report_csv(
    kind: ReportKind,
    filter: ReportFilter,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let report = build_report(&app, &state, kind, &filter)?;
    let csv = report_csv(&report);
    let name = format!(
        "{}.csv",
        serde_json::to_value(kind)
            .ok()
            .and_then(|value| value.as_str().map(str::to_string))
            .unwrap_or_else(|| "report".into())
    );
    crate::platform_fs::save_bytes_dialog(&app, &name, "CSV", &["csv"], csv.as_bytes())
        .map_err(IpcError::from)
}

/// What each month of the filter's period left and what carried over.
#[tauri::command]
pub async fn get_month_balance(
    filter: ReportFilter,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<MonthBalance, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        month_balance::month_balance(vault, &filter, now_secs(), &zone)
    })
}

/// Carry the unspent money over from `month` (`YYYY-MM`); `None` stops it.
#[tauri::command]
pub async fn set_carry_over(
    month: Option<String>,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        month_balance::set_carry_over(vault, month.as_deref())
    })
}

/// Spending by day of a `YYYY-MM` month; the current month when omitted.
#[tauri::command]
pub async fn get_calendar(
    month: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<CalendarMonth, IpcError> {
    let zone = current_zone(&app);
    let month = month.unwrap_or_else(|| month_key(Calendar::new(&zone).date_of(now_secs())));
    with_vault(&state, |vault| {
        overview::calendar_month(&vault.books(), &month, now_secs(), &zone)
    })
}

/// The dashboard «Spending» widget (plan H2): the period against the previous
/// one, its series and the last seven days; the dashboard period when omitted.
#[tauri::command]
pub async fn get_spending_overview(
    period: Option<DashPeriod>,
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SpendingOverview, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        let period = period.unwrap_or(vault.doc.settings.dashboard_period);
        Ok(dashboard::spending_overview_by(
            &vault.books(),
            period,
            basis.unwrap_or(Basis::Period),
            now_secs(),
            &zone,
        ))
    })
}

/// "Daily budget" and "This month" (plan H3): the month so far against the
/// previous month to the same date, the plan to date and the growing categories.
#[tauri::command]
pub async fn get_month_pace(
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<MonthPace, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        Ok(dashboard_tiles::month_pace_by(
            &vault.books(),
            basis.unwrap_or(Basis::Period),
            now_secs(),
            &zone,
        ))
    })
}

/// The Budget page in one read (budget rework B1): hero, flexible categories, six months of structure, spending by
/// day and where the income went, for a `YYYY-MM` month, in the budget currency.
#[tauri::command]
pub async fn get_budget_overview(
    month: String,
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<BudgetOverview, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        budget_overview::budget_overview(
            &vault.books(),
            &month,
            basis.unwrap_or(Basis::Period),
            now_secs(),
            &zone,
        )
    })
}

/// A `YYYY-MM` month as one flow (budget rework W3a): income → mandatory → put aside → flexible → other, each
/// "actual of planned" with its rows, the usual pace and the running month's forecast, in the budget currency.
#[tauri::command]
pub async fn get_month_flow(
    month: String,
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<MonthFlow, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        month_flow::month_flow(
            &vault.books(),
            &month,
            basis.unwrap_or(Basis::Period),
            now_secs(),
            &zone,
        )
    })
}

/// One row of the month flow day by day next to its usual month: `key` is a row's `category:<key>`, or the group
/// `flexible` / `fixed`.
#[tauri::command]
pub async fn get_flow_row_days(
    month: String,
    key: String,
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<CumDay>, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        month_flow::flow_row_days(
            &vault.books(),
            &month,
            basis.unwrap_or(Basis::Period),
            &key,
            now_secs(),
            &zone,
        )
    })
}

/// What each wallet paid out over `from..=to` (`YYYY-MM`), by the basis (`period` by default): the report
/// currency, the currencies paid in, mandatory and flexible.
#[tauri::command]
pub async fn get_spending_by_account(
    from: String,
    to: String,
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SpendingByAccount, IpcError> {
    let zone = current_zone(&app);
    let filter = ReportFilter {
        from: Some(from),
        to: Some(to),
        basis,
        ..ReportFilter::default()
    };
    with_vault(&state, |vault| {
        spending_by_account::spending_by_account(&vault.books(), &filter, now_secs(), &zone)
    })
}

/// The money held now per fiat currency (budget rework Q7, «По валютам»): each currency's amount, its worth in the
/// budget currency and share, its accounts; `everyday_only` reads only the everyday accounts.
#[tauri::command]
pub async fn get_money_by_currency(
    everyday_only: Option<bool>,
    state: State<'_, AppState>,
) -> Result<MoneyByCurrency, IpcError> {
    with_vault(&state, |vault| {
        Ok(money_by_currency::money_by_currency(
            &vault.books(),
            everyday_only.unwrap_or(false),
            now_secs(),
        ))
    })
}

fn parse_day(label: &str, value: &str) -> Result<NaiveDate, IpcError> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d").map_err(|_| {
        IpcError::from(kopek_base::Error::InvalidInput(format!(
            "{label} must be YYYY-MM-DD, got {value:?}"
        )))
    })
}

/// The capital at the end of the day before `from` and at `to` (both `YYYY-MM-DD`; a `to` in the future is
/// today), and the change between, in the base currency.
#[tauri::command]
pub async fn get_capital_change(
    from: String,
    to: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<CapitalChange, IpcError> {
    let zone = current_zone(&app);
    let (from, to) = (parse_day("from", &from)?, parse_day("to", &to)?);
    with_vault(&state, |vault| {
        Ok(capital_change::capital_change(
            &vault.books(),
            from,
            to,
            now_secs(),
            &zone,
        ))
    })
}

/// The balance of every store at the end of `date` (`YYYY-MM-DD`; a future day is today) with subtree sums, in the
/// base currency at that day's rates: one call for the whole store tree.
#[tauri::command]
pub async fn get_capital_at(
    date: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<CapitalAt, IpcError> {
    let zone = current_zone(&app);
    let date = parse_day("date", &date)?;
    with_vault(&state, |vault| {
        Ok(capital_at::capital_at(
            &vault.books(),
            date,
            now_secs(),
            &zone,
        ))
    })
}

/// The Budget page's «what to do» list for a `YYYY-MM` month, most important first, without the items dismissed
/// for that month (budget rework B2).
#[tauri::command]
pub async fn get_budget_actions(
    month: String,
    basis: Option<Basis>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<BudgetAction>, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        budget_actions::budget_actions(
            &vault.books(),
            &month,
            basis.unwrap_or(Basis::Period),
            now_secs(),
            &zone,
        )
    })
}

/// Hide one «what to do» item for `month`; `subject_id` is the item's category, goal or payee.
#[tauri::command]
pub async fn dismiss_budget_action(
    month: String,
    code: BudgetActionCode,
    subject_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| {
        budget_actions::dismiss_budget_action(vault, &month, code, subject_id.as_deref())
    })
}

/// "Net worth" (plan H3): the holdings now against the period's start, and
/// their series; the dashboard period when omitted.
#[tauri::command]
pub async fn get_net_worth_trend(
    period: Option<DashPeriod>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<NetWorthTrend, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        let period = period.unwrap_or(vault.doc.settings.dashboard_period);
        Ok(dashboard_tiles::net_worth_trend(
            &vault.books(),
            period,
            now_secs(),
            &zone,
        ))
    })
}

/// The "Today" strip (plan H5): capital and its change, the light, what
/// may be spent today and up to three things to do, in one request.
#[tauri::command]
pub async fn get_dashboard_today(
    period: Option<DashPeriod>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DashboardToday, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        let period = period.unwrap_or(vault.doc.settings.dashboard_period);
        Ok(dashboard_today::dashboard_today(
            &vault.books(),
            period,
            now_secs(),
            &zone,
        ))
    })
}

/// The "Scenario" widget (plan H4): a calculator scenario's plan to date
/// against the money its wallets hold.
#[tauri::command]
pub async fn get_scenario_status(
    id: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ScenarioStatus, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        dashboard_today::scenario_status(&vault.books(), &id, now_secs(), &zone)
    })
}

/// The card of any entity (plan J1): its head and what links to it.
#[tauri::command]
pub async fn get_entity_card(
    target: EntityRef,
    state: State<'_, AppState>,
) -> Result<EntityCard, IpcError> {
    with_vault(&state, |vault| Ok(relations::entity_card(vault, &target)))
}

/// Everything the palette can find by name (plan J2); wallets come from the tree.
#[tauri::command]
pub async fn get_search_index(state: State<'_, AppState>) -> Result<Vec<SearchEntry>, IpcError> {
    with_vault(&state, |vault| Ok(search::search_index(&vault.doc)))
}

/// Operations and card purchases matching a text or an amount, newest first. `categories` are
/// the built-in category keys whose translated names matched on the frontend.
#[tauri::command]
pub async fn search_transactions(
    query: String,
    categories: Vec<String>,
    limit: usize,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<kopek_usecases::ipc_contract::TxPage, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        Ok(
            kopek_usecases::usecases::household::ledger::search_operations(
                vault,
                &query,
                &categories,
                limit,
                &zone,
            ),
        )
    })
}

/// The sidebar's pinned entities and saved filters with their short values.
#[tauri::command]
pub async fn get_pinned(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<PinnedView>, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        Ok(search_scenarios::pinned(vault, now_secs(), &zone))
    })
}

/// Replaces the pinned list (order kept) and returns it valued.
#[tauri::command]
pub async fn set_pinned(
    pins: Vec<Pinned>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<PinnedView>, IpcError> {
    let zone = current_zone(&app);
    with_vault_mut(&state, |vault| {
        search_scenarios::set_pinned(vault, pins)?;
        Ok(search_scenarios::pinned(vault, now_secs(), &zone))
    })
}

ipc_commands!(analytics_commands, ANALYTICS_NAMES, commands::analytics: [get_report, get_report_overview, capital_health, health_settings_set, export_report_csv, get_month_balance, set_carry_over, get_calendar, get_spending_overview, get_month_pace, get_budget_overview, get_month_flow, get_flow_row_days, get_spending_by_account, get_money_by_currency, get_capital_change, get_capital_at, get_budget_actions, dismiss_budget_action, get_net_worth_trend, get_dashboard_today, get_scenario_status, get_entity_card, get_search_index, search_transactions, get_pinned, set_pinned]);
