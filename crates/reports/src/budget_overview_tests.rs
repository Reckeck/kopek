//! The Budget page's one read: the math every number on it rests on. Money is USD at price 1, the zone is fixed,
//! "now" is the evening of 2026-11-20 UTC, day 21 of 30 in Moscow.

use std::collections::HashMap;

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{
    AssetRef, Category, CategoryGroup, CryptoHistory, DeviceSecrets, KindDetails, PaymentTx,
    PriceStamp, StoreKind, Transaction, TxMeta, VaultDoc,
};
use kopek_money::books::{Books, BooksSource};
use kopek_money::valuation::ValuationCurve;
use kopek_planning::flows::Basis;
use kopek_testkit::builders::{store, topup};

use crate::budget_overview::{BudgetOverview, BudgetWhereKind, budget_overview};
use crate::overview::calendar_month;

const ZONE: &str = "Europe/Moscow";
/// 2026-11-20 12:00 UTC.
const NOW: i64 = 1_795_262_400;

pub(crate) struct Source(pub(crate) VaultDoc);

impl BooksSource for Source {
    fn doc(&self) -> &VaultDoc {
        &self.0
    }
    fn base_and_fx(&self) -> (String, Amount) {
        ("USD".into(), money("1"))
    }
    fn price_usd_for(&self, _asset_key: &str) -> Amount {
        money("1")
    }
    fn price_base_for(&self, _asset_key: &str, fx: Amount) -> Amount {
        fx
    }
    fn valuation_curves(&self) -> HashMap<String, ValuationCurve> {
        HashMap::new()
    }
    fn prepare_transaction(&self, _tx: &mut Transaction) -> Result<()> {
        Ok(())
    }
    fn earmarked(&self, _store_id: &str, _asset_key: &str) -> Amount {
        Amount::ZERO
    }
    fn keys_on_device(&self) -> bool {
        false
    }
    fn device_secrets_for_request(&self) -> Result<DeviceSecrets> {
        Ok(DeviceSecrets::default())
    }
    fn crypto_history(&self, _cutoffs: &[i64], _in_scope: &dyn Fn(&str) -> bool) -> CryptoHistory {
        CryptoHistory::default()
    }
}

pub(crate) fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
}

pub(crate) fn payment(store_id: &str, raw: &str, categories: &[&str], at: &str) -> Transaction {
    let mut meta = TxMeta::new("payment");
    meta.categories = categories.iter().map(|key| (*key).to_owned()).collect();
    meta.timestamp = at.into();
    Transaction::Payment(PaymentTx {
        meta,
        store_id: store_id.into(),
        asset: AssetRef::fiat("USD", "US Dollar"),
        amount: money(raw),
        fee: None,
        to: None,
        details: KindDetails::default(),
        price: PriceStamp {
            price_usd: Some(money("1")),
            ..PriceStamp::default()
        },
    })
}

pub(crate) fn income(store_id: &str, raw: &str, at: &str) -> Transaction {
    let mut tx = topup(store_id, raw);
    tx.meta_mut().timestamp = at.into();
    tx
}

/// November: salary 1000, rent 300 (fixed), groceries 100 + water (a subcategory) 60 + 20 shared with dining,
/// dining 40. August to October: groceries 30, 60, 90.
fn doc() -> VaultDoc {
    let mut doc = VaultDoc::default();
    let bank = store("Bank", StoreKind::Bank);
    let mut water = Category::builtin("water", CategoryGroup::Daily);
    water.parent = Some("groceries".into());
    doc.categories = vec![
        Category::builtin("salary", CategoryGroup::Income),
        Category::builtin("rent", CategoryGroup::Fixed),
        Category::builtin("groceries", CategoryGroup::Daily),
        Category::builtin("dining", CategoryGroup::Daily),
        water,
    ];
    let id = bank.id.clone();
    doc.transactions = vec![
        income(&id, "1000", "2026-11-02T09:00:00Z"),
        payment(&id, "300", &["rent"], "2026-11-01T09:00:00Z"),
        payment(&id, "100", &["groceries"], "2026-11-03T09:00:00Z"),
        payment(&id, "60", &["water"], "2026-11-05T09:00:00Z"),
        payment(&id, "20", &["groceries", "dining"], "2026-11-12T09:00:00Z"),
        payment(&id, "40", &["dining"], "2026-11-10T09:00:00Z"),
        payment(&id, "30", &["groceries"], "2026-08-10T09:00:00Z"),
        payment(&id, "60", &["groceries"], "2026-09-10T09:00:00Z"),
        payment(&id, "90", &["groceries"], "2026-10-10T09:00:00Z"),
    ];
    doc.stores.push(bank);
    doc
}

