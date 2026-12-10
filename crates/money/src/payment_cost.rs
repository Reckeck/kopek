//! What a payment in another currency cost in the end (card-fx D5): the price on the receipt against what was
//! charged, the loss on the conversion split into the card's commission and the rate, the cashback that arrived and
//! the one still awaited, and the net cost. Computed on demand, never stored. Pure.
//!
//! Every figure is given in the paid asset and, when the market has a rate for that moment, in the price currency
//! (`paid * market`). Without a rate nothing is guessed: the price, the charge and the effective rate remain.

use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::time::{date_secs, secs_or_now};
use kopek_model::{ExpectedItem, Transaction};

use crate::books::Books;
use crate::receipt::receipt_rate;

const PERCENT: u32 = 100;

/// One figure in the paid asset and, with a market rate, in the price currency.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Dual {
    pub paid: Amount,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub price: Option<Amount>,
}

/// The loss on the conversion; negative = better than the market (a gain, never clamped).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionLoss {
    pub total: Dual,
    /// The recorded commission of the payment.
    pub fee: Dual,
    /// The rest of the gap: the card's rate against the market.
    pub rate: Dual,
    /// `total / fair * 100`.
    pub percent: Amount,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PaymentCost {
    /// The price on the receipt and its currency.
    pub price: Amount,
    pub price_currency: String,
    /// The symbol of the paid asset.
    pub paid_asset: String,
    /// What left the account for the goods: the payment's amount.
    pub amount: Amount,
    /// The payment's fee in the paid asset (zero when it has none or cannot be converted).
    pub fee: Amount,
    /// `amount + fee`.
    pub charged: Amount,
    /// Price currency per one paid unit actually charged: `price / charged`.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub effective: Option<Amount>,
    /// Price currency per one paid unit on the market of the moment; `None` without a rate.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub market: Option<Amount>,
    /// The charge was a proposal the user did not correct, not a statement figure.
    pub estimated: bool,
    /// What the price is worth in the paid asset at the market: `price / market`.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub fair: Option<Amount>,
    /// `None` without a market rate or when the fee cannot be valued in the paid asset.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub loss: Option<ConversionLoss>,
    /// Linked cashback that arrived, each accrual at its own moment.
    pub back: Dual,
    /// Linked cashback still expected, at the first day of its window.
    pub awaited: Dual,
    /// `charged - back`.
    pub net: Dual,
    /// `loss - back`; `None` when there is no loss figure.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub net_loss: Option<Dual>,
    /// Linked accruals (arrived or awaited) whose asset has no rate to the paid asset: left out of the sums above.
    pub cashback_unrated: u32,
}

fn dual(paid: Amount, market: Option<Amount>) -> Dual {
    Dual {
        paid,
        price: market.and_then(|rate| paid.checked_mul(rate)),
    }
}

fn expected_in(books: &Books<'_>, item: &ExpectedItem, asset: &str) -> Option<Amount> {
    let day = chrono::NaiveDate::parse_from_str(&item.earliest, "%Y-%m-%d").ok()?;
    books
        .rate_book()
        .convert(item.amount, &item.asset.symbol, asset, date_secs(day))
}

fn arrived_in(books: &Books<'_>, income: &Transaction, asset: &str) -> Option<Amount> {
    let Transaction::Topup(topup) = income else {
        return None;
    };
    let secs = secs_or_now(&topup.meta.timestamp);
    books
        .rate_book()
        .convert(topup.amount, &topup.asset.symbol, asset, secs)
}

/// The cost of a payment that carries a receipt; `None` for anything else or a zero charge.
pub fn payment_cost(books: &Books<'_>, tx: &Transaction) -> Option<PaymentCost> {
    let Transaction::Payment(payment) = tx else {
        return None;
    };
    let receipt = payment.meta.receipt.as_ref()?;
    let book = books.rate_book();
    let secs = secs_or_now(&payment.meta.timestamp);
    let paid_asset = payment.asset.symbol.clone();
    let fee_value = payment
        .fee
        .as_ref()
        .map(|fee| book.convert(fee.amount, &fee.asset.symbol, &paid_asset, secs));
    let fee = fee_value.flatten().unwrap_or(Amount::ZERO);
    let fee_known = fee_value.is_none_or(|value| value.is_some());
    let charged = payment.amount + fee;
    if !charged.is_positive() {
        return None;
    }
    let market = receipt_rate(book, tx)?.market;
    let fair = market.and_then(|rate| receipt.amount.checked_div(rate));
    let loss = fair.filter(|_| fee_known).and_then(|fair| {
        let total = charged - fair;
        Some(ConversionLoss {
            total: dual(total, market),
            fee: dual(fee, market),
            rate: dual(total - fee, market),
            percent: total
                .checked_mul(Amount::from(PERCENT))?
                .checked_div(fair)?,
        })
    });
    let linked = books.cashback_links().of(&payment.meta.id);
    let arrived: Vec<Option<Amount>> = linked
        .confirmed
        .iter()
        .map(|income| arrived_in(books, income, &paid_asset))
        .collect();
    let waiting: Vec<Option<Amount>> = linked
        .expected
        .iter()
        .map(|item| expected_in(books, item, &paid_asset))
        .collect();
    let cashback_unrated = arrived
        .iter()
        .chain(&waiting)
        .filter(|value| value.is_none())
        .count();
    let sum = |values: &[Option<Amount>]| {
        values
            .iter()
            .flatten()
            .fold(Amount::ZERO, |total, value| total + *value)
    };
    let (back, awaited) = (sum(&arrived), sum(&waiting));
    Some(PaymentCost {
        price: receipt.amount,
        price_currency: receipt.currency.trim().to_lowercase(),
        paid_asset,
        amount: payment.amount,
        fee,
        charged,
        effective: receipt.amount.checked_div(charged),
        market,
        estimated: receipt.estimated,
        fair,
        net_loss: loss.map(|loss| dual(loss.total.paid - back, market)),
        loss,
        back: dual(back, market),
        awaited: dual(awaited, market),
        net: dual(charged - back, market),
        cashback_unrated: u32::try_from(cashback_unrated).unwrap_or(u32::MAX),
    })
}
