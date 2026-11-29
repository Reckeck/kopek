//! Tests of the stores area that need the vault (`Session`): moved from
//! `money/stores_tests.rs` with their assertions unchanged (crate-split T13).

use crate::model::store::StoreKind;
use crate::money::store_change::{StoreChange, StoreChangeInput};
use crate::service::Session;
use crate::service::test_support::*;

#[test]
fn the_merge_scenario_does_what_apply_store_change_does() {
    let build = |vault: &mut Session| {
        let first = store(vault, "First", StoreKind::Cash, None);
        let second = store(vault, "Second", StoreKind::Cash, None);
        (first, second)
    };
    let (_dir, mut by_scenario) = empty_vault();
    let (first, second) = build(&mut by_scenario);
    let (_other_dir, mut by_apply) = empty_vault();
    let (first_apply, second_apply) = build(&mut by_apply);
    let input = |source: &str, target: &str| StoreChangeInput {
        store_id: source.into(),
        change: StoreChange::MergeInto {
            target_id: target.into(),
        },
    };
    let via_scenario = crate::usecases::money::stores::merge(&mut by_scenario, &first, &second);
    let via_apply = crate::usecases::money::store_change::apply_store_change(
        &mut by_apply,
        &input(&first_apply, &second_apply),
    );
    assert_eq!(via_scenario.is_ok(), via_apply.is_ok());
    assert_eq!(by_scenario.doc.stores.len(), by_apply.doc.stores.len());
}

/// Q61: a parent with nothing of its own becomes a group of its sub-accounts;
/// then no operation lands on it — directly or as a transfer side — while its
/// sub-accounts work as before, and turning its own balance on again lets
/// operations back in.
#[test]
fn a_group_only_parent_takes_no_operation_until_its_own_balance_is_back_on() {
    use crate::model::transaction::AccountRef;
    use crate::usecases::money::stores::set_store_group_only;
    use crate::usecases::money::transactions::add_transaction;

    let (_dir, mut vault) = empty_vault();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let card = store(&mut vault, "Card", StoreKind::Bank, Some(&bank));
    add_transaction(&mut vault, income(&bank, "10", "own")).unwrap();

    let refused = set_store_group_only(&mut vault, &bank, true).unwrap_err();
    assert_eq!(refused.code(), "OWN_BALANCE_NOT_EMPTY");
    assert!(!vault.doc.stores.iter().any(|have| have.group_only));

    let out = transfer_between(
        AccountRef::Store(bank.clone()),
        AccountRef::Store(card.clone()),
        usd(),
        "10",
    );
    add_transaction(&mut vault, out).unwrap();
    assert!(
        set_store_group_only(&mut vault, &bank, true)
            .unwrap()
            .group_only
    );

    let direct = add_transaction(&mut vault, income(&bank, "1", "x")).unwrap_err();
    assert_eq!(direct.code(), "STORE_GROUP_ONLY");
    let back = transfer_between(
        AccountRef::Store(card.clone()),
        AccountRef::Store(bank.clone()),
        usd(),
        "1",
    );
    assert_eq!(
        add_transaction(&mut vault, back).unwrap_err().code(),
        "STORE_GROUP_ONLY"
    );
    add_transaction(&mut vault, income(&card, "1", "card")).unwrap();

    assert!(
        !set_store_group_only(&mut vault, &bank, false)
            .unwrap()
            .group_only
    );
    add_transaction(&mut vault, income(&bank, "1", "own again")).unwrap();
}
