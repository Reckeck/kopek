//! The tax withheld from an income (receipt-tax-cashback, module 4, D16): the arithmetic between gross, withheld,
//! net and the rate, and the rule that says where it may sit (V19). Pure: the booked amount is what arrived (net),
//! the withheld part is an annotation, gross and rate are derived and never stored.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_model::{CategoryGroup, Transaction, VaultDoc, Withheld};

use crate::worth::category_group;

const PERCENT: u32 = 100;
/// A rate is shown to this many places (`13.04 %` for 15 000 of 115 000).
const RATE_PLACES: u32 = 2;

/// The amount before the tax: what arrived plus what was withheld.
pub fn gross_of(net: Amount, withheld: Amount) -> Option<Amount> {
    net.checked_add(withheld)
}

/// The share of the gross the tax took, in whole percent; `None` when the gross is not positive.
pub fn rate_of(net: Amount, withheld: Amount) -> Option<Amount> {
    let gross = gross_of(net, withheld).filter(|gross| gross.is_positive())?;
    Some(
        withheld
            .checked_mul(Amount::from(PERCENT))?
            .checked_div(gross)?
            .round(RATE_PLACES),
    )
}

/// What was withheld when the user typed the gross: `gross − net`; `None` when the gross is below what arrived.
pub fn withheld_from_gross(gross: Amount, net: Amount) -> Option<Amount> {
    gross.checked_sub(net).filter(|rest| !rest.is_negative())
}

/// What was withheld when the user typed a percent of the gross and the net is known: `net × p / (100 − p)`,
/// rounded to `places`; `None` for a percent outside `0..100`.
pub fn withheld_from_rate(net: Amount, percent: Amount, places: u32) -> Option<Amount> {
    let hundred = Amount::from(PERCENT);
    if percent.is_negative() || percent >= hundred {
        return None;
    }
    Some(
        net.checked_mul(percent)?
            .checked_div(hundred.checked_sub(percent)?)?
            .round(places),
    )
}

/// The withheld part of an income, zero when none.
pub fn withheld_amount(tx: &Transaction) -> Amount {
    withheld_of(tx).map_or(Amount::ZERO, |withheld| withheld.amount)
}

/// The withheld tax of an income, if the operation has one.
pub fn withheld_of(tx: &Transaction) -> Option<&Withheld> {
    tx.meta().tax.as_ref()?.withheld.as_ref()
}

/// V19: a withheld tax sits on an income in an income category, is not negative and its percent is below 100.
pub fn check_withheld(doc: &VaultDoc, tx: &Transaction) -> Result<()> {
    let Some(withheld) = withheld_of(tx) else {
        return Ok(());
    };
    let is_income = matches!(tx, Transaction::Topup(_))
        && category_group(doc, tx) == Some(CategoryGroup::Income);
    if !is_income {
        return Err(invalid("a withheld tax is for an income only"));
    }
    if withheld.amount.is_negative() {
        return Err(invalid("the withheld tax must not be negative"));
    }
    let hundred = Amount::from(PERCENT);
    if withheld
        .rate
        .is_some_and(|rate| rate.is_negative() || rate >= hundred)
    {
        return Err(invalid("the tax rate must be between 0 and 100"));
    }
    Ok(())
}

fn invalid(text: &str) -> Error {
    Error::InvalidInput(text.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{AssetRef, KindDetails, PaymentTx, PriceStamp, TxMeta, TxTax, WithheldKind};
    use kopek_testkit::builders::topup;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    #[test]
    fn withheld_gross_is_net_plus_the_tax() {
        assert_eq!(
            gross_of(amount("87000"), amount("13000")),
            Some(amount("100000"))
        );
    }

    #[test]
    fn withheld_rate_is_the_share_of_the_gross() {
        assert_eq!(
            rate_of(amount("87000"), amount("13000")),
            Some(amount("13"))
        );
        assert_eq!(
            rate_of(amount("100000"), amount("15000")),
            Some(amount("13.04"))
        );
        assert_eq!(rate_of(Amount::ZERO, Amount::ZERO), None);
    }

    #[test]
    fn withheld_from_the_gross_follows_what_arrived() {
        assert_eq!(
            withheld_from_gross(amount("100000"), amount("87000")),
            Some(amount("13000"))
        );
        assert_eq!(withheld_from_gross(amount("80"), amount("87")), None);
    }

    #[test]
    fn withheld_from_a_rate_follows_what_arrived() {
        assert_eq!(
            withheld_from_rate(amount("87000"), amount("13"), 2),
            Some(amount("13000"))
        );
        assert_eq!(withheld_from_rate(amount("87"), amount("100"), 2), None);
        assert_eq!(withheld_from_rate(amount("87"), amount("-1"), 2), None);
    }

    fn doc() -> VaultDoc {
        VaultDoc {
            categories: kopek_model::default_categories(),
            ..VaultDoc::default()
        }
    }

    fn income_with(withheld: Option<Withheld>, category: &str) -> Transaction {
        let mut tx = topup("card", "87000");
        tx.meta_mut().categories = vec![category.into()];
        tx.meta_mut().tax = Some(TxTax {
            withheld,
            ..TxTax::default()
        });
        tx
    }

    fn tax(raw: &str) -> Withheld {
        Withheld {
            amount: amount(raw),
            kind: WithheldKind::IncomeTax,
            rate: None,
        }
    }

    #[test]
    fn withheld_check_accepts_an_income_in_an_income_category() {
        let tx = income_with(Some(tax("13000")), "salary");
        assert!(check_withheld(&doc(), &tx).is_ok());
        assert!(check_withheld(&doc(), &income_with(Some(tax("0")), "salary")).is_ok());
        assert!(check_withheld(&doc(), &income_with(None, "salary")).is_ok());
    }

    #[test]
    fn withheld_check_refuses_a_negative_amount_and_a_bad_rate() {
        let negative = income_with(Some(tax("-1")), "salary");
        assert!(check_withheld(&doc(), &negative).is_err());
        let mut line = tax("1");
        line.rate = Some(amount("100"));
        assert!(check_withheld(&doc(), &income_with(Some(line), "salary")).is_err());
    }

    #[test]
    fn withheld_check_refuses_a_non_income_category_and_a_payment() {
        let expense = income_with(Some(tax("1")), "groceries");
        assert!(check_withheld(&doc(), &expense).is_err());
        let mut meta = TxMeta::new("lunch");
        meta.categories = vec!["groceries".into()];
        meta.tax = Some(TxTax {
            withheld: Some(tax("1")),
            ..TxTax::default()
        });
        let payment = Transaction::Payment(PaymentTx {
            meta,
            store_id: "card".into(),
            asset: AssetRef::fiat("USD", "US dollar"),
            amount: amount("10"),
            fee: None,
            to: None,
            details: KindDetails::default(),
            price: PriceStamp::default(),
        });
        assert!(check_withheld(&doc(), &payment).is_err());
    }
}
