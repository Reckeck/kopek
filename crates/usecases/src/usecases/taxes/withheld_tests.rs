//! The tax withheld from an income (receipt-tax-cashback M4) in the taxes area: the «taxes paid» report counts it
//! on its own lines; the tax board (НПД/УСН) keeps reading the net, whatever was withheld (owner question Q3,
//! proposal accepted — the one place that says so is `usecases/taxes/board.rs::activity_income`).

use chrono::NaiveDate;

use crate::ipc_contract::UpdateTaxSettingsInput;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::money::transactions::add_transaction;
use crate::usecases::taxes::board::get_tax_board;
use crate::usecases::taxes::business::set_store_business;
use crate::usecases::taxes::paid::get_taxes_paid;
use crate::usecases::taxes::settings::update_tax_settings;
use kopek_model::{IncomeKind, StoreKind, TaxRegime, Transaction, TxTax, Withheld, WithheldKind};
use kopek_reports::taxes::paid::PaidTaxKind;

fn rub_income(
    store: &str,
    net: &str,
    stamp: &str,
    withheld: Option<(&str, WithheldKind)>,
) -> Transaction {
    let mut tx = income(store, net, "salary");
    at(&mut tx, &format!("{stamp}T10:00:00Z"));
    if let Transaction::Topup(inner) = &mut tx {
        inner.asset.symbol = "RUB".into();
        inner.meta.tax = Some(TxTax {
            income_kind: Some(IncomeKind::Activity),
            withheld: withheld.map(|(raw, kind)| Withheld {
                amount: amount(raw),
                kind,
                rate: None,
            }),
            ..TxTax::default()
        });
    }
    tx
}

fn board_vault(withheld: Option<(&str, WithheldKind)>) -> (tempfile::TempDir, Session, NaiveDate) {
    let (dir, mut vault) = empty_vault();
    let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
    update_tax_settings(
        &mut vault,
        UpdateTaxSettingsInput {
            enabled: Some(true),
            regime: Some(TaxRegime::UsnIncome),
            ..Default::default()
        },
        today,
    )
    .unwrap();
    let business = store(&mut vault, "Business", StoreKind::Bank, None);
    set_store_business(&mut vault, &business, true).unwrap();
    add_transaction(
        &mut vault,
        rub_income(&business, "870000", "2026-05-10", withheld),
    )
    .unwrap();
    (dir, vault, today)
}

#[test]
fn tax_board_numbers_do_not_change_when_an_income_has_a_withheld_tax() {
    let (_plain_dir, plain, today) = board_vault(None);
    let (_taxed_dir, taxed, _) = board_vault(Some(("130000", WithheldKind::IncomeTax)));
    let without = get_tax_board(&plain, None, today).usn_income.unwrap();
    let with = get_tax_board(&taxed, None, today).usn_income.unwrap();
    assert_eq!(
        with.income,
        amount("870000"),
        "the board base stays the net"
    );
    assert_eq!(with.income, without.income);
    assert_eq!(with.tax, without.tax);
    assert_eq!(with.left, without.left);
}

#[test]
fn taxes_paid_counts_the_withheld_income_and_dividend_tax_on_their_own_lines() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(
        &mut vault,
        rub_income(
            &card,
            "87000",
            "2026-11-05",
            Some(("13000", WithheldKind::IncomeTax)),
        ),
    )
    .unwrap();
    let mut dividend = rub_income(
        &card,
        "850",
        "2026-11-20",
        Some(("150", WithheldKind::DividendTax)),
    );
    dividend.meta_mut().categories = vec!["dividends".into()];
    add_transaction(&mut vault, dividend).unwrap();
    add_transaction(&mut vault, rub_income(&card, "500", "2026-11-21", None)).unwrap();
    let report = get_taxes_paid(&vault, "2026-11-01", "2026-11-30", Some("RUB")).unwrap();
    assert_eq!(report.total, amount("13150"));
    let kinds: Vec<PaidTaxKind> = report.rows.iter().map(|row| row.kind).collect();
    assert_eq!(
        kinds,
        vec![PaidTaxKind::IncomeTax, PaidTaxKind::DividendTax]
    );
    assert_eq!(report.rows[0].amount, amount("13000"));
    assert_eq!(report.rows[0].operations, 1);
}

#[test]
fn taxes_paid_skips_a_zero_withheld_amount() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(
        &mut vault,
        rub_income(
            &card,
            "87000",
            "2026-11-05",
            Some(("0", WithheldKind::IncomeTax)),
        ),
    )
    .unwrap();
    let report = get_taxes_paid(&vault, "2026-11-01", "2026-11-30", Some("RUB")).unwrap();
    assert!(report.rows.is_empty());
}
