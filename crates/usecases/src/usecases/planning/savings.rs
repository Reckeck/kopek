//! «Копилки» over an open vault (budget rework W5): the goals, the envelopes without a goal and the emergency
//! fund read as one list of pots, with what the stored put-aside rule gives each this month. A read: nothing
//! is written.

use crate::planning::budget::budget_currency;
use crate::planning::emergency::emergency_fund_status;
use crate::planning::plan_preview::stored_parts;
use crate::planning::savings::{SavingsList, savings_list};
use crate::service::Session;
use crate::usecases::planning::goals::goal_progress;

pub fn list_savings(vault: &Session, now: i64, zone: &str) -> SavingsList {
    let books = vault.books();
    let currency = budget_currency(&books);
    savings_list(
        &books,
        &goal_progress(&books, now, zone),
        &emergency_fund_status(&books, now, zone),
        stored_parts(&books, now, zone).put_aside,
        &currency,
        now,
    )
}
