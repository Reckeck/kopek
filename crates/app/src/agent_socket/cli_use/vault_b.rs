//! Vault B: several currencies. A USD card, a THB account, a KZT account for which the app has no rate,
//! a USD payment with a receipt in baht, and an exchange of dollars into baht. The rate is 35 baht to
//! the dollar, so every baht figure below is a whole number of dollars.
//!
//! The operations of the previous month, by hand:
//!
//! | day | operation | effect |
//! |---|---|---|
//! | 1 | salary 1000.00 USD on the card | income 1000.00 |
//! | 3 | salary 7000 THB on the baht account | income 200.00 USD (7000 / 35) |
//! | 5 | groceries 700 THB | spent 20.00 USD |
//! | 7 | taxi 50.00 USD, the receipt says 1750 THB | spent 50.00 USD |
//! | 9 | exchange 100.00 USD into 3500 THB | not spending |
//! | 11 | salary 50000 KZT | no rate: counted apart |
//! | 12 | groceries 5000 KZT | no rate: counted apart |
//!
//! Balances: card 1000 - 50 - 100 = 850.00 USD; baht 7000 - 700 + 3500 = 9800 THB; tenge 45000 KZT.

use kopek_model::{FxPoint, SubType};
use serde_json::json;

use super::vaults::*;
use super::*;

fn payment(
    store: &str,
    currency: &str,
    price: &str,
    category: &str,
    stamp: &str,
    note: &str,
) -> Value {
    json!({ "type": "payment", "common": { "timestamp": stamp, "comment": note,
        "categories": [category], "items": [] }, "store_id": store, "asset": fiat(currency),
        "amount": price, "fee": null, "to": null, "details": {} })
}

fn income(store: &str, currency: &str, price: &str, stamp: &str, note: &str) -> Value {
    json!({ "type": "topup", "common": { "timestamp": stamp, "comment": note,
        "categories": ["salary"], "items": [] }, "store_id": store, "asset": fiat(currency),
        "amount": price, "fee": null, "from": null, "details": {}, "parts": [] })
}

fn build() -> super::vault_a::Built {
    let calendar = Calendar::now();
    let dir = tempfile::tempdir().expect("temp dir");
    let mut vault = empty_vault(&dir);
    vault.doc.fx_cache.push(FxPoint {
        currency: "thb".into(),
        per_usd: amount("35"),
        ts: "2020-01-01T00:00:00Z".into(),
        source: "test".into(),
    });
    let bank = bank(&mut vault, "Bank");
    let card = sub_account(&mut vault, "Card", &bank, SubType::Card, "USD").id;
    let baht = sub_account(&mut vault, "Baht", &bank, SubType::Account, "THB").id;
    let tenge = sub_account(&mut vault, "Tenge", &bank, SubType::Account, "KZT").id;
    let at = |day: u32| calendar.stamp(1, day);
    let mut receipted = payment(&card, "USD", "50.00", "taxi", &at(7), "b-taxi");
    receipted["common"]["receipt"] = json!({ "amount": "1750", "currency": "thb" });
    let exchange = json!({ "type": "convert",
        "common": { "timestamp": at(9), "comment": "b-exchange", "categories": [], "items": [] },
        "from": { "account": { "store": card }, "asset": usd(), "amount": "100.00" },
        "to": { "account": { "store": baht }, "asset": fiat("THB"), "amount": "3500" },
        "fee": null, "rate_override": null, "to_parts": [] });
    for operation in [
        earn(&card, "1000.00", "salary", &at(1), "b-salary"),
        income(&baht, "THB", "7000", &at(3), "b-salary-thb"),
        payment(&baht, "THB", "700", "groceries", &at(5), "b-groceries-thb"),
        receipted,
        exchange,
        income(&tenge, "KZT", "50000", &at(11), "b-salary-kzt"),
        payment(
            &tenge,
            "KZT",
            "5000",
            "groceries",
            &at(12),
            "b-groceries-kzt",
        ),
    ] {
        book(&mut vault, operation);
    }
    super::vault_a::Built {
        dir,
        vault,
        calendar,
        booked: 7,
    }
}

fn start() -> (Demo, Calendar) {
    let built = build();
    let demo = start_with(built.dir, built.vault);
    demo.set_rights(rights(false));
    (demo, built.calendar)
}

