//! Vault C: a crypto card. Three card purchases of the previous month (a cafe, a bookshop and the
//! bookshop's refund) sit in the crypto module's events, as the module's sync writes them, next to a
//! plain bank card. They are read with and without the Crypto right. Without it no shop name, price or
//! event id may appear anywhere in any answer.
//!
//! By hand, in the previous month (USD):
//!
//! * salary 3000.00 and groceries 100.00 on the bank card
//! * the cafe: 102.00 charged, paid with 60 USDT and 42 USDC, of it 2.00 the card fee: a payment of 100.00 and a fee of 2.00
//! * the bookshop: 21.00 charged with 21 USDT, of it 1.00 fee: a payment of 20.00 and a fee of 1.00
//! * the refund of the bookshop: 20.00 back in USDT (the fee is not given back)
//! * so the card costs 102 + 21 - 20 = 103.00, and with the groceries the month spends 203.00

use chrono::Datelike;
use kopek_model::{
    Chain, CryptoAccount, CryptoAsset, CryptoDirection, CryptoLeg, CryptoPurchase, CryptoTx,
    CryptoTxKind, FxPoint, PurchaseState, Purpose, Store, StoreKind, SubType, TokenId, TrackingRef,
};
use serde_json::json;

use super::vaults::*;
use super::*;

const SECRETS: [&str; 9] = [
    "Invented Cafe",
    "Chiang Mai",
    "Secret Bookshop",
    "Pattaya",
    "EV-CAFE-9001",
    "EV-BOOK-9002",
    "EV-REFUND-9003",
    "3465",
    "777",
];

fn leg(ticker: &str, quantity: &str, direction: CryptoDirection) -> CryptoLeg {
    CryptoLeg {
        direction,
        asset: CryptoAsset::Token(TokenId::new(Chain::Fiat, ticker)),
        amount: amount(quantity),
        counterparty: None,
    }
}

#[allow(clippy::too_many_arguments)]
fn card_event(
    id: &str,
    when: String,
    shop: &str,
    city: &str,
    price: &str,
    charged: &str,
    fee: &str,
    state: PurchaseState,
    legs: Vec<CryptoLeg>,
) -> CryptoTx {
    CryptoTx {
        id: id.into(),
        chain: Chain::Fiat,
        account_id: "acc-1".into(),
        time: when,
        block: None,
        from: String::new(),
        to: String::new(),
        legs,
        gas: None,
        protocol: None,
        method: None,
        kind: CryptoTxKind::Transfer,
        raw: None,
        purchase: Some(CryptoPurchase {
            price: Some(amount(price)),
            price_currency: Some("THB".into()),
            network_amount: Some(amount(charged)),
            fee: Some(amount(fee)),
            charged: Some(amount(charged)),
            charged_currency: Some("USD".into()),
            shop: Some(shop.into()),
            country: Some("TH".into()),
            city: Some(city.into()),
            mcc: None,
            points: None,
            state,
        }),
        tracking: TrackingRef::ExchangeHistory {
            exchange: "bybit".into(),
            exec_id: id.into(),
        },
    }
}

pub(super) fn build() -> super::vault_a::Built {
    let calendar = Calendar::now();
    let dir = tempfile::tempdir().expect("temp dir");
    let mut vault = empty_vault(&dir);
    let bank = bank(&mut vault, "Main bank");
    let debit = sub_account(&mut vault, "Debit", &bank, SubType::Card, "USD");
    let none = json!([]);
    for operation in [
        earn(
            &debit.id,
            "3000.00",
            "salary",
            &calendar.stamp(1, 1),
            "c-salary",
        ),
        spend(
            &debit.id,
            "100.00",
            "groceries",
            &calendar.stamp(1, 5),
            "c-groceries",
            &none,
        ),
    ] {
        book(&mut vault, operation);
    }
    let mut wallet = Store::new("Crypto card", StoreKind::Exchange, "blue");
    wallet.id = "wallet".into();
    wallet.purpose = Purpose::Everyday;
    wallet.crypto_account_id = Some("acc-1".into());
    vault.doc.stores.push(wallet);
    vault.doc.crypto_accounts.push(CryptoAccount::new(
        "acc-1",
        "Crypto card",
        Chain::Fiat,
        "card",
        "2020-01-01T00:00:00Z",
    ));
    vault.doc.fx_cache.push(FxPoint {
        currency: "thb".into(),
        per_usd: amount("35"),
        ts: "2020-01-01T00:00:00Z".into(),
        source: "test".into(),
    });
    let day = |day: u32| {
        let date = calendar.day(1, day);
        format!(
            "{}-{:02}-{:02}T10:00:00Z",
            date.year(),
            date.month(),
            date.day()
        )
    };
    vault.doc.crypto_events.extend([
        card_event(
            "card:EV-CAFE-9001",
            day(10),
            "Invented Cafe",
            "Chiang Mai",
            "3465",
            "102",
            "2",
            PurchaseState::Cleared,
            vec![
                leg("USDT", "60", CryptoDirection::Out),
                leg("USDC", "42", CryptoDirection::Out),
            ],
        ),
        card_event(
            "card:EV-BOOK-9002",
            day(12),
            "Secret Bookshop",
            "Pattaya",
            "777",
            "21",
            "1",
            PurchaseState::Cleared,
            vec![leg("USDT", "21", CryptoDirection::Out)],
        ),
        card_event(
            "card:EV-REFUND-9003",
            day(15),
            "Secret Bookshop",
            "Pattaya",
            "777",
            "20",
            "0",
            PurchaseState::Refund,
            vec![leg("USDT", "20", CryptoDirection::In)],
        ),
    ]);
    super::vault_a::Built {
        dir,
        vault,
        calendar,
        booked: 2,
    }
}

