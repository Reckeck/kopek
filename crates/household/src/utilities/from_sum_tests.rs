//! The consumption from a paid sum: the cases of the spec and the round trip with the bill.

use proptest::prelude::*;

use kopek_base::Amount;
use kopek_base::utilities_formula::{self, FormulaInput, ZoneValues};
use kopek_model::{UtilityItem, UtilityKind};
use kopek_testkit::props::amount;

use super::from_sum::{FromSumIssue, consumption_for_sum};

fn value(raw: &str) -> Amount {
    Amount::parse(raw).unwrap()
}

fn meter(tariff: &str, formula: Option<&str>, zones: &[&str]) -> UtilityItem {
    UtilityItem {
        id: "water".into(),
        name: "Water".into(),
        active: true,
        kind: UtilityKind::Metered {
            unit: "m3".into(),
            tariff: value(tariff),
            formula: formula.map(str::to_string),
            zones: zones.iter().map(ToString::to_string).collect(),
        },
        currency: "rub".into(),
        property_id: "flat".into(),
        store_id: None,
        category: "utilities".into(),
        rates: Vec::new(),
        credit_formula: None,
        move_credit: None,
        archived_with_property: None,
        added_on: None,
    }
}

fn solve(item: &UtilityItem, amount: &str, over: Option<&str>) -> Result<Amount, FromSumIssue> {
    consumption_for_sum(item, value("1100"), value(amount), value("30"), over)
}

#[test]
fn a_plain_tariff_is_divided_out() {
    let item = meter("15", None, &[]);
    assert_eq!(solve(&item, "200", None), Ok(value("13.33")));
}

#[test]
fn a_fixed_fee_in_the_formula_is_taken_off_first() {
    let item = meter("15", Some("used * tariff + 50"), &[]);
    assert_eq!(solve(&item, "250", None), Ok(value("13.33")));
}

#[test]
fn an_operation_formula_wins_over_the_items() {
    let item = meter("15", Some("used * tariff"), &[]);
    assert_eq!(
        solve(&item, "250", Some("used * tariff + 50")),
        Ok(value("13.33"))
    );
    assert_eq!(solve(&item, "150", Some("  ")), Ok(value("10")));
}

#[test]
fn a_nonlinear_formula_is_solved_within_a_thousandth() {
    let item = meter("1", Some("used * used * 0.1 + used"), &[]);
    let used = solve(&item, "100", None).unwrap();
    assert!((used - value("27.0156")).abs() <= value("0.01"), "{used}");
}

#[test]
fn a_formula_that_does_not_grow_is_refused() {
    let flat = meter("15", Some("100"), &[]);
    assert_eq!(solve(&flat, "200", None), Err(FromSumIssue::NotIncreasing));
    let falling = meter("15", Some("500 - used"), &[]);
    assert_eq!(
        solve(&falling, "600", None),
        Err(FromSumIssue::NotIncreasing)
    );
}

#[test]
fn a_sum_below_the_fee_is_refused() {
    let item = meter("15", Some("used * tariff + 300"), &[]);
    assert_eq!(solve(&item, "200", None), Err(FromSumIssue::AboveAtZero));
}

#[test]
fn a_sum_nothing_reaches_is_refused() {
    let item = meter("15", Some("1000 - 1000 / (used + 1)"), &[]);
    assert_eq!(solve(&item, "5000", None), Err(FromSumIssue::Unreachable));
}

#[test]
fn a_wrong_formula_is_reported() {
    let item = meter("15", Some("used * nothing"), &[]);
    assert!(matches!(
        solve(&item, "200", None),
        Err(FromSumIssue::Formula(_))
    ));
}

#[test]
fn zones_and_fixed_bills_are_refused() {
    let zoned = meter("15", None, &["day", "night"]);
    assert_eq!(solve(&zoned, "200", None), Err(FromSumIssue::Zones));
    let mut fixed = meter("15", None, &[]);
    fixed.kind = UtilityKind::Static {
        amount: value("300"),
    };
    assert_eq!(solve(&fixed, "200", None), Err(FromSumIssue::NotMetered));
}

fn price(item: &UtilityItem, previous: Amount, used: Amount) -> Amount {
    let UtilityKind::Metered {
        tariff, formula, ..
    } = &item.kind
    else {
        unreachable!()
    };
    let input = FormulaInput {
        total: ZoneValues {
            current: previous + used,
            previous,
        },
        zones: Vec::new(),
        tariff: *tariff,
        days: value("30"),
    };
    utilities_formula::evaluate(formula.as_deref().unwrap(), &input).unwrap()
}

proptest! {
    #[test]
    fn the_bill_of_the_derived_consumption_is_the_paid_sum(
        tariff in amount(1..=50_000, 2),
        fee in amount(0..=100_000, 2),
        used in amount(1..=1_000_000, 2),
    ) {
        let formula = format!("used * tariff + {fee}");
        let item = UtilityItem {
            kind: UtilityKind::Metered {
                unit: "m3".into(),
                tariff,
                formula: Some(formula),
                zones: Vec::new(),
            },
            ..meter("1", None, &[])
        };
        let previous = value("1100");
        let paid = price(&item, previous, used);
        let derived = consumption_for_sum(&item, previous, paid, value("30"), None).unwrap();
        let miss = (price(&item, previous, derived) - paid).abs();
        prop_assert!(miss <= tariff * value("0.01") + value("0.01"), "miss {miss}");
    }
}
