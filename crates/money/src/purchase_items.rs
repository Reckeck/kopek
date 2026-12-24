//! What was bought (purchase-items W1.1, W1.2): the rule of the price tags on a payment and what is left of the price
//! beside them. Pure: the lines are an annotation, the paid amount, the receipt and the budgets never read them.

use kopek_base::Amount;
use kopek_base::error::{Error, Result};
use kopek_model::{PurchaseItem, Transaction};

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

/// What one line paid after its own discount (item-discount): `price - discount`, never below zero.
pub fn line_paid(line: &PurchaseItem) -> Amount {
    let discount = line.discount.unwrap_or(Amount::ZERO);
    line.price
        .checked_sub(discount)
        .unwrap_or(Amount::ZERO)
        .max(Amount::ZERO)
}

/// The places a split of `discount` over `sums` is rounded to: those of the finest figure, at least cents, at most
/// [`MAX_SPLIT_DP`].
fn split_dp(sums: &[Amount], discount: Amount) -> u32 {
    sums.iter()
        .chain(std::iter::once(&discount))
        .map(|figure| figure.into_inner().scale())
        .max()
        .unwrap_or(0)
        .clamp(2, MAX_SPLIT_DP)
}

/// The finest a share of a receipt discount is rounded to.
const MAX_SPLIT_DP: u32 = 8;

/// What each line paid in the end (item-discount): its price less its own discount, less its share of the receipt's
/// `discount`. The share follows the line's paid sum; the shares are rounded and what rounding leaves goes to the
/// largest line, so the lines add up to exactly `Σ line_paid - discount`. A discount above the lines leaves them at
/// zero (a merge of two devices may bring one; the write refuses it).
pub fn paid_prices(items: &[PurchaseItem], discount: Option<Amount>) -> Vec<Amount> {
    let paid: Vec<Amount> = items.iter().map(line_paid).collect();
    let Some(discount) = discount.filter(Amount::is_positive) else {
        return paid;
    };
    let Some(whole) = paid
        .iter()
        .try_fold(Amount::ZERO, |sum, line| sum.checked_add(*line))
        .filter(Amount::is_positive)
    else {
        return paid;
    };
    if discount >= whole {
        return vec![Amount::ZERO; paid.len()];
    }
    let places = split_dp(&paid, discount);
    let mut shares: Vec<Amount> = paid
        .iter()
        .map(|line| {
            line.checked_mul(discount)
                .and_then(|part| part.checked_div(whole))
                .map_or(Amount::ZERO, |share| share.round(places))
        })
        .collect();
    let given = shares.iter().fold(Amount::ZERO, |sum, share| sum + *share);
    if let Some(largest) =
        (0..paid.len()).max_by(|left, right| paid[*left].cmp(&paid[*right]).then(right.cmp(left)))
    {
        shares[largest] += discount - given;
    }
    paid.iter()
        .zip(shares)
        .map(|(line, share)| (*line - share).max(Amount::ZERO))
        .collect()
}

/// The sum of the lines after every discount: what the list paid; `None` on an overflow.
pub fn items_sum(tx: &Transaction) -> Option<Amount> {
    let meta = tx.meta();
    let lines = meta
        .items
        .iter()
        .try_fold(Amount::ZERO, |sum, line| sum.checked_add(line_paid(line)))?;
    Some(
        lines
            .checked_sub(meta.items_discount.unwrap_or(Amount::ZERO))?
            .max(Amount::ZERO),
    )
}

/// «Сэкономлено»: what the discounts of the lines and of the receipt took off; zero without any.
pub fn items_saved(tx: &Transaction) -> Amount {
    let meta = tx.meta();
    if meta.items.is_empty() {
        return Amount::ZERO;
    }
    let gross = meta
        .items
        .iter()
        .fold(Amount::ZERO, |sum, line| sum + line.price);
    items_sum(tx).map_or(Amount::ZERO, |paid| (gross - paid).max(Amount::ZERO))
}

/// «Остальное»: the part of the price no line names; `None` without lines or off a payment.
pub fn items_rest(tx: &Transaction) -> Option<Amount> {
    if tx.meta().items.is_empty() {
        return None;
    }
    items_total(tx)?.checked_sub(items_sum(tx)?)
}

