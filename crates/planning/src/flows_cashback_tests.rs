//! A purchase is valued net of its linked cashback (D10): 36 − 1 = 35, in the purchase's month and categories.

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_model::{
    AssetRef, Category, CategoryGroup, ExpectedItem, ExpectedKind, ExpectedState, FxPoint,
    KindDetails, PaymentTx, PriceStamp, Store, StoreKind, TopupTx, Transaction, TxMeta, VaultDoc,
};
use kopek_money::books::Books;
use kopek_testkit::builders::store;

use crate::flows::{Basis, Flow, flows_for_basis};
use crate::flows_basis_tests::Source;

const ZONE: &str = "Europe/Moscow";

fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
}

fn usd() -> AssetRef {
    AssetRef::fiat("USD", "US Dollar")
}

fn purchase(id: &str, raw: &str, timestamp: &str) -> Transaction {
    let mut meta = TxMeta::new("lunch");
    meta.id = id.into();
    meta.timestamp = timestamp.into();
    meta.categories = vec!["food".into()];
    Transaction::Payment(PaymentTx {
        meta,
        store_id: "card".into(),
        asset: usd(),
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

fn cashback(
    id: &str,
    purchase_id: &str,
    raw: &str,
    asset: AssetRef,
    timestamp: &str,
) -> Transaction {
    let mut meta = TxMeta::new("cashback");
    meta.id = id.into();
    meta.timestamp = timestamp.into();
    meta.categories = vec!["cashback".into()];
    meta.cashback_for = Some(purchase_id.into());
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

fn expected(purchase_id: &str, raw: &str) -> ExpectedItem {
    ExpectedItem {
        id: "exp".into(),
        kind: ExpectedKind::Income,
        from: None,
        to_store_id: "card".into(),
        asset: usd(),
        amount: money(raw),
        earliest: "2026-12-20".into(),
        latest: "2026-12-30".into(),
        state: ExpectedState::Planned,
        reserve: false,
        settled_tx_id: None,
        source: None,
        purchase_tx_id: Some(purchase_id.into()),
        note: String::new(),
        created_at: "2026-12-01T00:00:00Z".into(),
    }
}

fn read(transactions: Vec<Transaction>, items: Vec<ExpectedItem>, currency: &str) -> Vec<Flow> {
    let mut doc = VaultDoc::default();
    let mut card: Store = store("Card", StoreKind::Bank);
    card.id = "card".into();
    doc.stores.push(card);
    doc.categories = vec![
        Category::builtin("food", CategoryGroup::Daily),
        Category::builtin("cashback", CategoryGroup::Income),
    ];
    doc.fx_cache.push(FxPoint {
        currency: "thb".into(),
        per_usd: money("34"),
        ts: "2026-01-01T00:00:00Z".into(),
        source: "test".into(),
    });
    doc.transactions = transactions;
    doc.expected = items;
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let from = cal.start_of(chrono::NaiveDate::from_ymd_opt(2026, 1, 1).unwrap());
    let to = cal.start_of(chrono::NaiveDate::from_ymd_opt(2027, 1, 1).unwrap());
    flows_for_basis(&books, &cal, currency, from, to, Basis::Period)
}

fn spending(flows: &[Flow]) -> Amount {
    flows
        .iter()
        .filter(|flow| flow.class != kopek_money::worth::FlowClass::Income)
        .fold(Amount::ZERO, |sum, flow| sum + flow.value)
}

const DAY: &str = "2026-12-01T10:00:00Z";

#[test]
fn cashback_net_36_minus_1_is_35_in_the_purchase_category() {
    let flows = read(
        vec![
            purchase("p1", "36", DAY),
            cashback("c1", "p1", "1", usd(), "2026-12-20T10:00:00Z"),
        ],
        Vec::new(),
        "USD",
    );
    assert_eq!(
        flows.len(),
        1,
        "the linked cashback is not a flow of its own"
    );
    assert_eq!(flows[0].value, money("35"));
    assert_eq!(flows[0].categories, vec!["food".to_string()]);
    assert_eq!(flows[0].month, "2026-12");
}

#[test]
fn cashback_two_partial_accruals_both_reduce_the_purchase() {
    let flows = read(
        vec![
            purchase("p1", "36", DAY),
            cashback("c1", "p1", "1", usd(), "2026-12-20T10:00:00Z"),
            cashback("c2", "p1", "0.5", usd(), "2026-12-21T10:00:00Z"),
        ],
        Vec::new(),
        "USD",
    );
    assert_eq!(spending(&flows), money("34.5"));
}

#[test]
fn cashback_in_another_asset_is_valued_at_its_own_day() {
    let flows = read(
        vec![
            purchase("p1", "36", DAY),
            cashback(
                "c1",
                "p1",
                "34",
                AssetRef::fiat("THB", "Baht"),
                "2026-12-20T10:00:00Z",
            ),
        ],
        Vec::new(),
        "USD",
    );
    assert_eq!(spending(&flows), money("35"));
}

#[test]
fn cashback_bigger_than_the_purchase_floors_at_zero() {
    let flows = read(
        vec![
            purchase("p1", "5", DAY),
            cashback("c1", "p1", "9", usd(), "2026-12-20T10:00:00Z"),
        ],
        Vec::new(),
        "USD",
    );
    assert_eq!(spending(&flows), Amount::ZERO);
}

#[test]
fn cashback_with_a_receipt_amount_nets_in_the_receipt_currency() {
    let mut tx = purchase("p1", "36", DAY);
    tx.meta_mut().receipt = Some(kopek_model::ReceiptAmount {
        amount: money("1200"),
        currency: "thb".into(),
        estimated: false,
    });
    let flows = read(
        vec![tx, cashback("c1", "p1", "1", usd(), "2026-12-20T10:00:00Z")],
        Vec::new(),
        "THB",
    );
    assert_eq!(spending(&flows), money("1166"), "1200 − 1 USD at 34");
}

#[test]
fn cashback_a_dangling_link_changes_nothing_and_stays_income() {
    let flows = read(
        vec![
            purchase("p1", "36", DAY),
            cashback("c1", "gone", "1", usd(), "2026-12-20T10:00:00Z"),
        ],
        Vec::new(),
        "USD",
    );
    assert_eq!(spending(&flows), money("36"));
    assert_eq!(flows.len(), 2, "the unlinked cashback is income as before");
}

#[test]
fn cashback_expected_does_not_reduce_the_expense_while_the_q1_switch_is_off() {
    let flows = read(
        vec![purchase("p1", "36", DAY)],
        vec![expected("p1", "1")],
        "USD",
    );
    assert_eq!(spending(&flows), money("36"));
}

#[test]
fn cashback_keeps_the_purchase_spread() {
    let mut tx = purchase("p1", "36", DAY);
    tx.meta_mut().period = Some(kopek_model::OpPeriod {
        kind: kopek_model::PeriodKind::Range,
        start: "2026-11-01".into(),
        end: "2026-12-31".into(),
    });
    tx.meta_mut().spread = Some(kopek_model::Spread {
        mode: kopek_model::SpreadMode::Even,
        shares: vec![
            kopek_model::MonthShare {
                month: "2026-11".into(),
                amount: money("18"),
            },
            kopek_model::MonthShare {
                month: "2026-12".into(),
                amount: money("18"),
            },
        ],
    });
    let flows = read(
        vec![tx, cashback("c1", "p1", "2", usd(), "2027-01-05T10:00:00Z")],
        Vec::new(),
        "USD",
    );
    assert_eq!(flows.len(), 2);
    assert_eq!(spending(&flows), money("34"));
    assert_eq!(flows[0].month, "2026-11");
}
