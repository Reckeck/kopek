//! The cost of a payment in another currency (card-fx D5): the spec's example with its numbers, the fee in the paid
//! asset and in another one, a gain, no market rate, cashback that arrived against the one still awaited.

use std::collections::HashMap;

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{
    AssetRef, Chain, CryptoHistory, DeviceSecrets, ExpectedItem, ExpectedKind, ExpectedState, Fee,
    FxPoint, KindDetails, PaymentTx, PricePoint, PriceStamp, ReceiptAmount, Transaction, TxMeta,
    VaultDoc,
};
use kopek_testkit::builders::topup;

use crate::books::{Books, BooksSource};
use crate::valuation::ValuationCurve;

use crate::payment_cost::{PaymentCost, payment_cost};

struct Source(VaultDoc);

impl BooksSource for Source {
    fn doc(&self) -> &VaultDoc {
        &self.0
    }
    fn base_and_fx(&self) -> (String, Amount) {
        ("USD".into(), Amount::from(1))
    }
    fn price_usd_for(&self, _asset_key: &str) -> Amount {
        Amount::from(1)
    }
    fn price_base_for(&self, _asset_key: &str, _fx: Amount) -> Amount {
        Amount::from(1)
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

fn amount(raw: &str) -> Amount {
    Amount::parse(raw).unwrap()
}

fn usdt() -> AssetRef {
    AssetRef::crypto("USDT", "Tether", Some("tether"), Chain::Ethereum)
}

fn purchase(paid: &str, fee: Option<(AssetRef, &str)>) -> Transaction {
    let mut meta = TxMeta::new("lunch");
    meta.id = "p1".into();
    meta.timestamp = "2026-12-01T12:00:00Z".into();
    meta.receipt = Some(ReceiptAmount {
        amount: amount("1200"),
        currency: "thb".into(),
        estimated: false,
    });
    Transaction::Payment(PaymentTx {
        meta,
        store_id: "card".into(),
        asset: usdt(),
        amount: amount(paid),
        fee: fee.map(|(asset, raw)| Fee {
            asset,
            amount: amount(raw),
            price: PriceStamp::default(),
        }),
        to: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
    })
}

fn cashback_income(raw: &str) -> Transaction {
    let mut tx = topup("card", raw);
    tx.meta_mut().id = "c1".into();
    tx.meta_mut().cashback_for = Some("p1".into());
    tx.meta_mut().timestamp = "2026-12-02T12:00:00Z".into();
    if let Transaction::Topup(inner) = &mut tx {
        inner.asset = usdt();
    }
    tx
}

fn expected_cashback(raw: &str) -> ExpectedItem {
    ExpectedItem {
        id: "e1".into(),
        kind: ExpectedKind::Income,
        from: None,
        to_store_id: "card".into(),
        asset: usdt(),
        amount: amount(raw),
        earliest: "2026-12-20".into(),
        latest: "2026-12-30".into(),
        state: ExpectedState::Planned,
        reserve: false,
        settled_tx_id: None,
        source: None,
        purchase_tx_id: Some("p1".into()),
        note: String::new(),
        created_at: "2026-12-01T00:00:00Z".into(),
    }
}

fn doc(rated: bool, transactions: Vec<Transaction>, expected: Vec<ExpectedItem>) -> VaultDoc {
    let mut doc = VaultDoc {
        transactions,
        expected,
        ..VaultDoc::default()
    };
    if rated {
        doc.fx_cache.push(FxPoint {
            currency: "thb".into(),
            per_usd: amount("33.3"),
            ts: "2026-12-01T00:00:00Z".into(),
            source: "test".into(),
        });
        doc.price_cache.push(PricePoint {
            asset_key: "coin:tether".into(),
            value_usd: amount("1"),
            ts: "2026-12-01T00:00:00Z".into(),
            source: "test".into(),
            change_24h_pct: None,
        });
    }
    doc
}

fn cost_of(doc: VaultDoc) -> PaymentCost {
    let source = Source(doc);
    let books = Books::new(&source);
    let tx = source.0.transactions[0].clone();
    payment_cost(&books, &tx).unwrap()
}

fn near(value: Amount, expected: &str, places: u32) {
    assert_eq!(value.round(places), amount(expected), "{value}");
}

#[test]
fn the_spec_example_with_its_numbers() {
    let cost = cost_of(doc(
        true,
        vec![purchase("36.80", None), cashback_income("0.736")],
        vec![],
    ));
    assert_eq!(cost.charged, amount("36.80"));
    near(cost.fair.unwrap(), "36.04", 2);
    let loss = cost.loss.unwrap();
    near(loss.total.paid, "0.76", 2);
    near(loss.total.price.unwrap(), "25.4", 1);
    near(loss.percent, "2.1", 1);
    assert_eq!(loss.fee.paid, Amount::ZERO);
    near(loss.rate.paid, "0.76", 2);
    near(cost.back.paid, "0.74", 2);
    near(cost.back.price.unwrap(), "24.5", 1);
    near(cost.net.price.unwrap(), "1200.9", 1);
    near(cost.net_loss.unwrap().price.unwrap(), "0.9", 1);
    assert_eq!(cost.awaited.paid, Amount::ZERO);
    assert_eq!(cost.price_currency, "thb");
}

#[test]
fn a_fee_in_the_paid_asset_is_the_commission_part_of_the_loss() {
    let cost = cost_of(doc(
        true,
        vec![purchase("36.00", Some((usdt(), "0.80")))],
        vec![],
    ));
    assert_eq!(cost.charged, amount("36.80"));
    let loss = cost.loss.unwrap();
    near(loss.total.paid, "0.76", 2);
    assert_eq!(loss.fee.paid, amount("0.80"));
    near(loss.rate.paid, "-0.04", 2);
    assert_eq!(loss.total.paid, loss.fee.paid + loss.rate.paid);
}

#[test]
fn a_fee_in_another_asset_is_converted_to_the_paid_asset() {
    let baht = AssetRef::fiat("THB", "Thai Baht");
    let cost = cost_of(doc(
        true,
        vec![purchase("36.00", Some((baht, "26.64")))],
        vec![],
    ));
    near(cost.fee, "0.8", 4);
    near(cost.charged, "36.8", 4);
    near(cost.loss.unwrap().fee.paid, "0.8", 4);
}

#[test]
fn a_better_than_market_rate_is_a_negative_loss_never_clamped() {
    let cost = cost_of(doc(true, vec![purchase("35.00", None)], vec![]));
    let loss = cost.loss.unwrap();
    near(loss.total.paid, "-1.04", 2);
    assert!(loss.total.price.unwrap().is_negative());
    assert!(loss.percent.is_negative());
}

#[test]
fn without_a_market_rate_only_the_price_the_charge_and_the_effective_rate_remain() {
    let cost = cost_of(doc(
        false,
        vec![purchase("36.80", None), cashback_income("0.736")],
        vec![],
    ));
    assert_eq!(cost.market, None);
    assert_eq!(cost.fair, None);
    assert_eq!(cost.loss, None);
    assert_eq!(cost.net_loss, None);
    assert_eq!(cost.price, amount("1200"));
    assert_eq!(cost.charged, amount("36.80"));
    near(cost.effective.unwrap(), "32.6087", 4);
    assert_eq!(cost.back.price, None);
    near(cost.net.paid, "36.064", 3);
}

#[test]
fn arrived_cashback_reduces_the_cost_and_the_awaited_one_is_shown_apart() {
    let arrived = cost_of(doc(
        true,
        vec![purchase("36.80", None), cashback_income("0.50")],
        vec![expected_cashback("0.20")],
    ));
    assert_eq!(arrived.back.paid, amount("0.50"));
    assert_eq!(arrived.awaited.paid, amount("0.20"));
    assert_eq!(
        arrived.net.paid,
        amount("36.30"),
        "only the arrived one is netted"
    );
    let waiting = cost_of(doc(
        true,
        vec![purchase("36.80", None)],
        vec![expected_cashback("0.74")],
    ));
    assert_eq!(waiting.back.paid, Amount::ZERO);
    assert_eq!(waiting.awaited.paid, amount("0.74"));
    assert_eq!(waiting.net.paid, amount("36.80"));
}

#[test]
fn only_a_payment_with_a_receipt_has_a_cost() {
    let plain = {
        let mut tx = purchase("36.80", None);
        tx.meta_mut().receipt = None;
        tx
    };
    let source = Source(doc(true, vec![plain.clone(), topup("card", "5")], vec![]));
    let books = Books::new(&source);
    assert!(payment_cost(&books, &plain).is_none());
    assert!(payment_cost(&books, &source.0.transactions[1]).is_none());
}

#[test]
fn an_estimate_is_flagged() {
    let mut tx = purchase("36.80", None);
    tx.meta_mut().receipt.as_mut().unwrap().estimated = true;
    assert!(cost_of(doc(true, vec![tx], vec![])).estimated);
}

#[test]
fn an_accrual_in_an_asset_without_a_rate_is_left_out_and_counted() {
    let mut odd = cashback_income("5");
    if let Transaction::Topup(inner) = &mut odd {
        inner.asset = AssetRef::fiat("XYZ", "Nowhere");
    }
    let cost = cost_of(doc(
        true,
        vec![purchase("36.80", None), cashback_income("0.50"), odd],
        vec![],
    ));
    assert_eq!(cost.back.paid, amount("0.50"), "the sum is unchanged");
    assert_eq!(cost.cashback_unrated, 1);
    let clean = cost_of(doc(true, vec![purchase("36.80", None)], vec![]));
    assert_eq!(clean.cashback_unrated, 0);
}
