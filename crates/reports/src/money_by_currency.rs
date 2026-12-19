//! Money by currency (budget rework Q7, «По валютам»): how much is held in each fiat currency now, per account, and
//! what it is worth in the budget currency. A list, not a chart: the rate moves a line, not the money.
//!
//! What counts is money: fiat holdings of open accounts. Property and loyalty points are not money, a loan or a credit
//! card is a debt, a transit account is not the user's (`Purpose::Transit`), coins and securities are not currencies;
//! all of them stay out, as net worth's «financial» part leaves out the first three. A currency without a rate to the
//! budget currency keeps its native amount and stays out of the total and the shares.

use std::collections::BTreeMap;

use kopek_base::Amount;
use kopek_model::{Purpose, Store, StoreKind};
use kopek_money::books::Books;
use kopek_money::tree::ancestors_of;
use kopek_planning::budget::budget_currency;
use serde::{Deserialize, Serialize};

/// One account's money in one currency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CurrencyAccount {
    pub store_id: String,
    /// The account's name after its parents' («Тинькофф · Основной»).
    pub name: String,
    /// In the currency itself.
    pub amount: Amount,
    /// In the budget currency; `None` without a rate.
    pub value: Option<Amount>,
}

/// One currency: what is held in it, what that is worth and its share of the whole.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CurrencyHolding {
    /// Lower-case code (`thb`).
    pub currency: String,
    /// In the currency itself.
    pub amount: Amount,
    /// In the budget currency; `None` without a rate.
    pub value: Option<Amount>,
    /// Share of what the currencies above zero are worth together, 0–1 (four places): the bars add up to the whole even
    /// when an overdrawn currency lowers `total`. `None` without a rate or for a currency at or below zero.
    pub share: Option<Amount>,
    /// Biggest amount first.
    pub accounts: Vec<CurrencyAccount>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct MoneyByCurrency {
    /// The budget currency, lower case.
    pub currency: String,
    /// Every priced currency together, in the budget currency; an overdrawn one lowers it.
    pub total: Amount,
    /// Biggest value first; the currencies without a rate last, by code.
    pub rows: Vec<CurrencyHolding>,
    /// Only everyday accounts were read.
    pub everyday_only: bool,
}

/// Whether an account's money is the user's money to count here.
fn holds_money(store: &Store, everyday_only: bool) -> bool {
    !store.archived
        && !store.is_debt()
        && !matches!(
            store.kind,
            StoreKind::Property | StoreKind::Loyalty | StoreKind::Liability
        )
        && store.purpose != Purpose::Transit
        && (!everyday_only || store.in_budget())
}

fn account_name(books: &Books<'_>, store: &Store) -> String {
    ancestors_of(books.doc(), &store.id)
        .iter()
        .map(|parent| parent.name.as_str())
        .chain(std::iter::once(store.name.as_str()))
        .collect::<Vec<_>>()
        .join(" · ")
}

/// The money held now in each fiat currency, in the budget currency at the rate of `now`; `everyday_only` reads only
/// the accounts the daily budget counts (`Store::in_budget`).
pub fn money_by_currency(books: &Books<'_>, everyday_only: bool, now: i64) -> MoneyByCurrency {
    let doc = books.doc();
    let book = books.rate_book();
    let currency = budget_currency(books);
    let mut by_code: BTreeMap<String, BTreeMap<String, Amount>> = BTreeMap::new();
    for holding in doc
        .holdings
        .iter()
        .filter(|holding| holding.asset.is_fiat() && !holding.quantity.is_zero())
    {
        let Some(store) = doc.stores.iter().find(|store| store.id == holding.store_id) else {
            continue;
        };
        if !holds_money(store, everyday_only) {
            continue;
        }
        *by_code
            .entry(holding.asset.symbol.to_lowercase())
            .or_default()
            .entry(store.id.clone())
            .or_default() += holding.quantity;
    }
    let value_of = |amount: Amount, code: &str| {
        book.convert(amount, code, &currency, now)
            .map(|value| value.round(2))
    };
    let mut rows: Vec<CurrencyHolding> = by_code
        .into_iter()
        .filter_map(|(code, stores)| {
            let mut accounts: Vec<CurrencyAccount> = stores
                .into_iter()
                .filter(|(_, amount)| !amount.is_zero())
                .filter_map(|(store_id, amount)| {
                    let store = doc.stores.iter().find(|store| store.id == store_id)?;
                    Some(CurrencyAccount {
                        name: account_name(books, store),
                        value: value_of(amount, &code),
                        amount,
                        store_id,
                    })
                })
                .collect();
            if accounts.is_empty() {
                return None;
            }
            accounts.sort_by(|left, right| {
                right
                    .amount
                    .cmp(&left.amount)
                    .then(left.name.cmp(&right.name))
            });
            let amount = accounts
                .iter()
                .fold(Amount::ZERO, |sum, account| sum + account.amount);
            Some(CurrencyHolding {
                value: value_of(amount, &code),
                currency: code,
                amount,
                share: None,
                accounts,
            })
        })
        .collect();
    let total = rows
        .iter()
        .filter_map(|row| row.value)
        .fold(Amount::ZERO, |sum, value| sum + value);
    let held = rows
        .iter()
        .filter_map(|row| row.value.filter(Amount::is_positive))
        .fold(Amount::ZERO, |sum, value| sum + value);
    if held.is_positive() {
        for row in &mut rows {
            row.share = row
                .value
                .filter(Amount::is_positive)
                .map(|value| (value / held).round(4));
        }
    }
    rows.sort_by(|left, right| match (left.value, right.value) {
        (Some(left_value), Some(right_value)) => right_value
            .cmp(&left_value)
            .then(left.currency.cmp(&right.currency)),
        (Some(_), None) => std::cmp::Ordering::Less,
        (None, Some(_)) => std::cmp::Ordering::Greater,
        (None, None) => left.currency.cmp(&right.currency),
    });
    MoneyByCurrency {
        currency,
        total,
        rows,
        everyday_only,
    }
}
