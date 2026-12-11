//! «Конвертация» (card-fx D8): what paying in a currency the account does not hold cost over a period. One row per
//! payment that carries a receipt, summed per price currency, per account and in total. Only an operation with a
//! market rate and a charge read off the statement is measured (`ConversionStatus::Measured`); an estimate and an
//! operation without a rate are counted apart and never enter the loss. Different price currencies meet only in the
//! base currency, each operation converted at its own moment.

use std::cmp::Reverse;
use std::collections::{BTreeMap, HashSet};

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::time::secs_or_now;
use kopek_model::Transaction;
use kopek_money::books::Books;
use kopek_money::interest::{calendar_of, tx_day};
use kopek_money::payment_cost::{PaymentCost, payment_cost};

const PERCENT: u32 = 100;

/// Whether an operation's loss is known.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum ConversionStatus {
    /// A market rate and a charge from the statement: the loss counts.
    Measured,
    /// The charge is a proposal the user did not correct: counted apart.
    Estimated,
    /// No market rate for that day (or the fee cannot be valued): counted apart.
    NoRate,
}

/// One payment. The figures are in the price currency and only on a measured operation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionOperation {
    pub tx_id: String,
    pub store_id: String,
    pub timestamp: String,
    pub price: Amount,
    pub price_currency: String,
    pub paid_asset: String,
    /// What left the account, in the paid asset.
    pub charged: Amount,
    pub status: ConversionStatus,
    /// Negative = better than the market.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub loss: Option<Amount>,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub loss_percent: Option<Amount>,
    /// The cashback that arrived.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub cashback: Option<Amount>,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub net_loss: Option<Amount>,
    /// The cashback that arrived on an estimated operation, in the price currency: shown apart, never in `cashback`.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub cashback_apart: Option<Amount>,
    /// Linked accruals that could not be valued (no rate to the paid asset, or to the price currency on an
    /// operation counted apart).
    pub cashback_unrated: u32,
    /// The loss in the base currency; `None` when the base has no rate for that moment.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub loss_base: Option<Amount>,
}

/// The sums of one price currency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionCurrency {
    pub currency: String,
    pub operations: u32,
    /// The prices of every operation: how much was spent in this currency.
    pub spent: Amount,
    /// The part of `spent` that was measured.
    pub measured_spent: Amount,
    /// `measured_spent + loss`: what the measured operations cost at the card's rate.
    pub charged: Amount,
    pub loss: Amount,
    /// `loss / measured_spent * 100`; `None` when nothing was measured.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub loss_percent: Option<Amount>,
    pub cashback: Amount,
    pub net_loss: Amount,
    /// The arrived cashback of the estimated operations, apart from `cashback`.
    pub cashback_apart: Amount,
    pub cashback_unrated: u32,
    pub estimated: u32,
    pub no_rate: u32,
}

/// What one account lost, in the base currency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionAccount {
    pub store_id: String,
    pub measured: u32,
    pub estimated: u32,
    pub no_rate: u32,
    pub loss: Amount,
    pub cashback: Amount,
    pub net_loss: Amount,
    /// The arrived cashback of the estimated operations, in the base currency, apart from `cashback`.
    pub cashback_apart: Amount,
    pub cashback_unrated: u32,
}

/// The whole period in the base currency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionTotal {
    pub currency: String,
    pub measured: u32,
    pub estimated: u32,
    pub no_rate: u32,
    /// Measured operations the base currency has no rate for: left out of the sums below.
    pub unconverted: u32,
    pub loss: Amount,
    pub cashback: Amount,
    pub net_loss: Amount,
    pub cashback_apart: Amount,
    pub cashback_unrated: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ConversionReport {
    pub total: ConversionTotal,
    pub currencies: Vec<ConversionCurrency>,
    pub by_account: Vec<ConversionAccount>,
    /// Dearest first (by the loss in the base currency), then the ones counted apart, newest first.
    pub operations: Vec<ConversionOperation>,
}

fn status_of(cost: &PaymentCost) -> ConversionStatus {
    if cost.estimated {
        ConversionStatus::Estimated
    } else if cost.loss.is_some() && cost.market.is_some() {
        ConversionStatus::Measured
    } else {
        ConversionStatus::NoRate
    }
}

