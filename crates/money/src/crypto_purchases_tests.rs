//! The card purchases of the crypto module as spending (card-fx D13-D17): invented values only.

use std::collections::HashMap;

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{
    AssetRef, Category, CategoryGroup, Chain, CryptoAccount, CryptoAsset, CryptoDirection,
    CryptoHistory, CryptoLeg, CryptoOverride, CryptoPurchase, CryptoTx, CryptoTxKind,
    DeviceSecrets, FxPoint, PurchaseState, Purpose, Store, StoreKind, TokenId, TrackingRef,
    Transaction, VaultDoc,
};

use crate::books::{Books, BooksSource};
use crate::crypto_purchases::PurchaseSpending;
use crate::payment_cost::payment_cost;
use crate::valuation::ValuationCurve;
use crate::worth::{FlowClass, classify_flow};

pub(crate) struct Source(pub(crate) VaultDoc);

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

pub(crate) fn amount(raw: &str) -> Amount {
    Amount::parse(raw).unwrap()
}

pub(crate) fn leg(ticker: &str, quantity: &str, direction: CryptoDirection) -> CryptoLeg {
    CryptoLeg {
        direction,
        asset: CryptoAsset::Token(TokenId::new(Chain::Fiat, ticker)),
        amount: amount(quantity),
        counterparty: None,
    }
}

pub(crate) fn purchase(shop: &str, mcc: Option<&str>) -> CryptoPurchase {
    CryptoPurchase {
        price: Some(amount("3465")),
        price_currency: Some("THB".into()),
        network_amount: Some(amount("100")),
        fee: Some(amount("2")),
        charged: Some(amount("102")),
        charged_currency: Some("USD".into()),
        shop: Some(shop.into()),
        country: None,
        city: None,
        mcc: mcc.map(Into::into),
        points: None,
        state: PurchaseState::Cleared,
    }
}

pub(crate) fn event(
    id: &str,
    time: &str,
    purchase: CryptoPurchase,
    legs: Vec<CryptoLeg>,
) -> CryptoTx {
    CryptoTx {
        id: id.into(),
        chain: Chain::Fiat,
        account_id: "acc-1".into(),
        time: time.into(),
        block: None,
        from: String::new(),
        to: String::new(),
        legs,
        gas: None,
        protocol: None,
        method: None,
        kind: CryptoTxKind::Transfer,
        raw: None,
        purchase: Some(purchase),
        tracking: TrackingRef::ExchangeHistory {
            exchange: "bybit".into(),
            exec_id: id.into(),
        },
    }
}

pub(crate) fn legs_of_102() -> Vec<CryptoLeg> {
    vec![
        leg("USDT", "60", CryptoDirection::Out),
        leg("USDC", "42", CryptoDirection::Out),
    ]
}

pub(crate) fn record(event_id: &str, categories: &[&str]) -> CryptoOverride {
    CryptoOverride {
        id: format!("ov-{event_id}"),
        event_id: event_id.into(),
        kind: None,
        comment: None,
        categories: categories.iter().map(|key| (*key).into()).collect(),
        flow_id: None,
        contact_id: None,
        not_exchange: false,
        hidden: false,
        fiat_tx_id: None,
        attached: None,
        updated_at: "2026-11-10T10:00:00Z".into(),
    }
}

/// A vault with the card's wallet (counted in the budget), the module's account and the default categories.
pub(crate) fn vault() -> VaultDoc {
    let mut doc = VaultDoc::default();
    let mut wallet = Store::new("Card", StoreKind::Exchange, "blue");
    wallet.id = "wallet".into();
    wallet.purpose = Purpose::Everyday;
    wallet.crypto_account_id = Some("acc-1".into());
    doc.stores.push(wallet);
    doc.crypto_accounts.push(CryptoAccount::new(
        "acc-1",
        "Card",
        Chain::Fiat,
        "card",
        "2026-11-01T00:00:00Z",
    ));
    doc.categories = kopek_model::default_categories();
    doc.fx_cache.push(FxPoint {
        currency: "thb".into(),
        per_usd: amount("35"),
        ts: "2026-11-01T00:00:00Z".into(),
        source: "test".into(),
    });
    doc
}

pub(crate) fn spending(doc: VaultDoc) -> (PurchaseSpending, Source) {
    let source = Source(doc);
    let spending = Books::new(&source).crypto_purchases().clone();
    (spending, source)
}

fn categories_of(spending: &PurchaseSpending, id: &str) -> Vec<String> {
    spending.payment(id).unwrap().meta().categories.clone()
}

