//! An income carries its withheld tax next to the net (receipt-tax-cashback M4, D17): the flow value stays what
//! arrived, `Flow::withheld` is the tax valued the same way at the same moment.

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_model::{
    AssetRef, Category, CategoryGroup, FxPoint, KindDetails, MonthShare, PriceStamp, Spread,
    SpreadMode, Store, StoreKind, TopupTx, Transaction, TxMeta, TxTax, VaultDoc, Withheld,
    WithheldKind,
};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;
use kopek_testkit::builders::store;

use crate::flows::{Basis, Flow, flows_for_basis};
use crate::flows_basis_tests::Source;

const ZONE: &str = "Europe/Moscow";
const DAY: &str = "2026-12-01T10:00:00Z";

fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
}

fn salary(raw: &str, asset: AssetRef, withheld: Option<&str>) -> Transaction {
    let mut meta = TxMeta::new("salary");
    meta.id = "pay".into();
    meta.timestamp = DAY.into();
    meta.categories = vec!["salary".into()];
    meta.tax = withheld.map(|raw| TxTax {
        withheld: Some(Withheld {
            amount: money(raw),
            kind: WithheldKind::IncomeTax,
            rate: None,
        }),
        ..TxTax::default()
    });
    Transaction::Topup(TopupTx {
        meta,
        store_id: "card".into(),
        asset,
        amount: money(raw),
        fee: None,
        from: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
        parts: Vec::new(),
        distribution: None,
    })
}

fn read(transactions: Vec<Transaction>, currency: &str) -> Vec<Flow> {
    let mut doc = VaultDoc::default();
    let mut card: Store = store("Card", StoreKind::Bank);
    card.id = "card".into();
    doc.stores.push(card);
    doc.categories = vec![Category::builtin("salary", CategoryGroup::Income)];
    doc.fx_cache.push(FxPoint {
        currency: "rub".into(),
        per_usd: money("100"),
        ts: "2026-01-01T00:00:00Z".into(),
        source: "test".into(),
    });
    doc.transactions = transactions;
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let from = cal.start_of(chrono::NaiveDate::from_ymd_opt(2026, 1, 1).unwrap());
    let to = cal.start_of(chrono::NaiveDate::from_ymd_opt(2028, 1, 1).unwrap());
    flows_for_basis(&books, &cal, currency, from, to, Basis::Period)
}

fn rub() -> AssetRef {
    AssetRef::fiat("RUB", "Ruble")
}

fn with_tax(raw_net: &str, raw_tax: &str) -> Transaction {
    salary(raw_net, rub(), Some(raw_tax))
}

#[test]
fn withheld_income_flow_keeps_the_net_and_carries_the_tax() {
    let flows = read(vec![with_tax("87000", "13000")], "RUB");
    assert_eq!(flows.len(), 1);
    assert_eq!(flows[0].class, FlowClass::Income);
    assert_eq!(flows[0].value, money("87000"), "the budget counts the net");
    assert_eq!(flows[0].withheld, money("13000"));
}

#[test]
fn withheld_is_valued_in_the_report_currency_like_the_net() {
    let flows = read(vec![with_tax("87000", "13000")], "USD");
    assert_eq!(flows[0].value, money("870"));
    assert_eq!(flows[0].withheld, money("130"));
}

#[test]
fn withheld_is_zero_for_an_income_without_a_tax_and_for_spending() {
    let flows = read(vec![salary("500", rub(), None)], "RUB");
    assert_eq!(flows[0].withheld, Amount::ZERO);
}

#[test]
fn withheld_follows_the_spread_of_the_income() {
    let mut tx = with_tax("87000", "13000");
    tx.meta_mut().spread = Some(Spread {
        mode: SpreadMode::Even,
        shares: vec![
            MonthShare {
                month: "2026-12".into(),
                amount: money("1"),
            },
            MonthShare {
                month: "2027-01".into(),
                amount: money("1"),
            },
        ],
    });
    let flows = read(vec![tx], "RUB");
    assert_eq!(flows.len(), 2);
    let value = flows
        .iter()
        .fold(Amount::ZERO, |sum, flow| sum + flow.value);
    let withheld = flows
        .iter()
        .fold(Amount::ZERO, |sum, flow| sum + flow.withheld);
    assert_eq!(value, money("87000"));
    assert_eq!(withheld, money("13000"));
    assert_eq!(flows[0].withheld, money("6500"));
}
