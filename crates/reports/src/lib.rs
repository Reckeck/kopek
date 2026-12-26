//! Reports: the overview, dashboard, insights, health, comparison, where-went and notification snapshot rules
//! over the books (no vault, no I/O; crate-split T19).
#![warn(unreachable_pub)]

pub mod budget_overview;
pub mod capital_at;
pub mod capital_change;
pub mod cashflow_shape;
mod categories;
pub mod comparison;
pub mod conversion;
pub(crate) mod crypto_module;
pub mod dashboard;
pub mod dashboard_tiles;
pub mod dashboard_today;
pub mod health;
pub mod insights;
pub mod money_by_currency;
#[cfg(test)]
mod money_by_currency_tests;
pub mod month_flow;
pub mod net_worth_now;
pub mod notify_snapshot;
pub mod overview;
pub mod personal_inflation;
#[cfg(test)]
mod personal_inflation_tests;
pub mod product_spending;
#[cfg(test)]
mod product_spending_tests;
pub mod spending_by_account;
#[cfg(test)]
mod spending_by_account_tests;
pub mod taxes;
pub mod where_went;

#[cfg(test)]
mod budget_overview_tests;
#[cfg(test)]
mod capital_change_tests;
#[cfg(test)]
mod month_flow_bill_tests;
#[cfg(test)]
mod month_flow_tests;
#[cfg(test)]
mod where_went_tests;