/// W1.2: lines sit on a payment only, at most [`MAX_ITEMS`], each with a positive price, a positive quantity when one is
/// given and a name of at most [`MAX_TITLE_CHARS`]; their sum is not above the price. A discount (item-discount) is
/// positive, a line's at most its price, the receipt's at most what the lines paid and only beside lines; the sum is
/// taken after every discount.
pub fn check_items(tx: &Transaction) -> Result<()> {
    let items = &tx.meta().items;
    if items.is_empty() {
        if tx.meta().items_discount.is_some() {
            return Err(invalid("a discount of the receipt needs its lines"));
        }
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
        if let Some(discount) = line.discount {
            if !discount.is_positive() {
                return Err(invalid("the discount of a line must be positive"));
            }
            if discount > line.price {
                return Err(invalid("the discount of a line is above its price"));
            }
        }
    }
    if let Some(discount) = tx.meta().items_discount {
        if !discount.is_positive() {
            return Err(invalid("the discount of the receipt must be positive"));
        }
        let lines = items
            .iter()
            .try_fold(Amount::ZERO, |sum, line| sum.checked_add(line_paid(line)))
            .ok_or_else(|| invalid("the lines are out of range"))?;
        if discount > lines {
            return Err(invalid("the discount of the receipt is above the lines"));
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
        AssetRef, Chain, KindDetails, PaymentTx, PriceStamp, ReceiptAmount, TopupTx, TxMeta,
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
            discount: None,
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

    fn off(price: &str, discount: &str) -> PurchaseItem {
        PurchaseItem {
            discount: Some(amount(discount)),
            ..tag(price)
        }
    }

    fn with_receipt_discount(mut tx: Transaction, discount: &str) -> Transaction {
        tx.meta_mut().items_discount = Some(amount(discount));
        tx
    }

    fn amounts(raw: &[&str]) -> Vec<Amount> {
        raw.iter().map(|figure| amount(figure)).collect()
    }

    #[test]
    fn discount_a_line_pays_its_price_less_its_discount() {
        assert_eq!(line_paid(&off("100", "15")), amount("85"));
        assert_eq!(line_paid(&tag("100")), amount("100"));
        assert_eq!(line_paid(&off("100", "100")), Amount::ZERO);
    }

    #[test]
    fn discount_of_the_receipt_is_split_by_the_paid_sums() {
        let items = vec![tag("300"), tag("100")];
        assert_eq!(
            paid_prices(&items, Some(amount("40"))),
            amounts(&["270", "90"])
        );
        let mixed = vec![off("300", "100"), tag("200")];
        assert_eq!(
            paid_prices(&mixed, Some(amount("40"))),
            amounts(&["180", "180"])
        );
    }

    #[test]
    fn discount_rounding_remainder_goes_to_the_largest_line_and_the_sum_is_exact() {
        let items = vec![tag("10"), tag("10"), tag("10.01")];
        let paid = paid_prices(&items, Some(amount("1")));
        assert_eq!(paid, amounts(&["9.67", "9.67", "9.67"]));
        let total = paid.iter().fold(Amount::ZERO, |sum, line| sum + *line);
        assert_eq!(total, amount("29.01"));
        let thirds = paid_prices(&[tag("1"), tag("1"), tag("1")], Some(amount("1")));
        assert_eq!(
            thirds.iter().fold(Amount::ZERO, |sum, line| sum + *line),
            amount("2")
        );
        assert_eq!(thirds, amounts(&["0.66", "0.67", "0.67"]));
    }

    #[test]
    fn discount_absent_or_too_big_reads_safely() {
        let items = vec![off("10", "2"), tag("5")];
        assert_eq!(paid_prices(&items, None), amounts(&["8", "5"]));
        assert_eq!(
            paid_prices(&items, Some(Amount::ZERO)),
            amounts(&["8", "5"])
        );
        assert_eq!(
            paid_prices(&items, Some(amount("20"))),
            amounts(&["0", "0"])
        );
        assert!(paid_prices(&[], Some(amount("5"))).is_empty());
    }

    #[test]
    fn discount_totals_the_list_after_every_discount() {
        let tx = with_receipt_discount(
            payment("120", None, vec![off("100", "10"), tag("50")]),
            "20",
        );
        assert_eq!(items_sum(&tx), Some(amount("120")));
        assert_eq!(items_saved(&tx), amount("30"));
        assert_eq!(items_rest(&tx), Some(Amount::ZERO));
        assert!(check_items(&tx).is_ok());
        assert_eq!(
            items_saved(&payment("150", None, vec![tag("150")])),
            Amount::ZERO
        );
    }

    #[test]
    fn discount_lets_lines_above_the_price_fit_once_taken_off() {
        let full = payment("120", None, vec![tag("100"), tag("50")]);
        assert!(check_items(&full).is_err());
        assert!(check_items(&with_receipt_discount(full, "30")).is_ok());
    }

    #[test]
    fn discount_refuses_a_bad_line_or_receipt_discount() {
        assert!(check_items(&payment("100", None, vec![off("10", "0")])).is_err());
        assert!(check_items(&payment("100", None, vec![off("10", "11")])).is_err());
        assert!(check_items(&payment("100", None, vec![off("10", "10")])).is_ok());
        let over = with_receipt_discount(payment("100", None, vec![off("10", "4")]), "7");
        assert!(check_items(&over).is_err());
        let zero = with_receipt_discount(payment("100", None, vec![tag("10")]), "0");
        assert!(check_items(&zero).is_err());
        let bare = with_receipt_discount(payment("100", None, Vec::new()), "5");
        assert!(check_items(&bare).is_err());
    }
}
