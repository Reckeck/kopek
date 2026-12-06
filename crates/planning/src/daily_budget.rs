//! The plan of a month from the automations and the daily budget on top of
//! it (plan §7.3). They read the books, never transact.

use std::collections::{BTreeMap, HashSet};

use chrono::{Duration, NaiveDate};

use crate::automation_plan::{automation_occurrences, automations};
use crate::automations::automation_draft;
use crate::budget::{
    DailyBudget, MonthAllowance, allowance_of, amount_of_days, budget_balance, budget_currency,
    manual_day_limit, reserved_in_transit, store_currency,
};
use crate::flows::{Flow, classify, flow_value, flows_between};
use crate::period_rule::period_of_rule;
use kopek_base::Amount;
use kopek_base::calendar::{self, AUTOMATION_HOUR, Calendar, first_of_month};
use kopek_model::DailyBudgetMode;
use kopek_model::StoreKind;
use kopek_model::Transaction;
use kopek_model::draft_to_transaction;
use kopek_model::{Automation, UtilityKind};
use kopek_money::books::Books;
use kopek_money::rates::RateBook;
use kopek_money::worth::FlowClass;

/// A probe of what an automation books on its next run.
fn probe_of(automation: &Automation, id: &str, at: &str) -> Transaction {
    draft_to_transaction(&automation_draft(automation), id, "", at)
}

/// The store a transfer probe pays into: a loan an automation already pays.
fn paid_loan(probe: &Transaction) -> Option<String> {
    match probe {
        Transaction::Transfer(inner) => inner.to.store_id().map(str::to_string),
        _ => None,
    }
}

/// One policy for a missing FX rate: the amount is skipped (zero), never
/// counted as if it were already in the budget currency. Every skip is counted
/// in `skipped`, which the budget hands on (`DailyBudget::skipped_no_rate`) so
/// the screen can say the figure is incomplete.
fn converted_or_skipped(
    book: &RateBook,
    amount: Amount,
    (from, to): (&str, &str),
    at: i64,
    skipped: &mut u32,
) -> Amount {
    book.convert(amount, from, to, at).unwrap_or_else(|| {
        *skipped += 1;
        Amount::ZERO
    })
}

/// Planned income and mandatory spending of the month containing `date`:
/// active automations by their class, rent (`Housing`) and loan payments
/// that no automation already covers.
pub fn month_plan(
    books: &Books<'_>,
    cal: &Calendar,
    date: NaiveDate,
    currency: &str,
) -> (Amount, Amount) {
    let (income, fixed, _) = month_plan_with(books, &automations(books), cal, date, currency);
    (income, fixed)
}

/// [`month_plan`] for a caller that already holds the automations; the third
/// number is how many amounts had no rate and were left out.
fn month_plan_with(
    books: &Books<'_>,
    automations: &[Automation],
    cal: &Calendar,
    date: NaiveDate,
    currency: &str,
) -> (Amount, Amount, u32) {
    let book = books.rate_book();
    let first = first_of_month(date);
    let last = calendar::next_month(first) - Duration::days(1);
    let mut income = Amount::ZERO;
    let mut fixed = Amount::ZERO;
    let mut skipped = 0;
    let mut paid_loans: HashSet<String> = HashSet::new();
    for automation in automations.iter().filter(|item| item.active) {
        // Moved off days off: a payday on the 1st may land in the month before.
        let dates = automation_occurrences(
            automation,
            cal,
            cal.start_of(first) - 1,
            cal.start_of(last + Duration::days(1)) - 1,
        )
        .len();
        let probe = probe_of(
            automation,
            &automation.id,
            &calendar::iso(cal.at_local(first, AUTOMATION_HOUR)),
        );
        paid_loans.extend(paid_loan(&probe));
        if dates == 0 {
            continue;
        }
        let class = classify(books, &probe);
        let (value, _) = flow_value(book, &probe, class, currency);
        let total = value * amount_of_days(dates as u32);
        match class {
            FlowClass::Income => income += total,
            FlowClass::Fixed => fixed += total,
            _ => {}
        }
    }
    for item in books.doc().utility_items.iter().filter(|item| item.active) {
        if let UtilityKind::Housing {
            amount,
            automation_id: None,
            ..
        } = &item.kind
        {
            fixed += converted_or_skipped(
                book,
                *amount,
                (&item.currency, currency),
                cal.start_of(first),
                &mut skipped,
            );
        }
    }
    for store in &books.doc().stores {
        if store.kind != StoreKind::Liability || store.archived || paid_loans.contains(&store.id) {
            continue;
        }
        let Some(payment) = store
            .liability
            .as_ref()
            .and_then(|terms| terms.monthly_payment)
        else {
            continue;
        };
        let code = store_currency(books, &store.id);
        fixed += converted_or_skipped(
            book,
            payment,
            (&code, currency),
            cal.start_of(first),
            &mut skipped,
        );
    }
    (income, fixed, skipped)
}

