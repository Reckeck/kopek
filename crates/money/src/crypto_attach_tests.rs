//! A purchase the user attached to an outgoing move (card-fx D18): invented values only.

use kopek_model::{
    AttachedPurchase, Chain, CryptoAccount, CryptoAsset, CryptoDirection, CryptoLeg,
    CryptoOverride, CryptoPurchase, CryptoTx, CryptoTxKind, TrackingRef, Transaction, VaultDoc,
};

use crate::books::Books;
use crate::crypto_attach::PurchaseLens;
use crate::crypto_purchases::Counted;
use crate::crypto_purchases_tests::{Source, amount, leg, purchase, record, vault};
use crate::payment_cost::payment_cost;

const OUTSIDE: &str = "0xaaaa000000000000000000000000000000000001";
const OWN_B: &str = "0xbbbb000000000000000000000000000000000002";

fn attached(price: &str, currency: &str, shop: Option<&str>) -> AttachedPurchase {
    AttachedPurchase {
        price: amount(price),
        price_currency: currency.into(),
        shop: shop.map(Into::into),
    }
}

fn outgoing(id: &str, to: &str) -> CryptoTx {
    CryptoTx {
        id: id.into(),
        chain: Chain::Ethereum,
        account_id: "acc-1".into(),
        time: "2026-11-10T10:00:00Z".into(),
        block: Some(1),
        from: "0xme".into(),
        to: to.into(),
        legs: vec![CryptoLeg {
            direction: CryptoDirection::Out,
            asset: CryptoAsset::Token(kopek_model::TokenId::new(Chain::Fiat, "USDT")),
            amount: amount("30"),
            counterparty: Some(to.into()),
        }],
        gas: None,
        protocol: None,
        method: None,
        kind: CryptoTxKind::Transfer,
        raw: None,
        purchase: None,
        tracking: TrackingRef::ChainTx {
            chain: Chain::Ethereum,
            hash: format!("0x{id}"),
        },
    }
}

fn with_attachment(mut doc: VaultDoc, event_id: &str, user: AttachedPurchase) -> VaultDoc {
    let mut fix = record(event_id, &[]);
    fix.attached = Some(user);
    doc.crypto_overrides.push(fix);
    doc
}

#[test]
fn an_outgoing_move_with_an_attached_price_is_a_purchase_valued_by_its_coins() {
    let mut doc = vault();
    doc.crypto_events.push(outgoing("ev-1", OUTSIDE));
    let doc = with_attachment(
        doc,
        "ev-1",
        attached("1050", "THB", Some("  Invented Shop ")),
    );
    let source = Source(doc);
    let books = Books::new(&source);
    let derived = books.crypto_purchases().payment("ev-1").expect("counted");
    let Transaction::Payment(payment) = derived else {
        panic!("a payment")
    };
    assert_eq!(
        (payment.amount, payment.asset.symbol.as_str()),
        (amount("30"), "USD")
    );
    let cost = payment_cost(&books, derived).expect("a cost");
    assert_eq!(cost.price, amount("1050"));
    assert_eq!(cost.price_currency, "thb");
    let fact = &books.crypto_purchases().facts["ev-1"];
    assert!(fact.price_from_user && fact.shop_from_user);
    assert_eq!(fact.counted, Counted::Yes);
}

#[test]
fn the_user_price_and_shop_win_over_the_sources_and_the_rest_stays() {
    let mut doc = vault();
    doc.crypto_events.push(crate::crypto_purchases_tests::event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Source Cafe", Some("5812")),
        vec![leg("USDT", "102", CryptoDirection::Out)],
    ));
    let doc = with_attachment(doc, "card:A", attached("2000", "THB", Some("My Cafe")));
    let source = Source(doc);
    let lens = PurchaseLens::new(&source.0);
    let effective = lens.purchase_of(&source.0.crypto_events[0]).unwrap();
    let CryptoPurchase {
        price,
        shop,
        mcc,
        fee,
        charged,
        ..
    } = effective.purchase;
    assert_eq!(price, Some(amount("2000")));
    assert_eq!(shop.as_deref(), Some("My Cafe"));
    assert_eq!(mcc.as_deref(), Some("5812"));
    assert_eq!((fee, charged), (Some(amount("2")), Some(amount("102"))));
}

