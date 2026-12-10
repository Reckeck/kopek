//! The taxes a purchase receipt shows (receipt-tax-cashback, D13/D14): percent → amount for a tax inside the price
//! and for taxes added on top, and the rule that the lines fit the total (V18). Pure: the lines are an annotation
//! of the payment, the paid amount and the category never change.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_model::{PurchaseTax, TaxBasis, Transaction};

const PERCENT: u32 = 100;
/// A receipt hardly has more tax lines than this; a longer list is a broken input.
const MAX_LINES: usize = 8;
const MAX_LABEL_CHARS: usize = 60;

/// One percent the user typed, with where it sits against the price.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PercentLine {
    pub percent: Amount,
    pub basis: TaxBasis,
}

/// The amount of every line of `lines` for a receipt of `total` (what was paid, taxes on top included), rounded
/// to `places`. `included`: `total × p / (100 + p)`. `on_top`: the pre-tax subtotal is `total / (1 + Σ p / 100)` and
/// the amount `subtotal × p / 100` (additive, not compounding). `None` when the arithmetic overflows.
pub fn amounts_from_percents(
    total: Amount,
    lines: &[PercentLine],
    places: u32,
) -> Option<Vec<Amount>> {
    let hundred = Amount::from(PERCENT);
    let on_top_sum = lines
        .iter()
        .filter(|line| line.basis == TaxBasis::OnTop)
        .try_fold(Amount::ZERO, |sum, line| sum.checked_add(line.percent))?;
    let subtotal = total
        .checked_mul(hundred)?
        .checked_div(hundred.checked_add(on_top_sum)?)?;
    lines
        .iter()
        .map(|line| {
            let amount = match line.basis {
                TaxBasis::Included => total
                    .checked_mul(line.percent)?
                    .checked_div(hundred.checked_add(line.percent)?)?,
                TaxBasis::OnTop => subtotal.checked_mul(line.percent)?.checked_div(hundred)?,
            };
            Some(amount.round(places))
        })
        .collect()
}

/// V18: the tax lines of a purchase sit on a payment, are not negative, fit the receipt total (the receipt amount
/// when there is one, else the paid amount) and carry a short label.
pub fn check_purchase_tax(tx: &Transaction) -> Result<()> {
    let Some(tax) = tx
        .meta()
        .tax
        .as_ref()
        .filter(|tax| !tax.purchase.is_empty())
    else {
        return Ok(());
    };
    let Transaction::Payment(payment) = tx else {
        return Err(invalid("taxes of a receipt are for a payment only"));
    };
    if tax.purchase.len() > MAX_LINES {
        return Err(invalid("too many tax lines on one receipt"));
    }
    for line in &tax.purchase {
        check_line(line)?;
    }
    let total = payment
        .meta
        .receipt
        .as_ref()
        .map_or(payment.amount, |receipt| receipt.amount);
    let sum = tax
        .purchase
        .iter()
        .try_fold(Amount::ZERO, |sum, line| sum.checked_add(line.amount))
        .ok_or_else(|| invalid("the taxes of the receipt are out of range"))?;
    if sum > total {
        return Err(invalid("the taxes are more than the receipt total"));
    }
    Ok(())
}

fn check_line(line: &PurchaseTax) -> Result<()> {
    if line.amount.is_negative() {
        return Err(invalid("a tax amount must not be negative"));
    }
    if line.percent.is_some_and(|percent| percent.is_negative()) {
        return Err(invalid("a tax percent must not be negative"));
    }
    if line.label.chars().count() > MAX_LABEL_CHARS {
        return Err(invalid("a tax label is too long"));
    }
    Ok(())
}

