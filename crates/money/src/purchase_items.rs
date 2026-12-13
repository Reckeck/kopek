//! What was bought (purchase-items W1.1, W1.2): the rule of the price tags on a payment and what is left of the price
//! beside them. Pure: the lines are an annotation, the paid amount, the receipt and the budgets never read them.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_model::Transaction;

/// A receipt of a shop hardly has more lines; a longer list is a broken input.
pub const MAX_ITEMS: usize = 100;
/// The longest name of one line, in characters.
pub const MAX_TITLE_CHARS: usize = 200;

/// The price the lines are measured against: the receipt's amount when the payment carries one, else what was paid.
/// `None` for anything but a payment.
pub fn items_total(tx: &Transaction) -> Option<Amount> {
    let Transaction::Payment(payment) = tx else {
        return None;
    };
    Some(
        payment
            .meta
            .receipt
            .as_ref()
            .map_or(payment.amount, |receipt| receipt.amount),
    )
}

/// The sum of the lines; `None` on an overflow.
pub fn items_sum(tx: &Transaction) -> Option<Amount> {
    tx.meta()
        .items
        .iter()
        .try_fold(Amount::ZERO, |sum, line| sum.checked_add(line.price))
}

/// «Остальное»: the part of the price no line names; `None` without lines or off a payment.
pub fn items_rest(tx: &Transaction) -> Option<Amount> {
    if tx.meta().items.is_empty() {
        return None;
    }
    items_total(tx)?.checked_sub(items_sum(tx)?)
}

/// W1.2: lines sit on a payment only, at most [`MAX_ITEMS`], each with a positive price, a positive quantity when one is
/// given and a name of at most [`MAX_TITLE_CHARS`]; their sum is not above the price.
pub fn check_items(tx: &Transaction) -> Result<()> {
    let items = &tx.meta().items;
    if items.is_empty() {
        return Ok(());
    }
    let Some(total) = items_total(tx) else {
        return Err(invalid("what was bought is for an expense only"));
    };
    if items.len() > MAX_ITEMS {
        return Err(invalid("too many lines in one purchase"));
    }
    for line in items {
        if !line.price.is_positive() {
            return Err(invalid("the price of a line must be positive"));
        }
        if line
            .quantity
            .is_some_and(|quantity| !quantity.is_positive())
        {
            return Err(invalid("the quantity of a line must be positive"));
        }
        if line.title.trim().chars().count() > MAX_TITLE_CHARS {
            return Err(invalid("the name of a line is too long"));
        }
    }
    let sum = items_sum(tx).ok_or_else(|| invalid("the lines are out of range"))?;
    if sum > total {
        return Err(invalid("the lines cost more than the purchase"));
    }
    Ok(())
}

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{
        AssetRef, Chain, KindDetails, PaymentTx, PriceStamp, PurchaseItem, ReceiptAmount, TopupTx,
        TxMeta,
    };

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn tag(price: &str) -> PurchaseItem {
        PurchaseItem {
            title: String::new(),
            price: amount(price),
            quantity: None,
            product_id: None,
        }
    }

    fn usdt() -> AssetRef {
        AssetRef::crypto("USDT", "Tether", Some("tether"), Chain::Ethereum)
    }

    fn payment(paid: &str, receipt: Option<&str>, items: Vec<PurchaseItem>) -> Transaction {
        let mut meta = TxMeta::new("market");
        meta.receipt = receipt.map(|raw| ReceiptAmount {
            amount: amount(raw),
            currency: "thb".into(),
            estimated: false,
        });
        meta.items = items;
        Transaction::Payment(PaymentTx {
            meta,
            store_id: "card".into(),
            asset: usdt(),
            amount: amount(paid),
            fee: None,
            to: None,
            details: KindDetails::default(),
            price: PriceStamp::default(),
        })
    }

    #[test]
    fn items_the_owners_example_fits_the_receipt_and_leaves_nothing() {
        let tx = payment("36.80", Some("1200"), vec![tag("800"), tag("400")]);
        assert!(check_items(&tx).is_ok());
        assert_eq!(items_rest(&tx), Some(Amount::ZERO));
    }

    #[test]
    fn items_below_the_price_leave_the_rest() {
        let tx = payment("36.80", Some("1200"), vec![tag("800")]);
        assert!(check_items(&tx).is_ok());
        assert_eq!(items_rest(&tx), Some(amount("400")));
    }

    #[test]
    fn items_above_the_price_are_refused() {
        assert!(
            check_items(&payment(
                "36.80",
                Some("1200"),
                vec![tag("800"), tag("401")]
            ))
            .is_err()
        );
    }

    #[test]
    fn items_without_a_receipt_are_measured_against_the_paid_amount() {
        assert!(check_items(&payment("36.80", None, vec![tag("36.80")])).is_ok());
        assert!(check_items(&payment("36.80", None, vec![tag("40")])).is_err());
        assert_eq!(
            items_rest(&payment("36.80", None, vec![tag("30")])),
            Some(amount("6.80"))
        );
    }

    #[test]
    fn items_refuse_a_zero_price_a_zero_quantity_and_a_long_name() {
        assert!(check_items(&payment("36", None, vec![tag("0")])).is_err());
        let none = PurchaseItem {
            quantity: Some(Amount::ZERO),
            ..tag("1")
        };
        assert!(check_items(&payment("36", None, vec![none])).is_err());
        let long = PurchaseItem {
            title: "x".repeat(MAX_TITLE_CHARS + 1),
            ..tag("1")
        };
        assert!(check_items(&payment("36", None, vec![long])).is_err());
        let longest = PurchaseItem {
            title: format!("  {}  ", "я".repeat(MAX_TITLE_CHARS)),
            ..tag("1")
        };
        assert!(check_items(&payment("36", None, vec![longest])).is_ok());
    }

    #[test]
    fn items_take_at_most_a_hundred_lines() {
        let full: Vec<PurchaseItem> = (0..MAX_ITEMS).map(|_| tag("0.1")).collect();
        assert!(check_items(&payment("36", None, full.clone())).is_ok());
        let over = [full, vec![tag("0.1")]].concat();
        assert!(check_items(&payment("36", None, over)).is_err());
    }

    #[test]
    fn items_are_for_an_expense_only() {
        let mut meta = TxMeta::new("salary");
        meta.items = vec![tag("1")];
        let income = Transaction::Topup(TopupTx {
            parts: Vec::new(),
            distribution: None,
            meta,
            store_id: "card".into(),
            asset: usdt(),
            amount: amount("10"),
            fee: None,
            from: None,
            details: KindDetails::default(),
            price: PriceStamp::default(),
        });
        assert!(check_items(&income).is_err());
        assert_eq!(items_rest(&income), None);
    }
}