fn start(with_crypto: bool) -> (Demo, Calendar) {
    let built = build();
    let demo = start_with(built.dir, built.vault);
    demo.set_rights(rights(with_crypto));
    (demo, built.calendar)
}

fn everything(demo: &Demo, calendar: Calendar) -> Vec<(String, String)> {
    let previous = calendar.key(1);
    let mut answers = Vec::new();
    for args in [
        vec!["month"],
        vec!["month", previous.as_str()],
        vec!["accounts"],
        vec!["operations", "--limit", "100"],
        vec!["operations", "--limit", "2"],
        vec!["operations", "--search", "Cafe"],
        vec!["budget"],
        vec!["regular"],
        vec!["products"],
        vec!["products", "Cafe"],
    ] {
        let text = match demo.cli.run(&args) {
            Ok(answer) => answer.to_string(),
            Err(error) => error.to_json().to_string(),
        };
        answers.push((args.join(" "), text));
    }
    answers
}

#[test]
fn with_the_crypto_right_the_card_purchases_are_read_and_counted() {
    let (demo, calendar) = start(true);
    let month = demo.cli.ok(&["month", &calendar.key(1)]);
    assert_eq!(month["missing"], json!([]), "{month}");
    same(&month["result"]["this_month"]["income"], "3000.00");
    same(&month["result"]["this_month"]["spent"], "203.00");
    same(&month["result"]["this_month"]["left"], "2797.00");

    let (rows, total, pages) = all_rows(&demo, &[], 2);
    assert_eq!(total, 5, "two bank operations and three card events");
    assert_eq!(rows.len(), 5);
    assert!(pages >= 3);
    let mut ids: Vec<&str> = rows.iter().map(|row| row["id"].as_str().unwrap()).collect();
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), 5, "no row twice");
    let purchases: Vec<&Value> = rows
        .iter()
        .filter(|row| row["kind"] == "card_purchase")
        .collect();
    assert_eq!(purchases.len(), 3);
    let refunds = purchases.iter().filter(|row| row["refund"] == true).count();
    assert_eq!(refunds, 1);
    let cafe = purchases
        .iter()
        .find(|row| row["counterparty"]["name"] == "Invented Cafe")
        .expect("the cafe");
    same(&cafe["money"]["amount"], "3465");
    assert_eq!(cafe["money"]["currency"], "THB");
    same(&cafe["counted_in_budget"]["amount"], "102.00");
}

/// The answer without its random ids: the digits of a price (`777`) turn up in a UUID by chance. Only a
/// run of characters that is a whole UUID goes, so a card event's own id stays and is searched for.
fn without_random_ids(text: &str) -> String {
    text.split_inclusive(|letter: char| !letter.is_ascii_alphanumeric() && letter != '-')
        .filter(|part| {
            let word = part.trim_end_matches(|letter: char| !letter.is_ascii_alphanumeric());
            uuid::Uuid::parse_str(word).is_err()
        })
        .collect()
}

#[test]
fn only_whole_random_ids_are_left_out_of_the_search() {
    let text = r#"{"id":"eb1149cb-c41e-4a65-88be-2777ca42dcbb","event":"card:EV-REFUND-9003","amount":"777"}"#;
    let searched = without_random_ids(text);
    assert!(!searched.contains("2777ca42dcbb"), "{searched}");
    assert!(searched.contains("card:EV-REFUND-9003"), "{searched}");
    assert!(searched.contains(r#""amount":"777""#), "{searched}");
}

#[test]
fn without_the_crypto_right_nothing_of_the_card_is_in_any_answer() {
    let (demo, calendar) = start(false);
    let answers = everything(&demo, calendar);
    for (command, answer) in &answers {
        let text = without_random_ids(answer);
        for secret in SECRETS {
            if let Some(at) = text.find(secret) {
                let from = text[..at]
                    .char_indices()
                    .rev()
                    .nth(120)
                    .map_or(0, |(index, _)| index);
                let to = (at + 120).min(text.len());
                let to = (to..=text.len())
                    .find(|end| text.is_char_boundary(*end))
                    .unwrap();
                panic!(
                    "`{secret}` leaked through `{command}`: ...{}...",
                    &text[from..to]
                );
            }
        }
    }
    let operations = demo.cli.ok(&["operations", "--limit", "100"]);
    assert_eq!(operations["total"], 2, "{operations}");
    let missing = operations["missing"].to_string();
    assert!(
        missing.contains("card purchases"),
        "the answer says they are not read: {missing}"
    );
}

#[test]
fn the_figures_do_not_hide_what_the_missing_right_does_to_them() {
    let (demo, calendar) = start(false);
    let month = demo.cli.ok(&["month", &calendar.key(1)]);
    // The app's aggregates count the card purchases whoever asks (the bank card alone spent 100.00,
    // with the card 203.00): the client says so instead of passing the sum off as the bank's.
    same(&month["result"]["this_month"]["spent"], "203.00");
    let note = month["totals_note"]
        .as_str()
        .expect("a note about the totals");
    assert!(note.contains("card purchases"), "{note}");
    let (full, calendar) = start(true);
    assert!(
        full.cli.ok(&["month", &calendar.key(1)])["totals_note"].is_null(),
        "with the right the sums are the whole picture"
    );
}