/// The month-mode allowance of the month containing `date` (plan §7.3).
/// `flows` are that month's.
pub fn month_allowance(
    books: &Books<'_>,
    cal: &Calendar,
    date: NaiveDate,
    currency: &str,
    flows: &[Flow],
) -> MonthAllowance {
    month_allowance_with(books, &automations(books), cal, date, currency, flows)
}

/// [`month_allowance`] for a caller that already holds the automations.
fn month_allowance_with(
    books: &Books<'_>,
    automations: &[Automation],
    cal: &Calendar,
    date: NaiveDate,
    currency: &str,
    flows: &[Flow],
) -> MonthAllowance {
    let fact = |class: FlowClass| {
        flows
            .iter()
            .filter(|flow| flow.class == class)
            .fold(Amount::ZERO, |sum, flow| sum + flow.value)
    };
    let (income, fixed, skipped_no_rate) = month_plan_with(books, automations, cal, date, currency);
    MonthAllowance {
        skipped_no_rate,
        ..allowance_of(
            (fact(FlowClass::Income), fact(FlowClass::Fixed)),
            (income, fixed),
            books.doc().settings.savings_rate,
            date,
        )
    }
}

/// The first planned income date after `today` from active automations.
fn next_income_date(
    books: &Books<'_>,
    automations: &[Automation],
    cal: &Calendar,
    today: NaiveDate,
) -> Option<NaiveDate> {
    let horizon = today + Duration::days(366);
    automations
        .iter()
        .filter(|item| item.active)
        .filter(|automation| {
            let probe = draft_to_transaction(&automation.template, "", "", "");
            classify(books, &probe) == FlowClass::Income
        })
        .filter_map(|automation| {
            automation_occurrences(
                automation,
                cal,
                cal.start_of(today + Duration::days(1)) - 1,
                cal.start_of(horizon + Duration::days(1)) - 1,
            )
            .first()
            .map(|(secs, _)| cal.date_of(*secs))
        })
        .min()
}

/// Mandatory payments planned on `[today, end)`: fixed automations, rent
/// and loan payments by their due day.
/// BQ6 «ждём счёт» (T114): an active regular payment whose category has a period rule and whose next run, at or
/// after `window_end`, is «for» a period holding `today` — the bill of now that is paid later. Its sum is held out
/// of today's allowance until it is paid (then its next run is «for» a later period).
fn waiting_bills(
    books: &Books<'_>,
    automations: &[Automation],
    cal: &Calendar,
    today: NaiveDate,
    window_end: NaiveDate,
    currency: &str,
) -> Amount {
    let book = books.rate_book();
    let horizon = cal.start_of(today + Duration::days(WAITING_HORIZON_DAYS)) - 1;
    let mut total = Amount::ZERO;
    for automation in automations.iter().filter(|item| item.active) {
        let probe = probe_of(automation, "", "");
        let Transaction::Payment(payment) = &probe else {
            continue;
        };
        let rule = payment.meta.categories.iter().find_map(|key| {
            books
                .doc()
                .categories
                .iter()
                .find(|category| &category.key == key)
                .and_then(|category| category.period_rule)
        });
        let Some(rule) = rule else {
            continue;
        };
        let Some((moment, _)) =
            automation_occurrences(automation, cal, cal.start_of(today) - 1, horizon)
                .into_iter()
                .next()
        else {
            continue;
        };
        let date = cal.date_of(moment);
        if date < window_end {
            continue;
        }
        let period = period_of_rule(rule, date);
        let holds = |raw: &str| NaiveDate::parse_from_str(raw, "%Y-%m-%d").ok();
        if holds(&period.start).is_some_and(|start| start <= today)
            && holds(&period.end).is_some_and(|end| today <= end)
        {
            let (value, _) = flow_value(book, &probe, classify(books, &probe), currency);
            total += value.abs();
        }
    }
    total
}