#[test]
fn an_attachment_without_a_shop_keeps_the_sources_shop() {
    let mut doc = vault();
    doc.crypto_events.push(crate::crypto_purchases_tests::event(
        "card:A",
        "2026-11-10T10:00:00Z",
        purchase("Source Cafe", None),
        vec![leg("USDT", "102", CryptoDirection::Out)],
    ));
    let doc = with_attachment(doc, "card:A", attached("2000", "THB", None));
    let lens = PurchaseLens::new(&doc);
    let effective = lens.purchase_of(&doc.crypto_events[0]).unwrap();
    assert_eq!(effective.purchase.shop.as_deref(), Some("Source Cafe"));
    assert!(effective.price_from_user && !effective.shop_from_user);
}

#[test]
fn only_a_plain_outgoing_move_to_somewhere_else_can_take_a_purchase() {
    let mut doc = vault();
    doc.crypto_accounts.push(CryptoAccount::new(
        "acc-2",
        "Second",
        Chain::Ethereum,
        OWN_B,
        "2026-11-01T00:00:00Z",
    ));
    let mut incoming = outgoing("in", OUTSIDE);
    incoming.legs[0].direction = CryptoDirection::In;
    let mut swap = outgoing("swap", OUTSIDE);
    swap.kind = CryptoTxKind::Swap;
    let mut mixed = outgoing("mixed", OUTSIDE);
    mixed.legs.push(CryptoLeg {
        direction: CryptoDirection::In,
        ..mixed.legs[0].clone()
    });
    let opening = outgoing("copen:acc-1:x", OUTSIDE);
    let own_move = outgoing("own", &OWN_B.to_uppercase().replace("0X", "0x"));
    let fine = outgoing("fine", OUTSIDE);
    let events = [incoming, swap, mixed, opening, own_move, fine];
    let doc_events = events.to_vec();
    doc.crypto_events = doc_events;
    let lens = PurchaseLens::new(&doc);
    let verdicts: Vec<(&str, bool)> = doc
        .crypto_events
        .iter()
        .map(|event| (event.id.as_str(), lens.can_attach(event)))
        .collect();
    assert_eq!(
        verdicts,
        vec![
            ("in", false),
            ("swap", false),
            ("mixed", false),
            ("copen:acc-1:x", false),
            ("own", false),
            ("fine", true)
        ]
    );
}

#[test]
fn an_attachment_on_a_move_that_is_no_longer_attachable_is_ignored() {
    let mut doc = vault();
    let mut swap = outgoing("ev-1", OUTSIDE);
    swap.kind = CryptoTxKind::Swap;
    doc.crypto_events.push(swap);
    let doc = with_attachment(doc, "ev-1", attached("1050", "THB", None));
    let source = Source(doc);
    assert!(Books::new(&source).crypto_purchases().facts.is_empty());
}

#[test]
fn an_attached_purchase_follows_the_same_rules_as_a_card_purchase() {
    let mut doc = vault();
    for id in ["hidden", "shop-a", "shop-b"] {
        doc.crypto_events.push(outgoing(id, OUTSIDE));
    }
    doc.crypto_events[1].time = "2026-11-11T10:00:00Z".into();
    doc.crypto_events[2].time = "2026-11-12T10:00:00Z".into();
    let mut doc = doc;
    for id in ["hidden", "shop-a", "shop-b"] {
        let mut fix = record(id, &[]);
        fix.attached = Some(attached("100", "THB", Some("Invented Shop")));
        doc.crypto_overrides.push(fix);
    }
    doc.crypto_overrides[0].hidden = true;
    doc.crypto_overrides[1].categories = vec!["groceries".into()];
    let source = Source(doc);
    let spending = Books::new(&source).crypto_purchases().clone();
    assert_eq!(spending.facts["hidden"].counted, Counted::Hidden);
    assert_eq!(
        spending.payment("shop-b").unwrap().meta().categories,
        vec!["groceries".to_string()],
        "the shop's last category"
    );
    assert!(spending.guessed.contains("shop-b"));
    let in_use = crate::rates::fx_currencies_in_use(&Books::new(&source));
    assert!(in_use.contains("thb"));
    let gaps = crate::rates::purchase_fx_gaps(&source.0);
    assert_eq!(
        gaps.len(),
        3,
        "THB has no rate on the days of the attached purchases"
    );
}

#[test]
fn a_correction_with_only_an_attachment_marks_the_operation_corrected() {
    let mut fix: CryptoOverride = record("ev-1", &[]);
    assert!(!fix.corrects_the_operation());
    fix.attached = Some(attached("1", "THB", None));
    assert!(fix.corrects_the_operation());
}
