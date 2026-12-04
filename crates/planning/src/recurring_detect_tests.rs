//! The detector of repeating, unautomated payments: what it finds and what it must leave alone. Money is USD at
//! price 1; the window is June to November 2026, so the latest full month is November.

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_model::{
    AccountRef, AssetRef, KindDetails, PaymentTx, PriceStamp, StoreKind, Transaction, TxMeta,
    TxOrigin, VaultDoc,
};
use kopek_money::books::Books;
use kopek_testkit::builders::store;

use crate::flows::{Basis, flows_for_basis};
use crate::flows_basis_tests::Source;
use crate::recurring_detect::{RecurringPayment, unautomated_recurring};

const ZONE: &str = "Europe/Moscow";
/// 2026-12-05 12:00 UTC.
const NOW: i64 = 1_796_472_000;

fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
}

fn window() -> Vec<String> {
    [
        "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
    ]
    .iter()
    .map(|key| (*key).to_owned())
    .collect()
}

struct Paid<'text> {
    month: &'text str,
    day: u32,
    amount: &'text str,
    category: &'text str,
    note: &'text str,
}

fn payment(store_id: &str, paid: &Paid<'_>) -> Transaction {
    let mut meta = TxMeta::new("pay");
    meta.categories = vec![paid.category.to_owned()];
    meta.comment = paid.note.to_owned();
    meta.timestamp = format!("{}-{:02}T09:00:00Z", paid.month, paid.day);
    Transaction::Payment(PaymentTx {
        meta,
        store_id: store_id.into(),
        asset: AssetRef::fiat("USD", "US Dollar"),
        amount: money(paid.amount),
        fee: None,
        to: None,
        details: KindDetails::default(),
        price: PriceStamp {
            price_usd: Some(money("1")),
            ..PriceStamp::default()
        },
    })
}

fn paid<'text>(
    month: &'text str,
    day: u32,
    amount: &'text str,
    category: &'text str,
    note: &'text str,
) -> Paid<'text> {
    Paid {
        month,
        day,
        amount,
        category,
        note,
    }
}

fn detect(payments: Vec<Paid<'_>>) -> Vec<RecurringPayment> {
    detect_in(payments, |_| {})
}

fn detect_in(
    payments: Vec<Paid<'_>>,
    edit: impl FnOnce(&mut Vec<Transaction>),
) -> Vec<RecurringPayment> {
    let bank = store("Bank", StoreKind::Bank);
    let mut doc = VaultDoc::default();
    let mut transactions: Vec<Transaction> = payments
        .iter()
        .map(|each| payment(&bank.id, each))
        .collect();
    edit(&mut transactions);
    doc.transactions = transactions;
    doc.stores.push(bank);
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let (from, _) = cal.month_bounds(kopek_base::calendar::parse_month("2026-06").expect("month"));
    let (_, to) = cal.month_bounds(kopek_base::calendar::parse_month("2026-11").expect("month"));
    let flows = flows_for_basis(&books, &cal, "USD", from, to, Basis::Period);
    unautomated_recurring(&books, &flows, &window(), "USD", NOW)
}

fn monthly(
    months: &[&'static str],
    day: u32,
    amount: &'static str,
    note: &'static str,
) -> Vec<Paid<'static>> {
    months
        .iter()
        .map(|month| paid(month, day, amount, "subscriptions", note))
        .collect()
}

const LAST_SIX: [&str; 6] = [
    "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
];

#[test]
fn a_subscription_paid_six_months_running_is_found() {
    let found = detect(monthly(&LAST_SIX, 15, "4.99", "Music"));
    assert_eq!(found.len(), 1);
    let music = &found[0];
    assert_eq!(music.payee, "Music");
    assert_eq!(music.category.as_deref(), Some("subscriptions"));
    assert_eq!(music.amount, money("4.99"));
    assert_eq!(music.day, 15);
    assert_eq!(music.months, 6);
}

#[test]
fn a_small_drift_of_amount_and_day_still_counts() {
    let payments = vec![
        paid("2026-09", 14, "10.00", "subscriptions", "Cloud"),
        paid("2026-10", 17, "10.50", "subscriptions", "Cloud"),
        paid("2026-11", 15, "9.60", "subscriptions", "Cloud"),
    ];
    let found = detect(payments);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].months, 3);
}

#[test]
fn two_months_are_not_enough() {
    let found = detect(monthly(&["2026-10", "2026-11"], 15, "4.99", "Music"));
    assert!(found.is_empty());
}

#[test]
fn a_gap_breaks_the_run() {
    let found = detect(monthly(
        &["2026-06", "2026-07", "2026-08", "2026-10", "2026-11"],
        15,
        "4.99",
        "Music",
    ));
    assert!(found.is_empty());
}

#[test]
fn a_cancelled_subscription_is_not_offered() {
    let found = detect(monthly(
        &["2026-06", "2026-07", "2026-08", "2026-09"],
        15,
        "4.99",
        "Music",
    ));
    assert!(found.is_empty());
}

#[test]
fn one_big_purchase_is_not_a_repeat() {
    let found = detect(vec![paid("2026-11", 3, "1200.00", "shopping", "Laptop")]);
    assert!(found.is_empty());
}

#[test]
fn groceries_at_one_shop_with_different_amounts_are_not_a_repeat() {
    let mut payments = Vec::new();
    for (month, amounts) in [
        ("2026-09", ["23.10", "71.40", "12.80"]),
        ("2026-10", ["55.00", "18.20", "92.60"]),
        ("2026-11", ["40.30", "8.90", "64.10"]),
    ] {
        for (index, amount) in amounts.iter().enumerate() {
            payments.push(paid(
                month,
                3 + index as u32 * 9,
                amount,
                "groceries",
                "Corner shop",
            ));
        }
    }
    assert!(detect(payments).is_empty());
}

#[test]
fn the_same_amount_on_wildly_different_days_is_not_a_repeat() {
    let payments = vec![
        paid("2026-09", 2, "30.00", "fun", "Cinema"),
        paid("2026-10", 14, "30.00", "fun", "Cinema"),
        paid("2026-11", 27, "30.00", "fun", "Cinema"),
    ];
    assert!(detect(payments).is_empty());
}

#[test]
fn payments_an_automation_made_are_ignored() {
    let found = detect_in(monthly(&LAST_SIX, 15, "4.99", "Music"), |transactions| {
        for tx in transactions {
            tx.meta_mut().origin = TxOrigin::Workflow {
                workflow_id: "wf".into(),
                run_id: String::new(),
                planned_at: None,
                planned_date: None,
                estimated: false,
                run_key: None,
            };
        }
    });
    assert!(found.is_empty());
}

#[test]
fn payments_to_the_same_contact_group_by_the_contact() {
    let found = detect_in(monthly(&LAST_SIX[3..], 5, "200.00", ""), |transactions| {
        for tx in transactions {
            tx.meta_mut().contact_id = Some("landlord".into());
        }
    });
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].payee_key, "contact:landlord");
}

#[test]
fn a_payee_written_in_the_whom_field_wins_over_the_note() {
    let found = detect_in(
        monthly(&LAST_SIX[3..], 5, "20.00", "note"),
        |transactions| {
            for tx in transactions {
                if let Transaction::Payment(payment) = tx {
                    payment.to = Some(AccountRef::Raw("Gym".into()));
                }
            }
        },
    );
    assert_eq!(found[0].payee, "Gym");
}
