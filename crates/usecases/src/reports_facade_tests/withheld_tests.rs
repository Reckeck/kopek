//! The income reports show the tax withheld beside the net (receipt-tax-cashback M4, D17): the budget math keeps
//! reading the net, `withheld` is the line «до налога» is made of.

use kopek_model::{StoreKind, TxTax, Withheld, WithheldKind};
use kopek_reports::overview::{ReportFilter, cashflow_report, report_ctx};

use crate::model::transaction::Transaction;
use crate::service::Session;
use crate::service::test_support::*;
use crate::time::unix_secs;
use crate::usecases::money::transactions::add_transaction;

const NOW: &str = "2026-06-15T12:00:00Z";

fn salary(card: &str, net: &str, withheld: Option<&str>) -> Transaction {
    let mut tx = income(card, net, "salary");
    at(&mut tx, "2026-03-01T10:00:00Z");
    tx.meta_mut().tax = withheld.map(|raw| TxTax {
        withheld: Some(Withheld {
            amount: amount(raw),
            kind: WithheldKind::IncomeTax,
            rate: None,
        }),
        ..TxTax::default()
    });
    tx
}

fn vault_with_salary(net: &str, withheld: Option<&str>) -> (tempfile::TempDir, Session) {
    let (dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    quote_usd(&mut vault);
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, salary(&card, net, withheld)).unwrap();
    (dir, vault)
}

#[test]
fn withheld_month_summary_reads_the_net_and_lists_the_tax() {
    let (_dir, vault) = vault_with_salary("87000", Some("13000"));
    let summary =
        crate::usecases::planning::budget::month_summary(&vault.books(), "2026-03", "UTC").unwrap();
    assert_eq!(summary.income, amount("87000"));
    assert_eq!(summary.withheld, amount("13000"));
    assert_eq!(summary.savings_fact, amount("87000"), "budget math: net");
}

#[test]
fn withheld_cashflow_row_and_total_carry_the_tax_beside_the_net() {
    let (_dir, vault) = vault_with_salary("87000", Some("13000"));
    let books = vault.books();
    let filter = ReportFilter {
        from: Some("2026-03".into()),
        to: Some("2026-03".into()),
        ..ReportFilter::default()
    };
    let ctx = report_ctx(&books, &filter, unix_secs(NOW).unwrap(), "UTC").unwrap();
    let report = cashflow_report(&books, &ctx);
    assert_eq!(report.rows[0].income, amount("87000"));
    assert_eq!(report.rows[0].withheld, amount("13000"));
    assert_eq!(report.total.withheld, amount("13000"));
    assert_eq!(report.total.net, amount("87000"));
}

#[test]
fn withheld_is_zero_when_no_income_has_a_tax() {
    let (_dir, vault) = vault_with_salary("500", None);
    let summary =
        crate::usecases::planning::budget::month_summary(&vault.books(), "2026-03", "UTC").unwrap();
    assert_eq!(summary.withheld, kopek_base::Amount::ZERO);
}