fn invalid(text: &str) -> Error {
    Error::InvalidInput(text.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{
        AssetRef, KindDetails, PaymentTx, PriceStamp, PurchaseTaxKind, ReceiptAmount, TxMeta, TxTax,
    };

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn line(raw: &str, basis: TaxBasis) -> PercentLine {
        PercentLine {
            percent: amount(raw),
            basis,
        }
    }

    fn compute(total: &str, lines: &[PercentLine]) -> Vec<Amount> {
        amounts_from_percents(amount(total), lines, 2).unwrap()
    }

    #[test]
    fn purchase_tax_included_percent_is_a_share_of_the_total() {
        assert_eq!(
            compute("107", &[line("7", TaxBasis::Included)]),
            vec![amount("7")]
        );
        assert_eq!(
            compute("36", &[line("7", TaxBasis::Included)]),
            vec![amount("2.36")]
        );
    }

    #[test]
    fn purchase_tax_on_top_percent_is_a_share_of_the_pre_tax_subtotal() {
        assert_eq!(
            compute("110", &[line("10", TaxBasis::OnTop)]),
            vec![amount("10")]
        );
    }

    #[test]
    fn purchase_tax_two_on_top_taxes_add_up_and_do_not_compound() {
        let lines = [line("10", TaxBasis::OnTop), line("7", TaxBasis::OnTop)];
        let amounts = compute("117", &lines);
        assert_eq!(amounts, vec![amount("10"), amount("7")]);
    }

    #[test]
    fn purchase_tax_an_included_and_an_on_top_tax_mix() {
        let lines = [line("7", TaxBasis::Included), line("10", TaxBasis::OnTop)];
        let amounts = compute("120", &lines);
        assert_eq!(amounts[0], amount("7.85"));
        assert_eq!(amounts[1], amount("10.91"));
    }

    #[test]
    fn purchase_tax_rounds_to_the_asset_places() {
        let lines = [line("7", TaxBasis::Included)];
        let amounts = amounts_from_percents(amount("36"), &lines, 0).unwrap();
        assert_eq!(amounts, vec![amount("2")]);
        let precise = amounts_from_percents(amount("36"), &lines, 8).unwrap();
        assert_eq!(precise, vec![amount("2.35514019")]);
    }

    #[test]
    fn purchase_tax_zero_percent_is_zero() {
        assert_eq!(
            compute("36", &[line("0", TaxBasis::Included)]),
            vec![Amount::ZERO]
        );
    }

    fn payment(paid: &str, receipt: Option<&str>, lines: Vec<PurchaseTax>) -> Transaction {
        let mut meta = TxMeta::new("lunch");
        meta.receipt = receipt.map(|raw| ReceiptAmount {
            amount: amount(raw),
            currency: "thb".into(),
            estimated: false,
        });
        meta.tax = Some(TxTax {
            purchase: lines,
            ..TxTax::default()
        });
        Transaction::Payment(PaymentTx {
            meta,
            store_id: "card".into(),
            asset: AssetRef::fiat("USD", "US dollar"),
            amount: amount(paid),
            fee: None,
            to: None,
            details: KindDetails::default(),
            price: PriceStamp::default(),
        })
    }

    fn tax(raw: &str) -> PurchaseTax {
        PurchaseTax {
            kind: PurchaseTaxKind::Vat,
            label: "VAT".into(),
            percent: None,
            amount: amount(raw),
            basis: TaxBasis::Included,
        }
    }

    #[test]
    fn purchase_tax_check_accepts_lines_that_fit_the_total() {
        assert!(check_purchase_tax(&payment("36", None, vec![tax("2"), tax("34")])).is_ok());
        assert!(check_purchase_tax(&payment("36", None, vec![])).is_ok());
    }

    #[test]
    fn purchase_tax_check_refuses_a_sum_over_the_total() {
        assert!(check_purchase_tax(&payment("36", None, vec![tax("20"), tax("17")])).is_err());
    }

    #[test]
    fn purchase_tax_check_measures_against_the_receipt_amount_when_there_is_one() {
        assert!(check_purchase_tax(&payment("36", Some("1200"), vec![tax("84")])).is_ok());
        assert!(check_purchase_tax(&payment("36", Some("50"), vec![tax("84")])).is_err());
    }

    #[test]
    fn purchase_tax_check_refuses_a_negative_amount_percent_and_a_long_label() {
        assert!(check_purchase_tax(&payment("36", None, vec![tax("-1")])).is_err());
        let mut negative = tax("1");
        negative.percent = Some(amount("-3"));
        assert!(check_purchase_tax(&payment("36", None, vec![negative])).is_err());
        let mut long = tax("1");
        long.label = "x".repeat(MAX_LABEL_CHARS + 1);
        assert!(check_purchase_tax(&payment("36", None, vec![long])).is_err());
    }

    #[test]
    fn purchase_tax_check_refuses_a_non_payment() {
        let mut income = kopek_testkit::builders::topup("card", "10");
        income.meta_mut().tax = Some(TxTax {
            purchase: vec![tax("1")],
            ..TxTax::default()
        });
        assert!(check_purchase_tax(&income).is_err());
    }
}