fn operation(tx: &Transaction, cost: &PaymentCost, base: &Rated) -> ConversionOperation {
    let meta = tx.meta();
    let status = status_of(cost);
    let store_id = match tx {
        Transaction::Payment(payment) => payment.store_id.clone(),
        _ => String::new(),
    };
    let measured = (status == ConversionStatus::Measured)
        .then(|| Figures::of(cost))
        .flatten();
    let apart = (status == ConversionStatus::Estimated)
        .then_some(cost.back.price)
        .flatten();
    let unvalued_apart = status != ConversionStatus::Measured
        && cost.back.paid.is_positive()
        && (status == ConversionStatus::NoRate || apart.is_none());
    ConversionOperation {
        tx_id: meta.id.clone(),
        store_id,
        timestamp: meta.timestamp.clone(),
        price: cost.price,
        price_currency: cost.price_currency.clone(),
        paid_asset: cost.paid_asset.clone(),
        charged: cost.charged,
        status,
        loss: measured.map(|figures| figures.loss),
        loss_percent: measured.and_then(|figures| figures.percent),
        cashback: measured.map(|figures| figures.cashback),
        net_loss: measured.map(|figures| figures.net_loss),
        cashback_apart: apart,
        cashback_unrated: cost.cashback_unrated + u32::from(unvalued_apart),
        loss_base: measured.and_then(|figures| base.of(figures.loss, cost, &meta.timestamp)),
    }
}

/// The price-currency figures of a measured operation.
#[derive(Clone, Copy)]
struct Figures {
    loss: Amount,
    percent: Option<Amount>,
    cashback: Amount,
    net_loss: Amount,
}

impl Figures {
    fn of(cost: &PaymentCost) -> Option<Self> {
        let loss = cost.loss.as_ref()?;
        Some(Self {
            loss: loss.total.price?,
            percent: Some(loss.percent),
            cashback: cost.back.price?,
            net_loss: cost.net_loss?.price?,
        })
    }
}

/// Conversion of price-currency figures into the base currency at an operation's moment.
struct Rated<'books, 'vault> {
    books: &'books Books<'vault>,
    base: String,
}

impl Rated<'_, '_> {
    fn of(&self, value: Amount, cost: &PaymentCost, timestamp: &str) -> Option<Amount> {
        self.books.rate_book().convert(
            value,
            &cost.price_currency,
            &self.base,
            secs_or_now(timestamp),
        )
    }
}

#[derive(Default)]
struct CurrencySum {
    operations: u32,
    spent: Amount,
    measured_spent: Amount,
    loss: Amount,
    cashback: Amount,
    net_loss: Amount,
    cashback_apart: Amount,
    cashback_unrated: u32,
    estimated: u32,
    no_rate: u32,
}

#[derive(Default)]
struct BaseSum {
    measured: u32,
    estimated: u32,
    no_rate: u32,
    unconverted: u32,
    loss: Amount,
    cashback: Amount,
    net_loss: Amount,
    cashback_apart: Amount,
    cashback_unrated: u32,
}

impl BaseSum {
    fn count(&mut self, status: ConversionStatus) {
        match status {
            ConversionStatus::Measured => self.measured += 1,
            ConversionStatus::Estimated => self.estimated += 1,
            ConversionStatus::NoRate => self.no_rate += 1,
        }
    }

    fn add(&mut self, converted: Option<[Amount; 3]>) {
        match converted {
            Some([loss, cashback, net_loss]) => {
                self.loss += loss;
                self.cashback += cashback;
                self.net_loss += net_loss;
            }
            None => self.unconverted += 1,
        }
    }
}

