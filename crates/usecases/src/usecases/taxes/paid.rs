//! `get_taxes_paid` (receipt-tax-cashback M3, D15): the taxes of the purchase receipts and the tagged tax payments
//! («Налоги и взносы») of a period, valued at each operation's day. The grouping is `kopek-reports::taxes::paid`;
//! this only lists the lines of the vault. The tax withheld from an income (M4) is a line too, in the income's
//! asset; the tax board (НПД/УСН) does not read it (owner question Q3, proposal accepted: the board keeps the net).

use chrono::NaiveDate;

use kopek_base::error::{Error, Result};
use kopek_model::{PaymentTx, TopupTx, Transaction};
use kopek_money::interest::calendar_of;
use kopek_reports::taxes::paid::{PaidTaxKind, PaidTaxLine, TaxesPaidReport, taxes_paid};

use crate::service::Session;

fn parse_day(raw: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d")
        .map_err(|_| Error::InvalidInput(format!("a date must look like YYYY-MM-DD: {raw}")))
}

/// Every tax line the vault knows, in the currency it was paid in: the purchase taxes of a payment (the receipt's
/// currency when it has a receipt, else the paid asset) and a tagged tax payment as one line.
fn paid_lines(vault: &Session) -> Vec<PaidTaxLine> {
    let mut lines = Vec::new();
    for tx in &vault.doc.transactions {
        match tx {
            Transaction::Payment(payment) => payment_lines(payment, &mut lines),
            Transaction::Topup(topup) => withheld_line(topup, &mut lines),
            _ => {}
        }
    }
    lines
}

/// The purchase taxes of a payment (the receipt's currency when it has a receipt, else the paid asset) and a
/// tagged tax payment as one line.
fn payment_lines(payment: &PaymentTx, lines: &mut Vec<PaidTaxLine>) {
    let Some(tax) = payment.meta.tax.as_ref() else {
        return;
    };
    let operation_id = payment.meta.id.clone();
    let timestamp = payment.meta.timestamp.clone();
    let currency = payment.meta.receipt.as_ref().map_or_else(
        || payment.asset.symbol.to_lowercase(),
        |receipt| receipt.currency.trim().to_lowercase(),
    );
    for purchase in &tax.purchase {
        lines.push(PaidTaxLine {
            operation_id: operation_id.clone(),
            timestamp: timestamp.clone(),
            kind: purchase.kind.into(),
            label: purchase.label.clone(),
            amount: purchase.amount,
            currency: currency.clone(),
        });
    }
    if tax.payment.is_some() {
        lines.push(PaidTaxLine {
            operation_id,
            timestamp,
            kind: PaidTaxKind::Payment,
            label: String::new(),
            amount: payment.amount,
            currency: payment.asset.symbol.to_lowercase(),
        });
    }
}

/// The tax an income had withheld, in the income's asset. Nothing withheld, no line.
fn withheld_line(topup: &TopupTx, lines: &mut Vec<PaidTaxLine>) {
    let Some(withheld) = topup
        .meta
        .tax
        .as_ref()
        .and_then(|tax| tax.withheld.as_ref())
        .filter(|withheld| withheld.amount.is_positive())
    else {
        return;
    };
    lines.push(PaidTaxLine {
        operation_id: topup.meta.id.clone(),
        timestamp: topup.meta.timestamp.clone(),
        kind: withheld.kind.into(),
        label: String::new(),
        amount: withheld.amount,
        currency: topup.asset.symbol.to_lowercase(),
    });
}

