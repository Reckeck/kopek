//! Deleting a used category by moving its uses to another one, and the undo
//! that puts everything back (spec «Subcategories», «Delete a used category»).

use pretty_assertions::assert_eq;

use crate::error::{CategoryTreeViolation, Error};
use crate::model::category::{CategoryGroup, ChildrenOnDelete};
use crate::model::planning::{BudgetPeriod, BudgetTarget};
use crate::planning::budget::BudgetDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::household::categories as scenarios;

fn violation(result: Result<impl std::fmt::Debug, Error>) -> CategoryTreeViolation {
    match result {
        Err(Error::CategoryTree(violation)) => violation,
        other => panic!("expected a category-tree error, got {other:?}"),
    }
}

fn spend_in(vault: &mut Session, store: &str, categories: &[&str]) -> String {
    let mut tx = payment(store, "10", "spend");
    tx.meta_mut().categories = categories.iter().map(|key| key.to_string()).collect();
    crate::usecases::money::transactions::add_transaction(vault, tx)
        .unwrap()
        .meta()
        .id
        .clone()
}

fn categories_of(vault: &Session, id: &str) -> Vec<String> {
    vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id)
        .unwrap()
        .meta()
        .categories
        .clone()
}

fn has(vault: &Session, key: &str) -> bool {
    vault
        .doc
        .categories
        .iter()
        .any(|category| category.key == key)
}

fn limit(vault: &mut Session, key: &str, amount_text: &str) {
    crate::usecases::planning::budget::create_budget(
        vault,
        BudgetDraft {
            active: true,
            target: BudgetTarget::Category(key.into()),
            period: BudgetPeriod::Month,
            limit: amount(amount_text),
            currency: "usd".into(),
            warn: false,
        },
    )
    .unwrap();
}

fn delete_into(vault: &mut Session, key: &str, target: Option<&str>) -> Result<(), Error> {
    scenarios::delete_category_tree(vault, key, None, target).map(|_| ())
}

#[test]
fn a_used_category_is_refused_without_a_target() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    spend_in(&mut vault, &card, &["taxi"]);
    assert_eq!(
        violation(delete_into(&mut vault, "taxi", None)),
        CategoryTreeViolation::ReassignRequired
    );
    assert!(has(&vault, "taxi"));
}

#[test]
fn a_used_category_moves_its_operations_rules_and_utility_lines_then_goes() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let only = spend_in(&mut vault, &card, &["taxi"]);
    let both = spend_in(&mut vault, &card, &["taxi", "other"]);
    let mixed = spend_in(&mut vault, &card, &["taxi", "gifts"]);
    scenarios::create_categorization_rule(&mut vault, "uber", "taxi").unwrap();

    delete_into(&mut vault, "taxi", Some("other")).unwrap();

    assert!(!has(&vault, "taxi"));
    assert_eq!(categories_of(&vault, &only), vec!["other".to_string()]);
    assert_eq!(categories_of(&vault, &both), vec!["other".to_string()]);
    assert_eq!(
        categories_of(&vault, &mixed),
        vec!["other".to_string(), "gifts".into()]
    );
    assert_eq!(vault.doc.categorization_rules[0].category, "other");
}

#[test]
fn the_target_must_be_a_live_category_of_the_same_group() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    spend_in(&mut vault, &card, &["taxi"]);

    assert_eq!(
        violation(delete_into(&mut vault, "taxi", Some("salary"))),
        CategoryTreeViolation::GroupMismatch
    );
    assert_eq!(
        violation(delete_into(&mut vault, "taxi", Some("taxi"))),
        CategoryTreeViolation::Cycle
    );
    assert!(matches!(
        delete_into(&mut vault, "taxi", Some("nope")),
        Err(Error::Missing(_))
    ));
    scenarios::archive_category(&mut vault, "other", true).unwrap();
    assert!(matches!(
        delete_into(&mut vault, "taxi", Some("other")),
        Err(Error::InvalidInput(_))
    ));
    assert!(has(&vault, "taxi"));
}