fn read(month: &str) -> BudgetOverview {
    let source = Source(doc());
    budget_overview(&Books::new(&source), month, Basis::Period, NOW, ZONE).expect("overview")
}

fn category<'view>(
    view: &'view BudgetOverview,
    key: &str,
) -> &'view crate::budget_overview::BudgetCategory {
    view.categories
        .iter()
        .find(|row| row.category_id == key)
        .expect("category")
}

#[test]
fn per_day_and_left_are_the_pace_screens_numbers() {
    let view = read("2026-11");
    let source = Source(doc());
    let calendar = calendar_month(&Books::new(&source), "2026-11", NOW, ZONE).expect("calendar");
    let today = &calendar.days[20];
    assert_eq!(view.hero.left, today.left);
    assert_eq!(view.hero.per_day, today.per_day_left);
    assert!(view.hero.per_day.is_some());
}

#[test]
fn subcategories_add_up_to_their_category() {
    let view = read("2026-11");
    let groceries = category(&view, "groceries");
    assert_eq!(groceries.spent, money("180"));
    let sum = groceries
        .subcategories
        .iter()
        .fold(Amount::ZERO, |total, row| total + row.spent);
    assert_eq!(sum, groceries.spent);
    assert_eq!(groceries.subcategories.len(), 2);
}

#[test]
fn categories_add_up_to_the_flexible_spending() {
    let view = read("2026-11");
    let sum = view
        .categories
        .iter()
        .fold(Amount::ZERO, |total, row| total + row.spent);
    assert_eq!(sum, view.hero.spent_flexible);
    assert_eq!(view.hero.spent_flexible, money("220"));
}

#[test]
fn fixed_costs_stay_out_of_the_categories() {
    let view = read("2026-11");
    assert_eq!(view.hero.spent_fixed, money("300"));
    assert_eq!(view.hero.spent, money("520"));
    assert!(view.categories.iter().all(|row| row.category_id != "rent"));
}

#[test]
fn the_where_rows_add_up_to_the_income() {
    let view = read("2026-11");
    let sum = view
        .where_went
        .rows
        .iter()
        .fold(Amount::ZERO, |total, row| total + row.value);
    assert_eq!(view.where_went.income, money("1000"));
    assert_eq!(sum, view.where_went.income);
    let left = view
        .where_went
        .rows
        .iter()
        .find(|row| row.kind == BudgetWhereKind::Left)
        .expect("left row");
    assert_eq!(left.value, money("480"));
}

#[test]
fn avg3_is_the_mean_of_the_three_previous_full_months() {
    let view = read("2026-11");
    assert_eq!(category(&view, "groceries").avg3, money("60"));
}

#[test]
fn the_forecast_carries_the_pace_to_the_month_end() {
    let view = read("2026-11");
    let dining = category(&view, "dining");
    assert_eq!(dining.spent, money("40"));
    assert_eq!(dining.forecast, money("57.14"));
    assert_eq!(dining.months.len(), 6);
    assert_eq!(dining.months[5], dining.forecast);
}

#[test]
fn the_structure_has_six_months_and_forecasts_the_shown_one() {
    let view = read("2026-11");
    assert_eq!(view.structure.len(), 6);
    assert_eq!(view.structure[0].month, "2026-06");
    let current = &view.structure[5];
    assert_eq!(current.month, "2026-11");
    assert_eq!(current.fixed, money("300"));
    assert_eq!(current.flexible, money("220"));
    assert!(current.flexible_forecast.is_some());
    assert!(
        view.structure[..5]
            .iter()
            .all(|row| row.flexible_forecast.is_none())
    );
    assert_eq!(view.days.len(), 30);
}

#[test]
fn a_past_month_forecasts_what_was_spent() {
    let view = read("2026-10");
    let groceries = category(&view, "groceries");
    assert_eq!(groceries.spent, money("90"));
    assert_eq!(groceries.forecast, money("90"));
}