/// `get_taxes_paid`: `from..=to` (`YYYY-MM-DD`), in `currency` (default: the vault's base currency).
pub fn get_taxes_paid(
    vault: &Session,
    from: &str,
    to: &str,
    currency: Option<&str>,
) -> Result<TaxesPaidReport> {
    let (from, to) = (parse_day(from)?, parse_day(to)?);
    if from > to {
        return Err(Error::InvalidInput(
            "the period ends before it starts".into(),
        ));
    }
    let books = vault.books();
    let target = currency
        .map(str::trim)
        .filter(|code| !code.is_empty())
        .map_or_else(|| books.base_and_fx().0.to_string(), str::to_lowercase);
    Ok(taxes_paid(
        &paid_lines(vault),
        books.rate_book(),
        &calendar_of(&vault.doc),
        from,
        to,
        &target,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::service::test_support::*;
    use crate::usecases::money::transactions::add_transaction;
    use kopek_model::{
        PurchaseTax, PurchaseTaxKind, StoreKind, TaxBasis, TaxPayment, TaxPaymentKind, TxTax,
    };

    fn purchase(vault: &mut Session, card: &str, day: &str, tax: TxTax) {
        let mut tx = payment(card, "36", "lunch");
        tx.meta_mut().timestamp = format!("{day}T10:00:00Z");
        tx.meta_mut().tax = Some(tax);
        add_transaction(vault, tx).unwrap();
    }

    fn line(kind: PurchaseTaxKind, raw: &str) -> PurchaseTax {
        PurchaseTax {
            kind,
            label: String::new(),
            percent: None,
            amount: amount(raw),
            basis: TaxBasis::Included,
        }
    }

    #[test]
    fn taxes_paid_counts_purchase_taxes_service_charge_and_tagged_payments() {
        let (_dir, mut vault) = empty_vault();
        let card = store(&mut vault, "Card", StoreKind::Bank, None);
        add_transaction(&mut vault, income(&card, "1000", "top up")).unwrap();
        purchase(
            &mut vault,
            &card,
            "2026-11-10",
            TxTax {
                purchase: vec![
                    line(PurchaseTaxKind::Vat, "2"),
                    line(PurchaseTaxKind::ServiceCharge, "3"),
                ],
                ..TxTax::default()
            },
        );
        purchase(
            &mut vault,
            &card,
            "2026-11-15",
            TxTax {
                payment: Some(TaxPayment {
                    kind: TaxPaymentKind::Npd,
                    year: 2026,
                    part: Some(10),
                }),
                ..TxTax::default()
            },
        );
        purchase(
            &mut vault,
            &card,
            "2026-10-10",
            TxTax {
                purchase: vec![line(PurchaseTaxKind::Vat, "9")],
                ..TxTax::default()
            },
        );
        let report = get_taxes_paid(&vault, "2026-11-01", "2026-11-30", Some("USD")).unwrap();
        assert_eq!(report.currency, "usd");
        assert_eq!(
            report.total,
            amount("41"),
            "2 VAT + 3 service charge + 36 tagged payment"
        );
        assert_eq!(report.rows.len(), 3);
        assert!(
            report
                .rows
                .iter()
                .any(|row| row.in_total && row.amount == amount("3"))
        );
        assert_eq!(report.by_month.len(), 1);
    }

    #[test]
    fn taxes_paid_refuses_a_bad_or_reversed_period() {
        let (_dir, vault) = empty_vault();
        assert!(get_taxes_paid(&vault, "nope", "2026-11-30", None).is_err());
        assert!(get_taxes_paid(&vault, "2026-12-01", "2026-11-30", None).is_err());
    }

    #[test]
    fn taxes_paid_uses_the_receipt_currency_for_the_purchase_taxes() {
        let (_dir, mut vault) = empty_vault();
        let card = store(&mut vault, "Card", StoreKind::Bank, None);
        add_transaction(&mut vault, income(&card, "1000", "top up")).unwrap();
        let mut tx = payment(&card, "36", "lunch");
        tx.meta_mut().timestamp = "2026-11-10T10:00:00Z".into();
        tx.meta_mut().receipt = Some(kopek_model::ReceiptAmount {
            amount: amount("1200"),
            currency: "thb".into(),
            estimated: false,
        });
        tx.meta_mut().tax = Some(TxTax {
            purchase: vec![line(PurchaseTaxKind::Vat, "84")],
            ..TxTax::default()
        });
        add_transaction(&mut vault, tx).unwrap();
        let report = get_taxes_paid(&vault, "2026-11-01", "2026-11-30", Some("thb")).unwrap();
        assert_eq!(report.total, amount("84"));
    }
}