#[test]
fn a_category_an_automation_books_cannot_go() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let crate::model::transaction::Transaction::Topup(mut inner) = income(&card, "5", "pay") else {
        unreachable!()
    };
    inner.meta.categories = vec!["salary".into()];
    crate::usecases::planning::automations::create_automation(
        &mut vault,
        crate::planning::automations::AutomationDraft {
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: "Pay".into(),
            active: true,
            preset: None,
            schedule: crate::model::planning::Schedule::Monthly { day: 5 },
            starts_at: "2026-01-01T00:00:00Z".into(),
            template: crate::model::planning::TransactionDraft::Topup(inner),
            amount_mode: Default::default(),
            workday_shift: Default::default(),
            property_id: None,
        },
    )
    .unwrap();
    assert_eq!(
        violation(delete_into(&mut vault, "salary", Some("bonus"))),
        CategoryTreeViolation::InAutomation
    );
    assert!(has(&vault, "salary"));
}

#[test]
fn a_limit_moves_unless_the_target_has_one_of_its_own() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    spend_in(&mut vault, &card, &["taxi"]);
    limit(&mut vault, "taxi", "50");
    delete_into(&mut vault, "taxi", Some("other")).unwrap();
    assert_eq!(vault.doc.budgets.len(), 1);
    assert_eq!(
        vault.doc.budgets[0].target,
        BudgetTarget::Category("other".into())
    );

    // Both have a monthly limit in the same currency: the target keeps its own.
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    spend_in(&mut vault, &card, &["taxi"]);
    limit(&mut vault, "taxi", "50");
    limit(&mut vault, "other", "80");
    delete_into(&mut vault, "taxi", Some("other")).unwrap();
    assert_eq!(vault.doc.budgets.len(), 1);
    assert_eq!(vault.doc.budgets[0].limit, amount("80"));
}

#[test]
fn moving_into_the_parent_of_a_carried_subcategory_collapses_to_the_child() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let water = scenarios::create_category_in(
        &mut vault,
        None,
        "Water",
        CategoryGroup::Daily,
        None,
        Some("groceries"),
    )
    .unwrap();
    let tx = spend_in(&mut vault, &card, &["taxi", &water.key]);
    delete_into(&mut vault, "taxi", Some("groceries")).unwrap();
    assert_eq!(categories_of(&vault, &tx), vec![water.key]);
}

#[test]
fn restoring_puts_everything_back() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let only = spend_in(&mut vault, &card, &["taxi"]);
    let both = spend_in(&mut vault, &card, &["taxi", "other"]);
    scenarios::create_categorization_rule(&mut vault, "uber", "taxi").unwrap();
    limit(&mut vault, "taxi", "50");
    limit(&mut vault, "other", "80");
    let before = (
        vault.doc.categories.clone(),
        vault.doc.categorization_rules.clone(),
        vault.doc.budgets.clone(),
    );

    let removal = scenarios::delete_category_tree(&mut vault, "taxi", None, Some("other")).unwrap();
    scenarios::restore_category(&mut vault, removal).unwrap();

    assert_eq!(categories_of(&vault, &only), vec!["taxi".to_string()]);
    assert_eq!(
        categories_of(&vault, &both),
        vec!["taxi".to_string(), "other".into()]
    );
    assert_eq!(vault.doc.categorization_rules, before.1);
    let mut restored = vault.doc.budgets.clone();
    let mut expected = before.2;
    restored.sort_by(|left, right| left.id.cmp(&right.id));
    expected.sort_by(|left, right| left.id.cmp(&right.id));
    assert_eq!(restored, expected);
    let mut keys: Vec<_> = vault
        .doc
        .categories
        .iter()
        .map(|category| category.key.clone())
        .collect();
    let mut wanted: Vec<_> = before
        .0
        .iter()
        .map(|category| category.key.clone())
        .collect();
    keys.sort();
    wanted.sort();
    assert_eq!(keys, wanted);
}

#[test]
fn restoring_a_lifted_parent_puts_the_children_back_under_it() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let water = scenarios::create_category_in(
        &mut vault,
        None,
        "Water",
        CategoryGroup::Daily,
        None,
        Some("groceries"),
    )
    .unwrap();
    let own = spend_in(&mut vault, &card, &["groceries"]);
    let removal = scenarios::delete_category_tree(
        &mut vault,
        "groceries",
        Some(ChildrenOnDelete::Lift),
        Some("other"),
    )
    .unwrap();
    assert_eq!(categories_of(&vault, &own), vec!["other".to_string()]);
    scenarios::restore_category(&mut vault, removal).unwrap();
    assert!(has(&vault, "groceries"));
    assert_eq!(
        vault
            .doc
            .categories
            .iter()
            .find(|category| category.key == water.key)
            .unwrap()
            .parent
            .as_deref(),
        Some("groceries")
    );
    assert_eq!(categories_of(&vault, &own), vec!["groceries".to_string()]);
}
