//! The period term of the operations filter (spec op-period I3, Q17, R3).

use std::collections::{HashMap, HashSet};

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{
    AccountRef, AdjustmentLine, AdjustmentTx, AssetRef, CryptoHistory, DeviceSecrets, KindDetails,
    OpPeriod, PaymentTx, PeriodKind, PriceStamp, Store, StoreKind, TopupTx, Transaction,
    TransferTx, TxMeta, VaultDoc,
};

use super::*;
use crate::books::BooksSource;
use crate::valuation::ValuationCurve;

struct Source(VaultDoc);

impl BooksSource for Source {
    fn doc(&self) -> &VaultDoc {
        &self.0
    }
    fn base_and_fx(&self) -> (String, Amount) {
        ("RUB".into(), Amount::from(1))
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

struct NoSources;

impl FilterSources for NoSources {
    fn realized_tx_ids(&self, _scope: Option<&HashSet<String>>) -> HashSet<String> {
        HashSet::new()
    }
    fn tx_ids_with_attachments(&self) -> Vec<String> {
        Vec::new()
    }
    fn unpriced_tx_ids(&self) -> HashSet<String> {
        HashSet::new()
    }
    fn property_tx_ids(&self, _property_id: &str) -> HashSet<String> {
        HashSet::new()
    }
}

fn income(id: &str, timestamp: &str, period: Option<(&str, &str)>) -> Transaction {
    let mut meta = TxMeta::new("income");
    meta.id = id.into();
    meta.timestamp = timestamp.into();
    meta.period = period.map(|(start, end)| OpPeriod {
        kind: PeriodKind::Range,
        start: start.into(),
        end: end.into(),
    });
    Transaction::Topup(TopupTx {
        meta,
        store_id: "card".into(),
        asset: AssetRef::fiat("RUB", "Rouble"),
        amount: Amount::parse("100").unwrap(),
        fee: None,
        from: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
        parts: Vec::new(),
        distribution: None,
    })
}

fn source() -> Source {
    let mut store = Store::new("card", StoreKind::Bank, "#000");
    store.id = "card".into();
    Source(VaultDoc {
        stores: vec![store],
        transactions: vec![
            income(
                "late",
                "2026-11-05T09:00:00Z",
                Some(("2026-10-16", "2026-10-31")),
            ),
            income("plain", "2026-11-20T09:00:00Z", None),
            income("old", "2026-09-01T09:00:00Z", None),
        ],
        ..VaultDoc::default()
    })
}

fn ids(filter: &TxFilter) -> Vec<String> {
    let source = source();
    let books = Books::new(&source);
    list_transactions(&books, &NoSources, filter, "UTC")
        .unwrap()
        .iter()
        .map(|tx| tx.meta().id.clone())
        .collect()
}

fn span(from: &str, to: &str) -> TxFilter {
    TxFilter {
        period: Some(PeriodFilter {
            from: from.into(),
            to: to.into(),
        }),
        ..TxFilter::default()
    }
}

#[test]
fn an_operation_for_october_paid_in_november_matches_october_only() {
    assert_eq!(ids(&span("2026-10-01", "2026-10-31")), ["late"]);
    assert!(!ids(&span("2026-11-01", "2026-11-15")).contains(&"late".to_string()));
}

#[test]
fn without_a_period_the_month_of_the_date_counts() {
    assert_eq!(ids(&span("2026-11-01", "2026-11-02")), ["plain"]);
    assert_eq!(ids(&span("2026-09-30", "2026-09-30")), ["old"]);
}

#[test]
fn the_period_and_the_date_filter_combine_by_and() {
    let filter = TxFilter {
        from: Some("2026-11-10".into()),
        ..span("2026-10-01", "2026-11-30")
    };
    assert_eq!(ids(&filter), ["plain"]);
}

#[test]
fn the_list_stays_in_money_date_order() {
    assert_eq!(
        ids(&span("2026-09-01", "2026-11-30")),
        ["plain", "late", "old"]
    );
}

fn payment(id: &str, store: &str, symbol: &str) -> Transaction {
    let mut meta = TxMeta::new("pay");
    meta.id = id.into();
    meta.timestamp = "2026-11-10T09:00:00Z".into();
    Transaction::Payment(PaymentTx {
        meta,
        store_id: store.into(),
        asset: AssetRef::fiat(symbol, symbol),
        amount: Amount::parse("5").unwrap(),
        fee: None,
        to: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
    })
}

fn transfer_between(id: &str, from: &str, to: &str) -> Transaction {
    let mut meta = TxMeta::new("move");
    meta.id = id.into();
    meta.timestamp = "2026-11-10T09:00:00Z".into();
    Transaction::Transfer(TransferTx {
        meta,
        from: AccountRef::Store(from.into()),
        to: AccountRef::Store(to.into()),
        asset: AssetRef::fiat("RUB", "RUB"),
        amount: Amount::parse("3").unwrap(),
        fee: None,
        network: None,
        tx_hash: None,
        debt: None,
        price: PriceStamp::default(),
    })
}

fn cash_source() -> Source {
    let stores = ["cash", "card"].map(|id| {
        let mut store = Store::new(id, StoreKind::Bank, "#000");
        store.id = id.into();
        store
    });
    Source(VaultDoc {
        stores: stores.to_vec(),
        transactions: vec![
            payment("cash-usd", "cash", "USD"),
            payment("cash-rub", "cash", "RUB"),
            payment("card-usd", "card", "USD"),
        ],
        ..VaultDoc::default()
    })
}

fn cash_ids(filter: &TxFilter) -> Vec<String> {
    let source = cash_source();
    let books = Books::new(&source);
    let mut found: Vec<String> = list_transactions(&books, &NoSources, filter, "UTC")
        .unwrap()
        .iter()
        .map(|tx| tx.meta().id.clone())
        .collect();
    found.sort();
    found
}

#[test]
fn an_asset_keeps_operations_with_a_leg_in_it_any_case() {
    let usd = TxFilter {
        asset: Some("usd".into()),
        ..TxFilter::default()
    };
    assert_eq!(cash_ids(&usd), ["card-usd", "cash-usd"]);
}

#[test]
fn an_asset_with_a_wallet_means_that_wallets_currency() {
    let filter = TxFilter {
        scope: StoreScope::store("cash", true),
        asset: Some("USD".into()),
        ..TxFilter::default()
    };
    assert_eq!(cash_ids(&filter), ["cash-usd"]);
    let empty = TxFilter {
        asset: Some(String::new()),
        ..TxFilter::default()
    };
    assert_eq!(cash_ids(&empty).len(), 3, "an empty asset is no filter");
}

/// Owner, 29.11: «Без категории · 1 из 23» offered a correction, and saving a category on it failed
/// («a correction is neither income nor spending»). A correction never takes a category, so it is
/// not «without a category» either; nor is a transfer, whose form has no category.
#[test]
fn without_a_category_leaves_out_corrections_and_transfers() {
    let mut uncategorized = payment("plain", "card", "RUB");
    uncategorized.meta_mut().categories.clear();
    let mut meta = TxMeta::new("fix");
    meta.id = "fix".into();
    meta.timestamp = "2026-11-10T09:00:00Z".into();
    let correction = Transaction::Adjustment(AdjustmentTx {
        meta,
        store_id: "card".into(),
        lines: vec![AdjustmentLine {
            asset: AssetRef::fiat("RUB", "RUB"),
            before: Amount::parse("10").unwrap(),
            after: Amount::parse("7").unwrap(),
            price: PriceStamp::default(),
        }],
        fee: None,
    });
    let stores = ["card", "cash"].map(|id| {
        let mut store = Store::new(id, StoreKind::Bank, "#000");
        store.id = id.into();
        store
    });
    let source = Source(VaultDoc {
        stores: stores.to_vec(),
        transactions: vec![
            uncategorized,
            correction,
            transfer_between("move", "card", "cash"),
        ],
        ..VaultDoc::default()
    });
    let books = Books::new(&source);
    let filter = TxFilter {
        category: Some(String::new()),
        ..TxFilter::default()
    };
    let found: Vec<String> = list_transactions(&books, &NoSources, &filter, "UTC")
        .unwrap()
        .iter()
        .map(|tx| tx.meta().id.clone())
        .collect();
    assert_eq!(found, ["plain"]);
}

mod newest_first {
    use super::*;

    fn at(id: &str, timestamp: &str) -> Transaction {
        let mut tx = payment(id, "card", "RUB");
        tx.meta_mut().timestamp = timestamp.into();
        tx
    }

    #[test]
    fn the_same_minute_puts_the_one_added_later_first() {
        let mut txs = vec![
            at("first", "2026-11-29T10:14:00.000Z"),
            at("second", "2026-11-29T10:14:00.000Z"),
        ];
        sort_newest_first(&mut txs);
        assert_eq!(txs[0].meta().id, "second");
    }

    #[test]
    fn milliseconds_compare_as_time_not_as_text() {
        let mut txs = vec![
            at("later", "2026-11-29T10:14:37.123Z"),
            at("earlier", "2026-11-29T10:14:37Z"),
        ];
        sort_newest_first(&mut txs);
        assert_eq!(txs[0].meta().id, "later");
    }
}