/// How far ahead the next run of a regular payment is looked for (BQ6).
const WAITING_HORIZON_DAYS: i64 = 70;

fn fixed_due_between(
    books: &Books<'_>,
    automations: &[Automation],
    cal: &Calendar,
    today: NaiveDate,
    end: NaiveDate,
    currency: &str,
) -> (Amount, u32) {
    let book = books.rate_book();
    let last = end - Duration::days(1);
    let mut total = Amount::ZERO;
    let mut skipped = 0;
    let mut paid_loans: HashSet<String> = HashSet::new();
    for automation in automations.iter().filter(|item| item.active) {
        let probe = probe_of(automation, "", "");
        paid_loans.extend(paid_loan(&probe));
        if classify(books, &probe) != FlowClass::Fixed {
            continue;
        }
        let count = automation_occurrences(
            automation,
            cal,
            cal.start_of(today) - 1,
            cal.start_of(end) - 1,
        )
        .len();
        let (value, _) = flow_value(book, &probe, FlowClass::Fixed, currency);
        total += value * amount_of_days(count as u32);
    }
    let due_in_window = |due_day: u8| {
        let mut month = first_of_month(today);
        let mut hits = 0u32;
        while month <= last {
            let date = calendar::clamp_day(month, due_day);
            if date >= today && date <= last {
                hits += 1;
            }
            month = calendar::next_month(month);
        }
        hits
    };
    for item in books.doc().utility_items.iter().filter(|item| item.active) {
        if let UtilityKind::Housing {
            amount,
            due_day,
            automation_id: None,
            ..
        } = &item.kind
        {
            let value = converted_or_skipped(
                book,
                *amount,
                (&item.currency, currency),
                cal.start_of(today),
                &mut skipped,
            );
            total += value * amount_of_days(due_in_window(*due_day));
        }
    }
    for store in &books.doc().stores {
        if store.kind != StoreKind::Liability || store.archived || paid_loans.contains(&store.id) {
            continue;
        }
        let Some(terms) = store.liability.as_ref() else {
            continue;
        };
        if let (Some(payment), Some(due_day)) = (terms.monthly_payment, terms.due_day) {
            let code = store_currency(books, &store.id);
            let value = converted_or_skipped(
                book,
                payment,
                (&code, currency),
                cal.start_of(today),
                &mut skipped,
            );
            total += value * amount_of_days(due_in_window(due_day));
        }
    }
    (total, skipped)
}

