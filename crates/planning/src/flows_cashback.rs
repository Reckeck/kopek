//! A purchase net of its cashback (receipt-tax-cashback D10): the flow value of a payment is its value minus the
//! value of its linked cashback, each valued in the report currency at its own moment, never below zero. The
//! purchase keeps its month, spread and categories. Whether a still-expected cashback counts is the one switch
//! `kopek_money::cashback::EXPECTED_REDUCES_EXPENSE` (open question Q1).

use chrono::NaiveDate;

use kopek_base::Amount;
use kopek_base::time::{date_ts, secs_or_now};
use kopek_model::{ExpectedItem, Transaction};
use kopek_money::books::Books;
use kopek_money::cashback::EXPECTED_REDUCES_EXPENSE;
use kopek_money::rates::RateBook;
use kopek_money::worth::FlowClass;

use crate::flows::flow_value;

/// What an expected accrual would be worth in `currency` on the first day of its window; `None` without a rate.
fn expected_value(book: &RateBook, item: &ExpectedItem, currency: &str) -> Option<Amount> {
    let day = NaiveDate::parse_from_str(&item.earliest, "%Y-%m-%d").ok()?;
    let secs = secs_or_now(&date_ts(day));
    book.convert(item.amount, &item.asset.symbol, currency, secs)
}

/// What the arrived cashback of the payment `tx` is worth in `currency`, each accrual at its own moment (and, under the
/// Q1 switch, the expected ones). Zero when nothing is linked.
pub fn cashback_back(books: &Books<'_>, tx: &Transaction, currency: &str) -> Amount {
    let linked = books.cashback_links().of(&tx.meta().id);
    let book = books.rate_book();
    let mut back = Amount::ZERO;
    for income in linked.confirmed {
        back += flow_value(book, income, FlowClass::Income, currency).0;
    }
    if EXPECTED_REDUCES_EXPENSE {
        for item in linked.expected {
            back += expected_value(book, item, currency).unwrap_or(Amount::ZERO);
        }
    }
    back
}

/// `value` of the payment `tx` less its linked cashback; unchanged for anything but a payment that counts out.
pub(crate) fn net_of_cashback(
    books: &Books<'_>,
    tx: &Transaction,
    class: FlowClass,
    currency: &str,
    value: Amount,
) -> Amount {
    let incoming = matches!(class, FlowClass::Income | FlowClass::BudgetIn);
    if incoming || !matches!(tx, Transaction::Payment(_)) {
        return value;
    }
    (value - cashback_back(books, tx, currency)).max(Amount::ZERO)
}

/// A purchase against its cashback in one currency: what budgets count is `net`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PurchaseNet {
    pub spent: Amount,
    pub back: Amount,
    pub net: Amount,
}

/// The purchase's value (the receipt amount when it is in `currency`), its arrived cashback and the difference.
pub fn purchase_net(books: &Books<'_>, tx: &Transaction, currency: &str) -> PurchaseNet {
    let class = crate::flows::classify(books, tx);
    let (spent, _) = flow_value(books.rate_book(), tx, class, currency);
    let back = cashback_back(books, tx, currency);
    PurchaseNet {
        spent,
        back,
        net: (spent - back).max(Amount::ZERO),
    }
}
