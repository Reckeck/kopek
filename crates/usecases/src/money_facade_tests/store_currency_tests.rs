//! Q72: an account keeps the currency it was made in (`Store::currency`), so an
//! empty bank in baht still reads in baht before its first operation.

use crate::Amount;
use crate::model::store::{AssetRef, StoreKind};
use crate::service::StoreExtras;
use crate::service::test_support::*;
use crate::usecases::money::stores::{create_store_with, set_store_currency};
use kopek_money::stores::OpeningBalance;

fn bank_in(vault: &mut crate::service::Session, currency: &str, opening: &str) -> String {
    create_store_with(
        vault,
        "Krungthai",
        StoreKind::Bank,
        "",
        "",
        None,
        StoreExtras {
            currency: Some(currency.into()),
            opening: Some(OpeningBalance {
                asset: AssetRef::fiat("THB", "THB"),
                amount: Amount::parse(opening).unwrap(),
                at: None,
            }),
            ..StoreExtras::default()
        },
    )
    .unwrap()
    .id
}

#[test]
fn an_empty_bank_keeps_the_currency_it_was_made_in() {
    let (_dir, mut vault) = empty_vault();
    let bank = bank_in(&mut vault, " thb ", "0");

    let overview = crate::money::portfolio::store_overview(&vault.books(), &bank, true).unwrap();
    assert_eq!(overview.store.currency.as_deref(), Some("THB"));
    assert!(
        overview.positions.is_empty(),
        "a zero opening books nothing"
    );
}

#[test]
fn a_blank_currency_on_create_leaves_the_account_without_one() {
    let (_dir, mut vault) = empty_vault();
    let bank = bank_in(&mut vault, "  ", "0");
    let stored = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == bank)
        .unwrap();
    assert_eq!(stored.currency, None);
}

#[test]
fn the_settings_change_and_clear_the_account_currency() {
    let (_dir, mut vault) = empty_vault();
    let bank = bank_in(&mut vault, "THB", "0");

    let changed = set_store_currency(&mut vault, &bank, Some("usd")).unwrap();
    assert_eq!(changed.currency.as_deref(), Some("USD"));
    let cleared = set_store_currency(&mut vault, &bank, Some("")).unwrap();
    assert_eq!(cleared.currency, None);
    assert_eq!(
        set_store_currency(&mut vault, &bank, None)
            .unwrap()
            .currency,
        None
    );
}

#[test]
fn a_currency_that_is_not_a_code_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let bank = bank_in(&mut vault, "THB", "0");

    for bad in ["T B", "Б*", "AVERYLONGCODE"] {
        let refused = set_store_currency(&mut vault, &bank, Some(bad)).unwrap_err();
        assert_eq!(refused.code(), "INVALID_INPUT", "{bad}");
    }
    let missing = set_store_currency(&mut vault, "nope", Some("THB")).unwrap_err();
    assert_eq!(missing.code(), "MISSING");
    let stored = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == bank)
        .unwrap();
    assert_eq!(stored.currency.as_deref(), Some("THB"));
}

/// The account page of a baht account reads its months in baht: a baht leg is
/// its own amount, with no rate needed (`get_store_months` with `currency`).
#[test]
fn months_read_in_the_account_currency_when_asked() {
    use crate::model::ids::StoreId;
    use crate::usecases::household::store_months::store_months_in;

    let (_dir, mut vault) = empty_vault();
    let bank = bank_in(&mut vault, "THB", "0");
    let thb = AssetRef::fiat("THB", "THB");
    let mut salary = income_of(&bank, thb, "1000", "1", "salary");
    at(&mut salary, "2026-10-10T12:00:00Z");
    crate::usecases::money::transactions::add_transaction(&mut vault, salary).unwrap();

    let now = crate::time::secs_or_now("2026-10-19T12:00:00Z");
    let months = |currency| {
        store_months_in(
            &vault,
            &StoreId::from(bank.as_str()),
            true,
            1,
            now,
            "UTC",
            currency,
        )
    };
    assert_eq!(months(Some("THB"))[0].inflow, amount("1000"));
    assert_eq!(months(Some(" thb "))[0].inflow, amount("1000"));
    assert_eq!(
        months(None)[0].inflow,
        months(Some(vault.base_currency()))[0].inflow
    );
}
