//! The conversion report and the foreign-spend setting (card-fx D4, D8): the totals are the sums of the operations'
//! costs, an estimate and an operation without a rate are counted apart and stay out of the loss.

use crate::ipc_contract::{ConversionReportInput, SetForeignSpendInput};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::conversion::{
    get_conversion_report, get_payment_cost, set_foreign_spend,
};
use kopek_model::{ForeignSpend, FxPoint, ReceiptAmount, StoreKind, Transaction};
use kopek_reports::conversion::ConversionStatus;

fn buy(vault: &mut Session, card: &str, paid: &str, price: &str, currency: &str, estimated: bool) {
    let mut tx = payment(card, paid, "lunch");
    tx.meta_mut().timestamp = "2026-12-01T12:00:00Z".into();
    tx.meta_mut().receipt = Some(ReceiptAmount {
        amount: amount(price),
        currency: currency.into(),
        estimated,
    });
    vault.doc.transactions.push(tx);
}

fn rate(vault: &mut Session, currency: &str, per_usd: &str) {
    vault.doc.fx_cache.push(FxPoint {
        currency: currency.into(),
        per_usd: amount(per_usd),
        ts: "2026-12-01T00:00:00Z".into(),
        source: "test".into(),
    });
}

fn total(values: impl Iterator<Item = kopek_base::Amount>) -> kopek_base::Amount {
    values.fold(kopek_base::Amount::ZERO, |sum, value| sum + value)
}

fn input(store_id: Option<&str>) -> ConversionReportInput {
    ConversionReportInput {
        from: "2026-12-01".into(),
        to: "2026-12-31".into(),
        store_id: store_id.map(str::to_string),
    }
}

