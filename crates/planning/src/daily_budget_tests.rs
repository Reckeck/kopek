//! The plan of a month from the automations (`month_plan_with`, `month_allowance_with`): how many times a scheduled
//! income counts in a month. The numbers are the owner's December 2026 (budget rework, wave 0): the plan listed
//! 81 802 + 71 182 + 45 000 = 197 984 while the pool's income was 314 166, the last two counted twice.

use chrono::NaiveDate;

use kopek_base::Amount;
use kopek_base::calendar::workdays::WorkdayShift;
use kopek_base::calendar::{Calendar, first_of_month};
use kopek_model::{Automation, Schedule, StoreKind, Transaction, TransactionDraft, VaultDoc};
use kopek_money::books::Books;
use kopek_testkit::builders::{store, topup};

use super::{month_allowance_with, month_plan_with};
use crate::flows::flows_between;
use crate::flows_basis_tests::Source;

fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
}

fn income(name: &str, store_id: &str, raw: &str, day: u8, shift: WorkdayShift) -> Automation {
    let Transaction::Topup(template) = topup(store_id, raw) else {
        unreachable!("topup builds a top-up")
    };
    Automation {
        id: format!("wf-{name}"),
        name: name.into(),
        active: true,
        preset: None,
        schedule: Schedule::Monthly { day },
        starts_at: "2026-06-01T00:00:00Z".into(),
        template: TransactionDraft::Topup(template),
        last_planned_at: None,
        created_at: "2026-06-01T00:00:00Z".into(),
        amount_mode: Default::default(),
        workday_shift: shift,
        estimate: None,
        property_id: None,
        time: None,
        asks: false,
        for_month_offset: None,
        operation_template_id: None,
        mandatory: None,
        optional: false,
    }
}

const ZONE: &str = "Asia/Bangkok";
const SHIFTS: [WorkdayShift; 3] = [
    WorkdayShift::None,
    WorkdayShift::Back,
    WorkdayShift::Forward,
];

fn date(year: i32, month: u32, day: u32) -> NaiveDate {
    NaiveDate::from_ymd_opt(year, month, day).expect("a date")
}

/// The advance on the 18th and the salary and the bonus on `payday`, all moved off days off by `shift`.
fn paydays(store_id: &str, payday: u8, shift: WorkdayShift) -> Vec<Automation> {
    vec![
        income("advance", store_id, "81802", 18, shift),
        income("salary", store_id, "71182", payday, shift),
        income("bonus", store_id, "45000", payday, shift),
    ]
}

fn planned_income(payday: u8, shift: WorkdayShift, month: NaiveDate) -> Amount {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    doc.stores.push(bank.clone());
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let (planned, _, _) = month_plan_with(
        &books,
        &paydays(&bank.id, payday, shift),
        &cal,
        month,
        "USD",
    );
    planned
}

/// Incomes scheduled on the 31st are in December once, whichever way they move off days off: the schedule's own
/// date is not what doubled the owner's pool.
#[test]
fn incomes_on_the_31st_count_once_in_december() {
    for shift in SHIFTS {
        assert_eq!(
            planned_income(31, shift, date(2026, 12, 6)),
            money("197984"),
            "{shift:?}"
        );
    }
}

/// What did double it: a payday early in the month that moves back, the way the salary preset sets it. 5 December
/// 2026 is a Saturday, so that salary comes on the 4th; 5 January 2027 is inside the New Year holidays, so the
/// January one comes on 31 December. December really has two paydays, January none — the plan counts the money in
/// the month it arrives. The plan's list shows each automation once with its next date («31-е»), which is why the
/// two sums differ on the screen.
#[test]
fn a_payday_moved_back_over_the_new_year_holidays_counts_in_december() {
    assert_eq!(
        planned_income(5, WorkdayShift::Back, date(2026, 12, 6)),
        money("314166")
    );
    assert_eq!(
        planned_income(5, WorkdayShift::Back, date(2027, 1, 15)),
        money("81802")
    );
    assert_eq!(
        planned_income(5, WorkdayShift::None, date(2026, 12, 6)),
        money("197984")
    );
}

/// The pool's income is the plan while less than the plan is booked: 99 000 came in, the allowance still stands
/// on the three planned incomes, counted once each.
#[test]
fn the_allowance_takes_the_plan_over_a_smaller_booked_income() {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    doc.stores.push(bank.clone());
    let mut booked = topup(&bank.id, "99000");
    booked.meta_mut().timestamp = "2026-12-03T05:00:00Z".into();
    doc.transactions.push(booked);
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let today = date(2026, 12, 6);
    let (from, to) = cal.month_bounds(first_of_month(today));
    let flows = flows_between(&books, &cal, "USD", from, to);
    let allowance = month_allowance_with(
        &books,
        &paydays(&bank.id, 31, WorkdayShift::Back),
        &cal,
        today,
        "USD",
        &flows,
        books.doc().settings.savings_rate,
    );
    assert_eq!(allowance.income, money("197984"));
}

fn allowance_with(optional: bool, booked: Option<&str>) -> (Amount, Amount) {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    doc.stores.push(bank.clone());
    if let Some(timestamp) = booked {
        let mut tx = topup(&bank.id, "45000");
        tx.meta_mut().timestamp = timestamp.into();
        doc.transactions.push(tx);
    }
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let today = date(2026, 12, 6);
    let (from, to) = cal.month_bounds(first_of_month(today));
    let flows = flows_between(&books, &cal, "USD", from, to);
    let automations = [Automation {
        optional,
        ..income("bonus", &bank.id, "45000", 20, WorkdayShift::None)
    }];
    let (planned, _, _) = month_plan_with(&books, &automations, &cal, today, "USD");
    let allowance = month_allowance_with(
        &books,
        &automations,
        &cal,
        today,
        "USD",
        &flows,
        books.doc().settings.savings_rate,
    );
    (planned, allowance.income)
}

/// A bonus that may not come is not money the month can lean on.
#[test]
fn an_optional_income_is_not_in_the_month_plan_or_allowance() {
    let (planned, allowed) = allowance_with(true, None);
    assert_eq!(planned, Amount::ZERO);
    assert_eq!(allowed, Amount::ZERO);
}

#[test]
fn a_plain_income_still_is() {
    let (planned, allowed) = allowance_with(false, None);
    assert_eq!(planned, money("45000"));
    assert_eq!(allowed, money("45000"));
}

/// Once it came, it is money in hand like any other.
#[test]
fn an_optional_income_that_came_counts_as_actual() {
    let (planned, allowed) = allowance_with(true, Some("2026-12-03T05:00:00Z"));
    assert_eq!(planned, Amount::ZERO);
    assert_eq!(allowed, money("45000"));
}
