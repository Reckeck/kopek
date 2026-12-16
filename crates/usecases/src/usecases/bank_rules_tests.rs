//! The user's apps and rules. Every wording and number is made up.

use kopek_model::BankRuleKind;

use super::*;
use crate::service::test_support::*;
use crate::usecases::bank_push::{Captured, inbox, ingest};

const NOW: i64 = 1_790_000_000_000;
const APP: &str = "com.example.bank";
const PURCHASE: &str = "Purchase 20 RUB. Test Cafe. Card *1111";

fn capture(text: &str) -> Capture {
    Capture {
        title: "Demo".into(),
        text: text.into(),
        big_text: String::new(),
    }
}

fn receive(vault: &mut Session, texts: &[&str]) {
    let batch: Vec<Captured> = texts
        .iter()
        .enumerate()
        .map(|(index, text)| Captured {
            package: APP.into(),
            key: format!("{index}{text}"),
            posted_ms: NOW - 1000,
            capture: capture(text),
        })
        .collect();
    let rules = rules_of(&vault.doc);
    ingest(vault, &batch, &rules, NOW).unwrap();
}

fn drafted(vault: &Session, text: &str) -> BankRule {
    let draft = suggest(&vault.doc, APP, &capture(text)).unwrap();
    preview(&vault.doc, APP, &draft, &capture(text))
        .unwrap()
        .rule
        .unwrap()
}

#[test]
fn an_app_added_is_read_and_a_rule_reads_what_waited() {
    let (_dir, mut vault) = empty_vault();
    assert_eq!(add_app(&mut vault, APP, " Demo ").unwrap(), APP);
    add_app(&mut vault, APP, "Again").unwrap();
    assert_eq!(vault.doc.bank_sources.len(), 1);
    assert_eq!(vault.doc.bank_sources[0].name, "Demo");
    assert_eq!(packages_of(&vault.doc, &vault.doc.bank_push.banks), [APP]);
    receive(
        &mut vault,
        &[PURCHASE, "Purchase 35 RUB. Demo Market. Card *2222"],
    );
    assert!(inbox(&vault).iter().all(|item| item.operation.is_none()));

    let draft = suggest(&vault.doc, APP, &capture(PURCHASE)).unwrap();
    let shown = preview(&vault.doc, APP, &draft, &capture(PURCHASE)).unwrap();
    assert_eq!(shown.fits, 2);
    save_rule(&mut vault, APP, shown.rule.unwrap()).unwrap();
    assert!(inbox(&vault).iter().all(|item| item.operation.is_some()));

    let rule = own_rules(&vault.doc, APP).remove(0);
    assert!(!rule.id.is_empty());
    delete_rule(&mut vault, APP, &rule.id).unwrap();
    assert!(inbox(&vault).iter().all(|item| item.operation.is_none()));
    assert!(delete_rule(&mut vault, APP, &rule.id).is_err());
    save_rule(&mut vault, APP, rule.clone()).unwrap();
    assert_eq!(own_rules(&vault.doc, APP), [rule], "the undo");
}

#[test]
fn a_rule_that_skips_clears_the_inbox_and_the_newest_rule_wins() {
    let (_dir, mut vault) = empty_vault();
    add_app(&mut vault, APP, "Demo").unwrap();
    let rule = drafted(&vault, PURCHASE);
    save_rule(&mut vault, APP, rule.clone()).unwrap();
    receive(&mut vault, &[PURCHASE]);
    assert_eq!(inbox(&vault).len(), 1);
    let skip = BankRule {
        id: String::new(),
        kind: BankRuleKind::Ignore,
        ..rule
    };
    save_rule(&mut vault, APP, skip).unwrap();
    assert!(inbox(&vault).is_empty());
}

#[test]
fn a_bank_of_the_app_is_not_added_twice_and_takes_rules() {
    let (_dir, mut vault) = empty_vault();
    let bank = &builtin()[0];
    assert_eq!(
        add_app(&mut vault, &bank.packages[0], "Any").unwrap(),
        bank.id
    );
    assert!(vault.doc.bank_sources.is_empty());
    add_app(&mut vault, APP, "Demo").unwrap();
    let rule = drafted(&vault, PURCHASE);
    save_rule(&mut vault, &bank.id, rule).unwrap();
    assert_eq!(own_rules(&vault.doc, &bank.id).len(), 1);
    assert_eq!(rules_of(&vault.doc).len(), builtin().len() + 1);
    assert!(remove_app(&mut vault, &bank.id).is_err());
}

#[test]
fn removing_an_app_takes_what_waits_with_it() {
    let (_dir, mut vault) = empty_vault();
    add_app(&mut vault, APP, "Demo").unwrap();
    receive(&mut vault, &[PURCHASE]);
    remove_app(&mut vault, APP).unwrap();
    assert!(vault.doc.bank_inbox.is_empty() && vault.doc.bank_sources.is_empty());
    assert!(vault.doc.bank_push.banks.is_empty());
    assert!(suggest(&vault.doc, APP, &capture(PURCHASE)).is_err());
}

#[test]
fn refuses_what_is_no_package_and_what_is_no_rule() {
    let (_dir, mut vault) = empty_vault();
    for package in ["", "com.example/bank", "com example"] {
        assert!(add_app(&mut vault, package, "Demo").is_err(), "{package}");
    }
    add_app(&mut vault, APP, "Demo").unwrap();
    let rule = drafted(&vault, PURCHASE);
    let wide = BankRule {
        title: None,
        text: "{amount} {currency}".into(),
        ..rule.clone()
    };
    assert!(save_rule(&mut vault, APP, wide).is_err());
    assert!(save_rule(&mut vault, "com.example.other", rule).is_err());
}