/// The report of the payments dated in `from..=to` (days of the vault's zone); `stores` limits it to those accounts (`None` = all).
pub fn conversion_report(
    books: &Books<'_>,
    from: NaiveDate,
    to: NaiveDate,
    stores: Option<&HashSet<String>>,
) -> ConversionReport {
    let base = Rated {
        books,
        base: books.base().to_string(),
    };
    let mut operations = Vec::new();
    let mut currencies: BTreeMap<String, CurrencySum> = BTreeMap::new();
    let mut accounts: BTreeMap<String, BaseSum> = BTreeMap::new();
    let mut total = BaseSum::default();
    let calendar = calendar_of(books.doc());
    for tx in books.spending_transactions() {
        let Transaction::Payment(payment) = tx else {
            continue;
        };
        if !tx_day(&calendar, &payment.meta.timestamp).is_some_and(|day| (from..=to).contains(&day))
            || stores.is_some_and(|ids| !ids.contains(&payment.store_id))
            || books.crypto_purchases().refunds.contains(&payment.meta.id)
        {
            continue;
        }
        let Some(cost) = payment_cost(books, tx) else {
            continue;
        };
        let row = operation(tx, &cost, &base);
        let sum = currencies.entry(cost.price_currency.clone()).or_default();
        sum.operations += 1;
        sum.spent += cost.price;
        let account = accounts.entry(row.store_id.clone()).or_default();
        total.count(row.status);
        account.count(row.status);
        sum.cashback_unrated += row.cashback_unrated;
        total.cashback_unrated += row.cashback_unrated;
        account.cashback_unrated += row.cashback_unrated;
        match row.status {
            ConversionStatus::Estimated => {
                sum.estimated += 1;
                if let Some(apart) = row.cashback_apart {
                    sum.cashback_apart += apart;
                    match base.of(apart, &cost, &row.timestamp) {
                        Some(value) => {
                            total.cashback_apart += value;
                            account.cashback_apart += value;
                        }
                        None => {
                            total.cashback_unrated += 1;
                            account.cashback_unrated += 1;
                        }
                    }
                }
            }
            ConversionStatus::NoRate => sum.no_rate += 1,
            ConversionStatus::Measured => {
                sum.measured_spent += cost.price;
                sum.loss += row.loss.unwrap_or_default();
                sum.cashback += row.cashback.unwrap_or_default();
                sum.net_loss += row.net_loss.unwrap_or_default();
                let converted = converted_figures(&base, &cost, &row);
                total.add(converted);
                account.add(converted);
            }
        }
        operations.push(row);
    }
    operations.sort_by_key(|row| {
        (
            row.status != ConversionStatus::Measured,
            Reverse(row.loss_base),
            Reverse(row.timestamp.clone()),
        )
    });
    ConversionReport {
        total: ConversionTotal {
            currency: base.base.clone(),
            measured: total.measured,
            estimated: total.estimated,
            no_rate: total.no_rate,
            unconverted: total.unconverted,
            loss: total.loss,
            cashback: total.cashback,
            net_loss: total.net_loss,
            cashback_apart: total.cashback_apart,
            cashback_unrated: total.cashback_unrated,
        },
        currencies: currencies
            .into_iter()
            .map(|(currency, sum)| currency_row(currency, sum))
            .collect(),
        by_account: accounts
            .into_iter()
            .map(|(store_id, sum)| ConversionAccount {
                store_id,
                measured: sum.measured,
                estimated: sum.estimated,
                no_rate: sum.no_rate,
                loss: sum.loss,
                cashback: sum.cashback,
                net_loss: sum.net_loss,
                cashback_apart: sum.cashback_apart,
                cashback_unrated: sum.cashback_unrated,
            })
            .collect(),
        operations,
    }
}

fn converted_figures(
    base: &Rated<'_, '_>,
    cost: &PaymentCost,
    row: &ConversionOperation,
) -> Option<[Amount; 3]> {
    let at = |value: Option<Amount>| base.of(value?, cost, &row.timestamp);
    Some([at(row.loss)?, at(row.cashback)?, at(row.net_loss)?])
}

fn currency_row(currency: String, sum: CurrencySum) -> ConversionCurrency {
    let loss_percent = sum
        .loss
        .checked_mul(Amount::from(PERCENT))
        .and_then(|scaled| scaled.checked_div(sum.measured_spent));
    ConversionCurrency {
        currency,
        operations: sum.operations,
        spent: sum.spent,
        measured_spent: sum.measured_spent,
        charged: sum.measured_spent + sum.loss,
        loss: sum.loss,
        loss_percent,
        cashback: sum.cashback,
        net_loss: sum.net_loss,
        cashback_apart: sum.cashback_apart,
        cashback_unrated: sum.cashback_unrated,
        estimated: sum.estimated,
        no_rate: sum.no_rate,
    }
}
