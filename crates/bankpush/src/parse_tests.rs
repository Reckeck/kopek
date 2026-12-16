//! Every wording here is made up: no text of a real bank, no real card, name or balance.

use kopek_base::Amount;
use kopek_model::BankMove;
use pretty_assertions::assert_eq;
use proptest::prelude::*;

use super::*;
use crate::Rule;
use crate::rules::Bank;

const BANK: &str = r#"{
  "id": "demo",
  "name": "Demo",
  "version": 3,
  "packages": ["com.example.bank"],
  "rules": [
    { "id": "advert", "kind": "ignore", "text": "Sale! {any}" },
    { "id": "refused", "kind": "ignore", "text": "Refused. {any}" },
    { "id": "card", "kind": "expense",
      "text": "Purchase {amount} {currency}. {merchant}. Card *{mask}. Balance {balance}" },
    { "id": "titled", "kind": "expense", "title": "{merchant}", "text": "Paid {amount}{currency}, account {mask}" },
    { "id": "received", "kind": "transfer_in", "currency": "RUB", "text": "Received {amount} from {merchant}" }
  ]
}"#;

fn bank() -> Bank {
    serde_json::from_str(BANK).unwrap()
}

fn rules() -> BankRules {
    BankRules::new(&bank()).unwrap()
}

fn text(text: &str) -> Capture {
    Capture {
        title: "Demo".into(),
        text: text.into(),
        ..Capture::default()
    }
}

fn operation(capture: &Capture) -> BankOperation {
    match parse(&rules(), capture) {
        Outcome::Operation(operation) => *operation,
        other => panic!("{other:?}"),
    }
}

#[test]
fn a_purchase_is_read_in_full() {
    assert_eq!(
        operation(&text(
            "Purchase 1 250,50 RUB. Test Cafe. Card *1111. Balance 10 000,00"
        )),
        BankOperation {
            rule: "card".into(),
            rules_version: 3,
            kind: BankMove::Expense,
            amount: Amount::parse("1250.50").unwrap(),
            currency: "RUB".into(),
            merchant: Some("Test Cafe".into()),
            mask: Some("1111".into()),
            balance: Some(Amount::parse("10000.00").unwrap()),
        }
    );
}

#[test]
fn the_title_may_name_the_shop() {
    let read = operation(&Capture {
        title: "Demo Market".into(),
        text: "Paid 500 ₽, account 1111".into(),
        ..Capture::default()
    });
    assert_eq!(read.merchant.as_deref(), Some("Demo Market"));
    assert_eq!(read.currency, "RUB");
    assert_eq!(read.amount, Amount::parse("500").unwrap());
}

#[test]
fn a_fixed_currency_stands_in_for_a_missing_one() {
    let read = operation(&text("Received 5 000 from Demo Person"));
    assert_eq!(
        (read.kind, read.currency.as_str()),
        (BankMove::TransferIn, "RUB")
    );
    assert_eq!((read.mask, read.balance), (None, None));
}

#[test]
fn the_expanded_text_goes_first() {
    let read = operation(&Capture {
        title: "Demo".into(),
        text: "Received 5 from Short".into(),
        big_text: "Received 5 from Long Name".into(),
    });
    assert_eq!(read.merchant.as_deref(), Some("Long Name"));
}

#[test]
fn what_is_no_operation_is_told_apart() {
    for (message, expected) in [
        ("Sale! -20% in the app", Outcome::Ignored),
        ("Refused. Purchase 500 RUB. Test Cafe", Outcome::Ignored),
        (
            "Purchase 0 RUB. Test Cafe. Card *1111. Balance 1",
            Outcome::Ignored,
        ),
        ("Your code is 000000. Do not share it.", Outcome::Secret),
        ("Sale! Your code is 000000", Outcome::Secret),
        ("Something unexpected 12 RUB", Outcome::Unparsed),
        ("Paid 500¥, account 1111", Outcome::Unparsed),
        ("", Outcome::Unparsed),
    ] {
        assert_eq!(parse(&rules(), &text(message)), expected, "{message}");
    }
}

#[test]
fn a_bank_owns_only_its_packages() {
    assert!(rules().owns("com.example.bank"));
    assert!(!rules().owns("com.example.bank.fake"));
}

#[test]
fn a_rule_that_cannot_work_is_refused() {
    let with = |change: fn(&mut Rule)| {
        let mut bank = bank();
        change(&mut bank.rules[2]);
        BankRules::new(&bank).is_err()
    };
    assert!(!with(|_| {}));
    assert!(with(|rule| rule.text = "Purchase {currency}".into()));
    assert!(with(|rule| rule.text = "Purchase {amount}".into()));
    assert!(with(|rule| rule.currency = Some("RUB".into())));
    assert!(with(|rule| rule.title = Some("{merchant}".into())));
    assert!(with(|rule| rule.id = "advert".into()));
    let mut homeless = bank();
    homeless.packages.clear();
    assert!(BankRules::new(&homeless).is_err());
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(64))]

    #[test]
    fn any_text_is_answered(message in "\\PC{0,3000}") {
        let _ = parse(&rules(), &text(&message));
    }

    #[test]
    fn an_amount_survives_its_writing(whole in 1u32..999_999_999, cents in 0u32..100) {
        let digits = whole.to_string();
        let mut grouped = String::new();
        for (index, digit) in digits.chars().enumerate() {
            if index > 0 && (digits.len() - index).is_multiple_of(3) {
                grouped.push('\u{a0}');
            }
            grouped.push(digit);
        }
        let read = operation(&text(&format!("Received {grouped},{cents:02} from Demo Person")));
        prop_assert_eq!(read.amount, Amount::parse(&format!("{whole}.{cents:02}")).unwrap());
    }
}