fn card_vault() -> (tempfile::TempDir, Session, String) {
    let (dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    rate(&mut vault, "thb", "33.3");
    rate(&mut vault, "eur", "0.9");
    (dir, vault, card)
}

#[test]
fn report_totals_equal_the_sum_of_the_operations_costs() {
    let (_dir, mut vault, card) = card_vault();
    buy(&mut vault, &card, "36.80", "1200", "thb", false);
    buy(&mut vault, &card, "10.00", "300", "thb", false);
    buy(&mut vault, &card, "20.00", "18", "eur", false);
    let report = get_conversion_report(&vault, &input(None)).unwrap();
    assert_eq!(report.operations.len(), 3);
    assert!(
        report
            .operations
            .iter()
            .all(|op| op.status == ConversionStatus::Measured)
    );
    for currency in &report.currencies {
        let rows = report
            .operations
            .iter()
            .filter(|op| op.price_currency == currency.currency);
        assert_eq!(
            currency.loss,
            total(rows.clone().map(|op| op.loss.unwrap()))
        );
        assert_eq!(currency.spent, total(rows.map(|op| op.price)));
    }
    let base_sum = total(report.operations.iter().map(|op| op.loss_base.unwrap()));
    assert_eq!(report.total.loss, base_sum);
    assert_eq!(report.total.measured, 3);
    assert_eq!(report.by_account.len(), 1);
    assert_eq!(report.by_account[0].loss, report.total.loss);
    let dearest = report.operations[0].loss_base.unwrap();
    assert!(
        report
            .operations
            .iter()
            .all(|op| op.loss_base.unwrap() <= dearest)
    );
}

#[test]
fn estimates_and_rate_less_operations_are_counted_apart_and_stay_out_of_the_loss() {
    let (_dir, mut vault, card) = card_vault();
    buy(&mut vault, &card, "36.80", "1200", "thb", false);
    buy(&mut vault, &card, "36.80", "1200", "thb", true);
    buy(&mut vault, &card, "30.00", "1000", "xyz", false);
    let report = get_conversion_report(&vault, &input(None)).unwrap();
    assert_eq!(report.total.measured, 1);
    assert_eq!(report.total.estimated, 1);
    assert_eq!(report.total.no_rate, 1);
    let measured: Vec<_> = report
        .operations
        .iter()
        .filter(|op| op.status == ConversionStatus::Measured)
        .collect();
    assert_eq!(measured.len(), 1);
    assert_eq!(report.total.loss, measured[0].loss_base.unwrap());
    let thb = report
        .currencies
        .iter()
        .find(|row| row.currency == "thb")
        .unwrap();
    assert_eq!(
        thb.spent,
        amount("2400"),
        "the price of an estimate is still money spent"
    );
    assert_eq!(thb.measured_spent, amount("1200"));
    assert_eq!((thb.estimated, thb.no_rate), (1, 0));
    let xyz = report
        .currencies
        .iter()
        .find(|row| row.currency == "xyz")
        .unwrap();
    assert_eq!((xyz.no_rate, xyz.loss), (1, kopek_base::Amount::ZERO));
    assert!(report.operations.iter().skip(1).all(|op| op.loss.is_none()));
    assert_eq!(report.operations[0].status, ConversionStatus::Measured);
}

#[test]
fn the_report_keeps_to_the_period_and_the_account() {
    let (_dir, mut vault, card) = card_vault();
    let other = store(&mut vault, "Other", StoreKind::Bank, None);
    buy(&mut vault, &card, "36.80", "1200", "thb", false);
    buy(&mut vault, &other, "36.80", "1200", "thb", false);
    let mut old = payment(&card, "36.80", "old");
    old.meta_mut().timestamp = "2026-11-01T12:00:00Z".into();
    if let Transaction::Payment(inner) = &mut old {
        inner.meta.receipt = vault.doc.transactions[0].meta().receipt.clone();
    }
    vault.doc.transactions.push(old);
    assert_eq!(
        get_conversion_report(&vault, &input(None))
            .unwrap()
            .operations
            .len(),
        2
    );
    let one = get_conversion_report(&vault, &input(Some(&card))).unwrap();
    assert_eq!(one.operations.len(), 1);
    assert!(get_conversion_report(&vault, &input(Some("nobody"))).is_err());
    let mut reversed = input(None);
    reversed.from = "2026-12-31".into();
    reversed.to = "2026-12-01".into();
    assert!(get_conversion_report(&vault, &reversed).is_err());
}

#[test]
fn foreign_spend_is_set_normalized_refused_on_cash_and_removed() {
    let (_dir, mut vault, card) = card_vault();
    let setting = ForeignSpend {
        currency: Some(" THB ".into()),
        fee_percent: Some(amount("1.5")),
    };
    let saved = set_foreign_spend(
        &mut vault,
        SetForeignSpendInput {
            store_id: card.clone(),
            setting: Some(setting),
        },
    )
    .unwrap();
    assert_eq!(
        saved.foreign_spend.unwrap().currency.as_deref(),
        Some("thb")
    );
    let cash = store(&mut vault, "Wallet", StoreKind::Cash, None);
    let refused = set_foreign_spend(
        &mut vault,
        SetForeignSpendInput {
            store_id: cash,
            setting: Some(ForeignSpend {
                currency: None,
                fee_percent: None,
            }),
        },
    );
    assert!(refused.is_err());
    let bad_fee = set_foreign_spend(
        &mut vault,
        SetForeignSpendInput {
            store_id: card.clone(),
            setting: Some(ForeignSpend {
                currency: None,
                fee_percent: Some(amount("101")),
            }),
        },
    );
    assert!(bad_fee.is_err());
    let cleared = set_foreign_spend(
        &mut vault,
        SetForeignSpendInput {
            store_id: card,
            setting: None,
        },
    )
    .unwrap();
    assert_eq!(cleared.foreign_spend, None);
    assert!(
        set_foreign_spend(
            &mut vault,
            SetForeignSpendInput {
                store_id: "nobody".into(),
                setting: None
            }
        )
        .is_err()
    );
}

fn cashback_for(vault: &mut Session, card: &str, purchase_id: &str, raw: &str) {
    let mut income = income(card, raw, "cashback");
    income.meta_mut().cashback_for = Some(purchase_id.into());
    income.meta_mut().timestamp = "2026-12-02T12:00:00Z".into();
    vault.doc.transactions.push(income);
}

#[test]
fn an_estimated_operations_cashback_is_reported_apart_and_the_measured_totals_stay() {
    let (_dir, mut vault, card) = card_vault();
    buy(&mut vault, &card, "36.80", "1200", "thb", false);
    buy(&mut vault, &card, "36.80", "1200", "thb", true);
    let before = get_conversion_report(&vault, &input(None)).unwrap();
    let estimated_id = vault.doc.transactions[1].meta().id.clone();
    cashback_for(&mut vault, &card, &estimated_id, "0.74");
    let after = get_conversion_report(&vault, &input(None)).unwrap();
    assert_eq!(after.total.loss, before.total.loss);
    assert_eq!(after.total.cashback, before.total.cashback);
    assert_eq!(after.total.net_loss, before.total.net_loss);
    assert_eq!(before.total.cashback_apart, kopek_base::Amount::ZERO);
    assert!(after.total.cashback_apart.is_positive());
    assert_eq!(
        after.by_account[0].cashback_apart,
        after.total.cashback_apart
    );
    let thb = &after.currencies[0];
    assert_eq!(thb.cashback, before.currencies[0].cashback);
    assert!(thb.cashback_apart.is_positive());
    let row = after
        .operations
        .iter()
        .find(|op| op.status == ConversionStatus::Estimated)
        .unwrap();
    assert_eq!(row.cashback_apart, Some(thb.cashback_apart));
    assert_eq!(row.cashback, None);
}

#[test]
fn get_payment_cost_costs_one_payment_and_distinguishes_none_from_missing() {
    let (_dir, mut vault, card) = card_vault();
    buy(&mut vault, &card, "36.80", "1200", "thb", false);
    let plain = payment(&card, "5", "tea");
    let plain_id = plain.meta().id.clone();
    vault.doc.transactions.push(plain);
    let id = vault.doc.transactions[0].meta().id.clone();
    let cost = get_payment_cost(&vault, &id).unwrap().unwrap();
    assert_eq!(cost.charged, amount("36.80"));
    assert!(cost.loss.is_some());
    assert!(get_payment_cost(&vault, &plain_id).unwrap().is_none());
    assert!(get_payment_cost(&vault, "nobody").is_err());
}

fn measured_in_december(vault: &Session) -> usize {
    get_conversion_report(vault, &input(None))
        .unwrap()
        .operations
        .len()
}

fn buy_at(vault: &mut Session, card: &str, timestamp: &str) {
    buy(vault, card, "36.80", "1200", "thb", false);
    if let Some(tx) = vault.doc.transactions.last_mut() {
        tx.meta_mut().timestamp = timestamp.into();
    }
}

#[test]
fn the_period_is_cut_at_the_vault_zones_midnight_east_of_utc() {
    let (_dir, mut vault, card) = card_vault();
    vault.doc.settings.schedule_timezone = Some("Asia/Bangkok".into());
    buy_at(&mut vault, &card, "2026-11-30T17:30:00Z");
    buy_at(&mut vault, &card, "2026-11-30T16:30:00Z");
    buy_at(&mut vault, &card, "2026-12-31T16:30:00Z");
    assert_eq!(
        measured_in_december(&vault),
        2,
        "00:30 on Dec 1 and 23:30 on Dec 31 local count, 23:30 on Nov 30 local does not"
    );
}

#[test]
fn a_utc_vault_cuts_the_period_at_the_utc_day() {
    let (_dir, mut vault, card) = card_vault();
    buy_at(&mut vault, &card, "2026-11-30T17:30:00Z");
    buy_at(&mut vault, &card, "2026-12-31T17:30:00Z");
    assert_eq!(measured_in_december(&vault), 1);
}

#[test]
fn the_period_is_cut_at_the_local_midnight_west_of_utc() {
    let (_dir, mut vault, card) = card_vault();
    vault.doc.settings.schedule_timezone = Some("America/New_York".into());
    buy_at(&mut vault, &card, "2026-12-01T03:30:00Z");
    buy_at(&mut vault, &card, "2026-12-15T03:30:00Z");
    assert_eq!(
        measured_in_december(&vault),
        1,
        "22:30 on Nov 30 local is November, Dec 14 local is December"
    );
}