#[test]
fn balances_stay_in_their_own_currencies() {
    let (demo, _) = start();
    let answer = demo.cli.ok(&["accounts"]);
    let find = |name: &str| {
        answer["accounts"]
            .as_array()
            .unwrap()
            .iter()
            .find(|account| account["name"] == name)
            .unwrap_or_else(|| panic!("no account {name}: {answer}"))
            .clone()
    };
    let held = |name: &str, currency: &str, field: &str| {
        let holds = &find(name)["holds_with_sub_accounts"];
        holds
            .as_array()
            .unwrap()
            .iter()
            .find(|hold| hold["currency"] == currency)
            .unwrap_or_else(|| panic!("{name} holds no {currency}: {holds}"))[field]
            .clone()
    };
    same(&held("Card", "USD", "quantity"), "850.00");
    same(&held("Baht", "THB", "quantity"), "9800");
    same(&held("Tenge", "KZT", "quantity"), "45000");
    same_cents(&held("Baht", "THB", "value"), "280.00");
    // the baht in dollars: 9800 / 35 = 280.00; the app has no rate for tenge
    same(&find("Card")["balance"]["own"], "850.00");
    same_cents(&find("Baht")["balance"]["own"], "280.00");
    let text = answer.to_string();
    assert!(text.contains("KZT"), "the tenge are not dropped: {answer}");
}

#[test]
fn a_month_with_baht_and_a_receipt_counts_dollars_and_names_what_it_cannot_price() {
    let (demo, calendar) = start();
    let month = demo.cli.ok(&["month", &calendar.key(1)]);
    assert_eq!(month["missing"], json!([]), "{month}");
    same_cents(&month["result"]["this_month"]["income"], "1200.00");
    same_cents(&month["result"]["this_month"]["spent"], "70.00");
    same_cents(&month["result"]["this_month"]["left"], "1130.00");
    let daily = month["categories"]["spending"]
        .as_array()
        .unwrap()
        .iter()
        .find(|group| group["group"] == "daily")
        .expect("daily");
    let groceries = daily["rows"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["category"]["key"] == "groceries")
        .expect("groceries");
    same_cents(&groceries["total"], "20.00");
    // the tenge payment has no rate: it is counted apart, not silently dropped (the tenge income is not
    // mentioned by the app at all)
    let unpriced = &month["categories"]["unpriced"];
    assert_eq!(unpriced["count"], 1, "{month}");
    assert_eq!(unpriced["currencies"], json!(["KZT"]));
}

#[test]
fn operations_show_the_money_in_the_currency_it_was_paid_in() {
    let (demo, _) = start();
    let (rows, total, _) = all_rows(&demo, &[], 3);
    assert_eq!(total, 7);
    assert_eq!(rows.len(), 7);
    let row = |note: &str| {
        rows.iter()
            .find(|row| row["note"] == note)
            .unwrap_or_else(|| panic!("no row {note}"))
    };
    same(&row("b-groceries-thb")["money"]["amount"], "700");
    assert_eq!(row("b-groceries-thb")["money"]["currency"], "THB");
    same(&row("b-groceries-kzt")["money"]["amount"], "5000");
    assert_eq!(row("b-groceries-kzt")["money"]["currency"], "KZT");
    same(&row("b-taxi")["money"]["amount"], "50.00");
    assert_eq!(row("b-taxi")["money"]["currency"], "USD");
    let receipt = &row("b-taxi")["receipt"];
    same(&receipt["amount"], "1750");
    assert_eq!(receipt["currency"], "THB");
    assert_eq!(row("b-exchange")["kind"], "convert");
}

#[test]
fn adds_keep_the_account_currency_and_refuse_a_mix() {
    let (demo, _) = start();
    let added = demo.cli.ok(&[
        "add",
        "expense",
        "--account",
        "Baht",
        "--amount",
        "350",
        "--currency",
        "THB",
        "--category",
        "Groceries",
        "--note",
        "b-new-thb",
    ]);
    assert_eq!(added["added"]["money"]["currency"], "THB");
    let held = demo.cli.ok(&["accounts"]);
    let baht = held["accounts"]
        .as_array()
        .unwrap()
        .iter()
        .find(|account| account["name"] == "Baht")
        .unwrap()
        .clone();
    // 9800 - 350 = 9450 THB, 270.00 USD
    same_cents(&baht["balance"]["own"], "270.00");
    for (args, code) in [
        (
            vec![
                "add",
                "expense",
                "--account",
                "Baht",
                "--amount",
                "5",
                "--currency",
                "USD",
                "--category",
                "Groceries",
            ],
            "CURRENCY_MISMATCH",
        ),
        (
            vec![
                "add",
                "transfer",
                "--from",
                "Card",
                "--to",
                "Baht",
                "--amount",
                "5",
                "--currency",
                "USD",
            ],
            "CURRENCY_MISMATCH",
        ),
        (
            vec![
                "add",
                "expense",
                "--account",
                "Baht",
                "--amount",
                "5",
                "--currency",
                "XXX",
                "--category",
                "Groceries",
            ],
            "UNKNOWN_CURRENCY",
        ),
    ] {
        let error = demo.cli.run(&args).expect_err(&format!("{args:?}"));
        assert_eq!(error.code, code, "{args:?}: {}", error.to_json());
    }
}