#[test]
fn a_thb_purchase_paid_with_two_coins_is_a_payment_of_the_wallet_with_the_card_fee() {
    let mut doc = vault();
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", None),
        legs_of_102(),
    ));
    let source = Source(doc);
    let books = Books::new(&source);
    let derived = books
        .crypto_purchases()
        .payment("card:A")
        .expect("counted")
        .clone();
    let Transaction::Payment(payment) = &derived else {
        panic!("a payment")
    };
    assert_eq!(payment.store_id, "wallet");
    assert_eq!(payment.asset.symbol, "USD");
    assert_eq!(payment.amount, amount("100"));
    assert_eq!(payment.fee.as_ref().unwrap().amount, amount("2"));
    assert_eq!(classify_flow(source.doc(), &derived), FlowClass::Daily);
    let cost = payment_cost(&books, &derived).expect("a cost");
    assert_eq!(cost.charged, amount("102"));
    assert_eq!(cost.price, amount("3465"));
    let loss = cost.loss.expect("a market rate exists");
    assert_eq!(loss.total.paid, amount("3"));
    assert_eq!(loss.fee.paid, amount("2"));
    assert_eq!(loss.rate.paid, amount("1"));
}

#[test]
fn coins_without_a_price_fall_back_to_the_card_charge() {
    let mut doc = vault();
    let legs = vec![leg("OBSCURE", "9000", CryptoDirection::Out)];
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", None),
        legs,
    ));
    let (spending, _) = spending(doc);
    let Transaction::Payment(payment) = spending.payment("card:A").unwrap() else {
        panic!("a payment")
    };
    assert_eq!(
        (payment.amount, payment.asset.symbol.as_str()),
        (amount("100"), "USD")
    );
    assert_eq!(payment.fee.as_ref().unwrap().amount, amount("2"));
}

#[test]
fn a_purchase_without_coins_or_a_charge_is_counted_apart() {
    let mut doc = vault();
    let mut bare = purchase("Invented Cafe", None);
    (bare.charged, bare.network_amount) = (None, None);
    doc.crypto_events
        .push(event("card:A", "2026-11-10T10:00:00Z", bare, Vec::new()));
    let (spending, _) = spending(doc);
    assert!(spending.payments.is_empty());
    assert_eq!(spending.unvalued, 1);
}

#[test]
fn an_account_no_wallet_shows_is_not_counted_and_is_said() {
    let mut doc = vault();
    doc.stores[0].crypto_account_id = None;
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", None),
        legs_of_102(),
    ));
    let (spending, _) = spending(doc);
    assert!(spending.payments.is_empty());
    assert_eq!(spending.unplaced, 1);
}

#[test]
fn the_users_category_beats_the_shops_last_one_which_beats_the_mcc() {
    let mut doc = vault();
    for (id, day) in [
        ("card:old", "01"),
        ("card:own", "02"),
        ("card:shop", "03"),
        ("card:mcc", "04"),
    ] {
        let shop = if id == "card:mcc" {
            "Other Place"
        } else {
            "Invented Cafe"
        };
        doc.crypto_events.push(event(
            id,
            &format!("2026-11-{day}T10:00:00Z"),
            purchase(shop, Some("5812")),
            legs_of_102(),
        ));
    }
    doc.crypto_overrides.push(record("card:old", &["gifts"]));
    doc.crypto_overrides.push(record("card:own", &["pets"]));
    let (spending, _) = spending(doc);
    assert_eq!(categories_of(&spending, "card:own"), vec!["pets"]);
    assert!(!spending.guessed.contains("card:own"));
    assert_eq!(
        categories_of(&spending, "card:shop"),
        vec!["pets"],
        "the shop's latest given category"
    );
    assert!(spending.guessed.contains("card:shop"));
    assert_eq!(categories_of(&spending, "card:mcc"), vec!["food_delivery"]);
    assert!(spending.guessed.contains("card:mcc"));
}

#[test]
fn the_shop_is_compared_trimmed_and_ignoring_case() {
    let mut doc = vault();
    doc.crypto_events.push(event(
        "card:old",
        "2026-11-01T10:00:00Z",
        purchase("INVENTED cafe ", None),
        legs_of_102(),
    ));
    doc.crypto_events.push(event(
        "card:new",
        "2026-11-02T10:00:00Z",
        purchase(" Invented Cafe", None),
        legs_of_102(),
    ));
    doc.crypto_overrides.push(record("card:old", &["gifts"]));
    let (spending, _) = spending(doc);
    assert_eq!(categories_of(&spending, "card:new"), vec!["gifts"]);
}

#[test]
fn a_guess_names_only_an_expense_category_the_vault_has() {
    let mut doc = vault();
    doc.categories
        .retain(|category| category.key != "food_delivery");
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", Some("5812")),
        legs_of_102(),
    ));
    doc.crypto_events.push(event(
        "card:B",
        "2026-11-11T10:00:00Z",
        purchase("Other Place", Some("5411")),
        legs_of_102(),
    ));
    doc.categories
        .retain(|category| category.key != "groceries");
    doc.categories
        .push(Category::builtin("groceries", CategoryGroup::Income));
    let (spending, _) = spending(doc);
    assert!(
        categories_of(&spending, "card:A").is_empty(),
        "the vault lacks the key"
    );
    assert!(
        categories_of(&spending, "card:B").is_empty(),
        "the key is not an expense there"
    );
    assert!(spending.guessed.is_empty());
}