/// How much can be spent today (plan §7.3), in the budget currency.
pub fn daily_budget(books: &Books<'_>, now: i64, zone: &str) -> DailyBudget {
    let automations = automations(books);
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    let currency = budget_currency(books);
    let first = first_of_month(today);
    let (from, to) = cal.month_bounds(today);
    let flows = flows_between(books, &cal, &currency, from, to);
    let spent_on = |date: NaiveDate| {
        flows
            .iter()
            .filter(|flow| flow.class == FlowClass::Daily && flow.date == date)
            .fold(Amount::ZERO, |sum, flow| sum + flow.value)
    };
    let spent_today = spent_on(today);
    let manual_limit = manual_day_limit(books, &currency, now);
    let mode = books.doc().settings.daily_budget_mode;
    let mut out = DailyBudget {
        mode,
        currency: currency.clone(),
        date: today.format("%Y-%m-%d").to_string(),
        per_day: Amount::ZERO,
        carry: Amount::ZERO,
        available: Amount::ZERO,
        spent_today,
        left_today: Amount::ZERO,
        income: Amount::ZERO,
        fixed: Amount::ZERO,
        savings_plan: Amount::ZERO,
        free: Amount::ZERO,
        days: 0,
        next_income: None,
        manual_limit,
        reserved: reserved_in_transit(books, &currency, now),
        waiting_bills: Amount::ZERO,
        skipped_no_rate: 0,
    };
    match mode {
        DailyBudgetMode::Month => {
            let allowance =
                month_allowance_with(books, &automations, &cal, today, &currency, &flows);
            out.income = allowance.income;
            out.fixed = allowance.fixed;
            out.savings_plan = allowance.savings_plan;
            out.days = allowance.days;
            out.per_day = allowance.per_day;
            out.skipped_no_rate = allowance.skipped_no_rate;
            let mut day = first;
            while day < today {
                out.carry += out.per_day - spent_on(day);
                day += Duration::days(1);
            }
            out.waiting_bills = waiting_bills(
                books,
                &automations,
                &cal,
                today,
                calendar::next_month(first),
                &currency,
            );
            // The month's allowance comes from its income, not the balance: a reserve is held from today's.
            out.available = out.per_day + out.carry - out.reserved - out.waiting_bills;
        }
        DailyBudgetMode::UntilIncome => {
            let next_income = next_income_date(books, &automations, &cal, today);
            let end = next_income.unwrap_or_else(|| calendar::next_month(first));
            out.next_income = next_income.map(|date| date.format("%Y-%m-%d").to_string());
            out.days = (end - today).num_days().max(1) as u32;
            let (due, skipped) =
                fixed_due_between(books, &automations, &cal, today, end, &currency);
            out.skipped_no_rate = skipped;
            // A reserved planned transfer is money already promised: it is not free (v34-q3).
            out.waiting_bills = waiting_bills(books, &automations, &cal, today, end, &currency);
            out.free =
                budget_balance(books, &currency, now) - due - out.reserved - out.waiting_bills;
            // The allowance is fixed for the day: what was spent today is
            // already out of the balance, so add it back.
            out.per_day = (out.free + spent_today) / amount_of_days(out.days);
            out.available = out.per_day;
        }
    }
    if let Some(limit) = manual_limit {
        out.available = out.available.min(limit);
    }
    out.left_today = out.available - spent_today;
    out
}

/// Whole days from today to the next planned income; `None` when no active automation plans one.
pub fn days_to_payday(books: &Books<'_>, now: i64, zone: &str) -> Option<u32> {
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    next_income_date(books, &automations(books), &cal, today)
        .map(|date| (date - today).num_days().max(0) as u32)
}

/// What active automations still book as everyday spending from today to the end of the month of `today`, per the
/// first category of their operation (`""` without one), in `currency`. The forecast of a category that is paid by
/// schedule adds this to what is spent instead of extending the pace linearly.
pub fn scheduled_daily_by_category(
    books: &Books<'_>,
    now: i64,
    zone: &str,
    currency: &str,
) -> BTreeMap<String, Amount> {
    let cal = Calendar::new(zone);
    let today = cal.date_of(now);
    let end = calendar::next_month(first_of_month(today));
    let book = books.rate_book();
    let mut out: BTreeMap<String, Amount> = BTreeMap::new();
    for automation in automations(books).iter().filter(|item| item.active) {
        let probe = probe_of(automation, "", "");
        if classify(books, &probe) != FlowClass::Daily {
            continue;
        }
        let count = automation_occurrences(automation, &cal, now, cal.start_of(end) - 1).len();
        if count == 0 {
            continue;
        }
        let (value, _) = flow_value(book, &probe, FlowClass::Daily, currency);
        let key = probe.meta().categories.first().cloned().unwrap_or_default();
        *out.entry(key).or_default() += value * amount_of_days(count as u32);
    }
    out
}

#[cfg(test)]
#[path = "daily_budget_tests.rs"]
mod tests;
