//! Scenarios of the store_months area: a read, so no write. It hands the budget
//! area's valuation of a leg to the pure function (OD6) until that area moves.

use crate::model::ids::StoreId;
use crate::money::store_months::{StoreMonthRow, store_months as monthly_rows};
use crate::service::Session;

/// The last `months` local months up to the one holding `now`, oldest first.
/// Moves between two stores of the scope are left out: they are neither.
pub fn store_months(
    vault: &Session,
    store_id: &StoreId,
    include_children: bool,
    months: u32,
    now: i64,
    zone: &str,
) -> Vec<StoreMonthRow> {
    store_months_in(vault, store_id, include_children, months, now, zone, None)
}

/// [`store_months`] valued in `currency` instead of the base one (Q72: a baht
/// account reads its months in baht; a leg in that currency is its own amount).
/// `None` or blank keeps the base currency.
pub fn store_months_in(
    vault: &Session,
    store_id: &StoreId,
    include_children: bool,
    months: u32,
    now: i64,
    zone: &str,
    currency: Option<&str>,
) -> Vec<StoreMonthRow> {
    let books = vault.books();
    let chosen = currency.map(str::trim).filter(|code| !code.is_empty());
    monthly_rows(
        &books,
        store_id,
        include_children,
        months,
        now,
        zone,
        |leg, base, secs| {
            Session::leg_value_in(books.rate_book(), leg, chosen.unwrap_or(base), secs)
        },
    )
}
