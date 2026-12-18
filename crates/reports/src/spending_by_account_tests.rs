//! Spending by account: the split by wallet and currency, the rate-less operations, what is not spending.
//! Money is USD at price 1 (baht at 0.03), the zone is fixed.

use kopek_base::Amount;
use kopek_model::{
    AccountRef, AssetRef, Category, CategoryGroup, PriceStamp, StoreKind, Transaction, TransferTx,
    TxMeta, VaultDoc,
};
use kopek_money::books::Books;
use kopek_planning::flows::Basis;
use kopek_testkit::builders::store;

use crate::budget_overview_tests::{Source, income, money, payment};
use crate::overview::ReportFilter;
use crate::spending_by_account::{SpendingByAccount, spending_by_account};

const ZONE: &str = "Europe/Moscow";
/// 2026-11-20 12:00 UTC.
const NOW: i64 = 1_795_262_400;

fn foreign(
    code: &str,
    raw: &str,
    categories: &[&str],
    at: &str,
    price: Option<&str>,
) -> Transaction {
    let mut tx = payment("", raw, categories, at);
    if let Transaction::Payment(inner) = &mut tx {
        inner.asset = AssetRef::fiat(code, code);
        inner.price.price_usd = price.map(money);
    }
    tx
}

fn with_store(mut tx: Transaction, store_id: &str) -> Transaction {
    if let Transaction::Payment(inner) = &mut tx {
        inner.store_id = store_id.into();
    }
    tx
}

/// November: Bank pays rent 300 (fixed), groceries 100 and 1000 THB = 30 (flexible), salary 1000 comes in; Cash
/// pays dining 50. A 999 payment in October is outside the period; `extra` adds more.
fn read(extra: impl FnOnce(&str, &str) -> Vec<Transaction>) -> SpendingByAccount {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    let cash = store("Cash", StoreKind::Cash);
    let (bank_id, cash_id) = (bank.id.clone(), cash.id.clone());
    doc.categories = vec![
        Category::builtin("salary", CategoryGroup::Income),
        Category::builtin("rent", CategoryGroup::Fixed),
        Category::builtin("groceries", CategoryGroup::Daily),
        Category::builtin("dining", CategoryGroup::Daily),
    ];
    doc.stores.extend([bank, cash]);
    doc.transactions = vec![
        income(&bank_id, "1000", "2026-11-02T09:00:00Z"),
        payment(&bank_id, "300", &["rent"], "2026-11-01T09:00:00Z"),
        payment(&bank_id, "100", &["groceries"], "2026-11-03T09:00:00Z"),
        with_store(
            foreign(
                "THB",
                "1000",
                &["groceries"],
                "2026-11-04T09:00:00Z",
                Some("0.03"),
            ),
            &bank_id,
        ),
        payment(&cash_id, "50", &["dining"], "2026-11-05T09:00:00Z"),
        payment(&bank_id, "999", &["groceries"], "2026-10-05T09:00:00Z"),
    ];
    doc.transactions.extend(extra(&bank_id, &cash_id));
    let source = Source(doc);
    let filter = ReportFilter {
        from: Some("2026-11".into()),
        to: Some("2026-11".into()),
        currency: Some("usd".into()),
        basis: Some(Basis::MoneyDate),
        ..ReportFilter::default()
    };
    spending_by_account(&Books::new(&source), &filter, NOW, ZONE).expect("spending by account")
}

fn transfer(from: &str, to: &str, raw: &str) -> Transaction {
    Transaction::Transfer(TransferTx {
        meta: TxMeta::new("transfer"),
        from: AccountRef::Store(from.into()),
        to: AccountRef::Store(to.into()),
        asset: AssetRef::fiat("USD", "US Dollar"),
        amount: money(raw),
        fee: None,
        network: None,
        tx_hash: None,
        debt: None,
        price: PriceStamp::default(),
    })
}

#[test]
fn splits_by_account_and_currency() {
    let data = read(|_, _| Vec::new());
    assert_eq!(data.currency, "usd");
    assert_eq!(data.skipped_no_rate, 0);
    let bank = &data.rows[0];
    assert_eq!(bank.name, "Bank");
    assert_eq!(bank.mandatory, money("300"));
    assert_eq!(bank.flexible, money("130"));
    assert_eq!(bank.base, money("430"));
    let native: Vec<(&str, Amount)> = bank
        .native
        .iter()
        .map(|part| (part.currency.as_str(), part.amount))
        .collect();
    assert_eq!(native, [("THB", money("1000")), ("USD", money("400"))]);
    let cash = &data.rows[1];
    assert_eq!(cash.name, "Cash");
    assert_eq!(
        (cash.mandatory, cash.flexible, cash.base),
        (Amount::ZERO, money("50"), money("50"))
    );
}

#[test]
fn rows_run_biggest_first() {
    let data = read(|_, cash| vec![payment(cash, "900", &["dining"], "2026-11-06T09:00:00Z")]);
    let names: Vec<&str> = data.rows.iter().map(|row| row.name.as_str()).collect();
    assert_eq!(names, ["Cash", "Bank"]);
}

#[test]
fn an_operation_without_a_rate_is_counted_not_summed() {
    let data = read(|bank, _| {
        vec![with_store(
            foreign("XYZ", "77", &["groceries"], "2026-11-07T09:00:00Z", None),
            bank,
        )]
    });
    assert_eq!(data.skipped_no_rate, 1);
    assert_eq!(data.rows[0].base, money("430"));
    assert!(
        data.rows[0]
            .native
            .iter()
            .all(|part| part.currency != "XYZ")
    );
}

#[test]
fn income_and_transfers_are_not_spending() {
    let plain = read(|_, _| Vec::new());
    let moved = read(|bank, cash| vec![transfer(bank, cash, "200")]);
    let figures = |data: &SpendingByAccount| -> Vec<(String, Amount, Amount)> {
        data.rows
            .iter()
            .map(|row| (row.name.clone(), row.mandatory, row.flexible))
            .collect()
    };
    assert_eq!(figures(&plain), figures(&moved));
    let total = moved
        .rows
        .iter()
        .fold(Amount::ZERO, |sum, row| sum + row.base);
    assert_eq!(total, money("480"));
}
