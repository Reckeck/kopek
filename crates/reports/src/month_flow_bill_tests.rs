use pretty_assertions::assert_eq;

use kopek_household::utilities::month_period;
use kopek_model::{PropertyInfo, StoreKind, Transaction, UtilityItem, UtilityKind, VaultDoc};
use kopek_money::books::Books;
use kopek_planning::flows::Basis;
use kopek_testkit::builders::store;

use crate::budget_overview_tests::{Source, money, payment};
use crate::month_flow::{FlowGroupKind, FlowRow, FlowSource, FlowStatus, month_flow};

const ZONE: &str = "Asia/Bangkok";
const NOW: i64 = 1_796_558_400;
const BANK: &str = "bank";
const FLAT: &str = "flat";

fn item(id: &str, kind: UtilityKind) -> UtilityItem {
    UtilityItem {
        id: id.into(),
        name: id.into(),
        active: true,
        kind,
        currency: "USD".into(),
        property_id: FLAT.into(),
        store_id: Some(BANK.into()),
        category: "utilities".into(),
        rates: Vec::new(),
        credit_formula: None,
        move_credit: None,
        archived_with_property: None,
        added_on: None,
    }
}

fn rent(automation_id: Option<&str>) -> UtilityItem {
    item(
        "rent",
        UtilityKind::Housing {
            amount: money("500"),
            deposit: None,
            due_day: 3,
            automation_id: automation_id.map(str::to_string),
            contract_from: None,
            contract_to: None,
            remind_days: 30,
            contact_id: None,
            deposit_settled: false,
        },
    )
}

fn doc(pay_day: u8) -> VaultDoc {
    let mut doc = VaultDoc::default();
    let mut bank = store("Bank", StoreKind::Bank);
    bank.id = BANK.into();
    let mut flat = store("Flat", StoreKind::Property);
    flat.id = FLAT.into();
    flat.property = Some(PropertyInfo {
        utilities_pay_day: Some(pay_day),
        ..PropertyInfo::default()
    });
    doc.stores = vec![bank, flat];
    doc.utility_items = vec![
        item(
            "water",
            UtilityKind::Static {
                amount: money("100"),
            },
        ),
        rent(None),
    ];
    doc
}

fn fixed_rows(doc: VaultDoc) -> Vec<FlowRow> {
    let source = Source(doc);
    let flow =
        month_flow(&Books::new(&source), "2026-12", Basis::MoneyDate, NOW, ZONE).expect("a month");
    flow.groups
        .into_iter()
        .find(|group| group.kind == FlowGroupKind::Fixed)
        .expect("the mandatory group")
        .rows
}

fn bill_row(rows: &[FlowRow]) -> Option<&FlowRow> {
    rows.iter().find(|row| row.key == "utility:flat:2026-12")
}

#[test]
fn a_bill_past_its_pay_day_is_overdue() {
    let rows = fixed_rows(doc(3));
    let bill = bill_row(&rows).expect("the bill row");
    assert_eq!(bill.source, FlowSource::Utility);
    assert_eq!(bill.planned, Some(money("100")));
    assert_eq!(bill.day, Some(3));
    assert_eq!(bill.status, FlowStatus::Overdue);
}

#[test]
fn a_bill_before_its_pay_day_is_ahead() {
    let rows = fixed_rows(doc(20));
    let bill = bill_row(&rows).expect("the bill row");
    assert_eq!(bill.day, Some(20));
    assert_eq!(bill.status, FlowStatus::Ahead);
}

#[test]
fn the_rent_is_counted_once() {
    let rows = fixed_rows(doc(3));
    let rents: Vec<_> = rows
        .iter()
        .filter(|row| row.key.starts_with("utility:rent"))
        .map(|row| row.planned)
        .collect();
    assert_eq!(rents, vec![Some(money("500"))]);
    assert_eq!(
        bill_row(&rows).and_then(|row| row.planned),
        Some(money("100"))
    );

    let mut paid_by_automation = doc(3);
    paid_by_automation.utility_items[1] = rent(Some("wf-rent"));
    let rows = fixed_rows(paid_by_automation);
    assert!(!rows.iter().any(|row| row.key.starts_with("utility:rent")));
    assert_eq!(
        bill_row(&rows).and_then(|row| row.planned),
        Some(money("100"))
    );
}

#[test]
fn a_paid_bill_gives_no_row() {
    let mut doc = doc(3);
    let mut paid = payment(BANK, "100", &["utilities"], "2026-12-02T05:00:00Z");
    if let Transaction::Payment(inner) = &mut paid {
        inner.meta.utility_item_id = Some("water".into());
        inner.meta.id = "tx-water".into();
    }
    doc.transactions = vec![paid];
    assert_eq!(bill_row(&fixed_rows(doc)), None);
}

fn rent_payment(period_month: Option<&str>) -> Transaction {
    let mut paid = payment(BANK, "500", &["utilities"], "2026-12-02T05:00:00Z");
    if let Transaction::Payment(inner) = &mut paid {
        inner.meta.utility_item_id = Some("rent".into());
        inner.meta.id = "tx-rent".into();
        inner.meta.period = period_month
            .map(|month| month_period(kopek_base::calendar::parse_month(month).expect("a month")));
    }
    paid
}

fn rent_row(rows: &[FlowRow]) -> Option<&FlowRow> {
    rows.iter().find(|row| row.key == "utility:rent")
}

#[test]
fn rent_paid_in_its_month_settles_the_row() {
    let mut doc = doc(3);
    doc.transactions = vec![rent_payment(None)];
    let rows = fixed_rows(doc);
    let row = rent_row(&rows).expect("the rent row");
    assert_eq!(row.status, FlowStatus::Done);
    assert_eq!(row.actual, money("500"));
    assert_eq!(row.tx_ids, vec!["tx-rent".to_string()]);
    assert_eq!(
        rows.iter()
            .filter(|row| row.tx_ids.contains(&"tx-rent".to_string()))
            .count(),
        1
    );
}

#[test]
fn rent_paid_for_last_month_leaves_the_row_overdue() {
    let mut doc = doc(3);
    doc.transactions = vec![rent_payment(Some("2026-11"))];
    let rows = fixed_rows(doc);
    let row = rent_row(&rows).expect("the rent row");
    assert_eq!(row.status, FlowStatus::Overdue);
    assert_eq!(row.actual, money("0"));
}

#[test]
fn unpaid_rent_stays_overdue() {
    let rows = fixed_rows(doc(3));
    let row = rent_row(&rows).expect("the rent row");
    assert_eq!(row.status, FlowStatus::Overdue);
}