#[test]
fn a_purchase_pointed_at_a_hand_made_payment_is_counted_once_by_the_payment() {
    let mut doc = vault();
    let mut meta = kopek_model::TxMeta::new("lunch");
    meta.id = "hand".into();
    let payment = Transaction::Payment(kopek_model::PaymentTx {
        meta,
        store_id: "wallet".into(),
        asset: AssetRef::fiat("USD", "USD"),
        amount: amount("100"),
        fee: None,
        to: None,
        details: kopek_model::KindDetails::default(),
        price: kopek_model::PriceStamp::default(),
    });
    doc.transactions.push(payment);
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", None),
        legs_of_102(),
    ));
    let mut pointer = record("card:A", &[]);
    pointer.fiat_tx_id = Some("hand".into());
    doc.crypto_overrides.push(pointer);
    let (spending, _) = spending(doc);
    assert!(spending.payments.is_empty());
}

#[test]
fn a_pointer_at_a_payment_that_is_gone_does_not_hide_the_purchase() {
    let mut doc = vault();
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", None),
        legs_of_102(),
    ));
    let mut pointer = record("card:A", &[]);
    pointer.fiat_tx_id = Some("gone".into());
    doc.crypto_overrides.push(pointer);
    assert_eq!(spending(doc).0.payments.len(), 1);
}

#[test]
fn a_hidden_purchase_is_not_counted_and_a_pending_one_is() {
    let mut doc = vault();
    doc.crypto_events.push(event(
        "card:hidden",
        "2026-11-10T10:00:00Z",
        purchase("Invented Cafe", None),
        legs_of_102(),
    ));
    let mut pending = purchase("Invented Cafe", None);
    pending.state = PurchaseState::Pending;
    doc.crypto_events.push(event(
        "card:pending",
        "2026-11-11T10:00:00Z",
        pending,
        legs_of_102(),
    ));
    let mut hidden = record("card:hidden", &[]);
    hidden.hidden = true;
    doc.crypto_overrides.push(hidden);
    let (spending, _) = spending(doc);
    assert_eq!(spending.payments.len(), 1);
    assert!(spending.payment("card:pending").is_some());
}

#[test]
fn a_refund_is_listed_as_one_and_carries_no_fee() {
    let mut doc = vault();
    let mut back = purchase("Invented Cafe", None);
    back.state = PurchaseState::Refund;
    doc.crypto_events.push(event(
        "card-refund:R",
        "2026-12-02T10:00:00Z",
        back,
        vec![leg("USDT", "50", CryptoDirection::In)],
    ));
    let (spending, _) = spending(doc);
    assert!(spending.refunds.contains("card-refund:R"));
    let Transaction::Payment(payment) = spending.payment("card-refund:R").unwrap() else {
        panic!("a payment")
    };
    assert_eq!(
        (payment.amount, payment.fee.is_none()),
        (amount("50"), true)
    );
}

#[test]
fn a_vault_without_the_module_has_no_purchases() {
    let mut doc = VaultDoc::default();
    doc.stores
        .push(Store::new("Cash", StoreKind::Cash, "green"));
    let (spending, _) = spending(doc);
    assert!(spending.payments.is_empty());
    assert_eq!((spending.unplaced, spending.unvalued), (0, 0));
}

#[test]
fn a_price_in_the_charged_currency_is_no_conversion() {
    let mut doc = vault();
    let mut plain = purchase("Invented Cafe", None);
    (plain.price, plain.price_currency) = (Some(amount("100")), Some("USD".into()));
    doc.crypto_events.push(event(
        "card:A",
        "2026-11-10T10:00:00Z",
        plain,
        legs_of_102(),
    ));
    let source = Source(doc);
    let books = Books::new(&source);
    let derived = books.crypto_purchases().payment("card:A").unwrap();
    assert!(derived.meta().receipt.is_none());
    assert!(payment_cost(&books, derived).is_none());
}

#[test]
fn the_price_currencies_of_purchases_keep_their_rate_history_and_their_missing_days_are_listed() {
    let mut doc = vault();
    let mut jpy = purchase("Invented Cafe", None);
    jpy.price_currency = Some("JPY".into());
    doc.crypto_events
        .push(event("card:A", "2026-11-10T10:00:00Z", jpy, legs_of_102()));
    doc.crypto_events.push(event(
        "card:B",
        "2026-11-01T10:00:00Z",
        purchase("Invented Cafe", None),
        legs_of_102(),
    ));
    let source = Source(doc);
    let in_use = crate::rates::fx_currencies_in_use(&Books::new(&source));
    assert!(in_use.contains("jpy") && in_use.contains("thb"));
    let gaps = crate::rates::purchase_fx_gaps(&source.0);
    let days: Vec<String> = gaps.iter().map(|(day, _)| day.to_string()).collect();
    assert_eq!(
        days,
        vec!["2026-11-10"],
        "THB is cached for 11-01; JPY has no rate on 11-10"
    );
    assert_eq!(gaps[0].1, vec!["jpy".to_string()]);
}
