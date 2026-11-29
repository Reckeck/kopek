//! Subcategories (spec «Subcategories»): the tree rules of create, move,
//! regroup, archive and delete, and how operations carry them.

use pretty_assertions::assert_eq;

use crate::error::{CategoryTreeViolation, Error};
use crate::model::category::{Category, CategoryGroup, ChildrenOnDelete};
use crate::model::planning::{BudgetPeriod, BudgetTarget};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::household::categories as scenarios;

fn tree_error(result: Result<impl std::fmt::Debug, Error>) -> CategoryTreeViolation {
    match result {
        Err(Error::CategoryTree(violation)) => violation,
        other => panic!("expected a category-tree error, got {other:?}"),
    }
}

fn sub(vault: &mut Session, name: &str, parent: &str) -> Category {
    scenarios::create_category_in(vault, None, name, CategoryGroup::Daily, None, Some(parent))
        .unwrap()
}

fn category<'doc>(vault: &'doc Session, key: &str) -> Option<&'doc Category> {
    vault
        .doc
        .categories
        .iter()
        .find(|category| category.key == key)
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

#[test]
fn a_subcategory_is_one_level_down_in_its_parents_group() {
    let (_dir, mut vault) = setup();
    let water = sub(&mut vault, "Water", "groceries");
    assert_eq!(water.parent.as_deref(), Some("groceries"));

    let deeper = scenarios::create_category_in(
        &mut vault,
        None,
        "Sparkling",
        CategoryGroup::Daily,
        None,
        Some(&water.key),
    );
    assert_eq!(tree_error(deeper), CategoryTreeViolation::TooDeep);

    let other_group = scenarios::create_category_in(
        &mut vault,
        None,
        "Bonus water",
        CategoryGroup::Income,
        None,
        Some("groceries"),
    );
    assert_eq!(
        tree_error(other_group),
        CategoryTreeViolation::GroupMismatch
    );

    let unknown = scenarios::create_category_in(
        &mut vault,
        None,
        "X",
        CategoryGroup::Daily,
        None,
        Some("nope"),
    );
    assert!(matches!(unknown, Err(Error::Missing(_))));

    let under_system = scenarios::create_category_in(
        &mut vault,
        None,
        "Y",
        CategoryGroup::Daily,
        None,
        Some("fee"),
    );
    assert!(matches!(under_system, Err(Error::InvalidInput(_))));
}

#[test]
fn moving_keeps_one_level() {
    let (_dir, mut vault) = setup();
    let water = sub(&mut vault, "Water", "groceries");

    let taxi = scenarios::move_category(&mut vault, "taxi", Some("transport")).unwrap();
    assert_eq!(taxi.parent.as_deref(), Some("transport"));
    assert_eq!(
        tree_error(scenarios::move_category(
            &mut vault,
            "groceries",
            Some("transport")
        )),
        CategoryTreeViolation::TooDeep,
        "a category with subcategories stays at the top"
    );
    assert_eq!(
        tree_error(scenarios::move_category(
            &mut vault,
            "gifts",
            Some(&water.key)
        )),
        CategoryTreeViolation::TooDeep
    );
    assert_eq!(
        tree_error(scenarios::move_category(&mut vault, "gifts", Some("gifts"))),
        CategoryTreeViolation::Cycle
    );
    assert_eq!(
        tree_error(scenarios::move_category(
            &mut vault,
            "gifts",
            Some("salary")
        )),
        CategoryTreeViolation::GroupMismatch
    );

    let lifted = scenarios::move_category(&mut vault, "taxi", None).unwrap();
    assert_eq!(lifted.parent, None);
}

#[test]
fn a_parent_regroups_with_its_children_and_a_child_keeps_the_parents_group() {
    let (_dir, mut vault) = setup();
    let water = sub(&mut vault, "Water", "groceries");
    scenarios::update_category(
        &mut vault,
        "groceries",
        None,
        CategoryGroup::Fixed,
        None,
        None,
    )
    .unwrap();
    assert_eq!(
        category(&vault, &water.key).unwrap().group,
        CategoryGroup::Fixed
    );

    let alone = scenarios::update_category(
        &mut vault,
        &water.key,
        None,
        CategoryGroup::Daily,
        None,
        None,
    );
    assert_eq!(tree_error(alone), CategoryTreeViolation::GroupMismatch);
}

#[test]
fn archiving_a_parent_takes_its_children_both_ways() {
    let (_dir, mut vault) = setup();
    let water = sub(&mut vault, "Water", "groceries");
    let bread = sub(&mut vault, "Bread", "groceries");

    scenarios::archive_category(&mut vault, "groceries", true).unwrap();
    assert!(category(&vault, &water.key).unwrap().archived);
    assert!(category(&vault, &bread.key).unwrap().archived);
    assert_eq!(
        tree_error(scenarios::archive_category(&mut vault, &water.key, false)),
        CategoryTreeViolation::ParentArchived
    );
    let under_archived = scenarios::create_category_in(
        &mut vault,
        None,
        "Milk",
        CategoryGroup::Daily,
        None,
        Some("groceries"),
    );
    assert_eq!(
        tree_error(under_archived),
        CategoryTreeViolation::ParentArchived
    );

    scenarios::archive_category(&mut vault, "groceries", false).unwrap();
    assert!(!category(&vault, &water.key).unwrap().archived);

    scenarios::archive_category(&mut vault, &bread.key, true).unwrap();
    assert!(
        !category(&vault, "groceries").unwrap().archived,
        "a child goes alone"
    );
}

#[test]
fn a_parent_next_to_its_own_child_is_stored_as_the_child() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let water = sub(&mut vault, "Water", "groceries");
    let bread = sub(&mut vault, "Bread", "groceries");

    let id = spend_in(
        &mut vault,
        &card,
        &["groceries", &water.key, &bread.key, "gifts"],
    );
    assert_eq!(
        categories_of(&vault, &id),
        vec![water.key.clone(), bread.key, "gifts".into()]
    );

    let only_parent = spend_in(&mut vault, &card, &["groceries"]);
    assert_eq!(
        categories_of(&vault, &only_parent),
        vec!["groceries".to_string()]
    );
}

#[test]
fn a_rule_may_target_a_subcategory() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let water = sub(&mut vault, "Water", "groceries");
    scenarios::create_categorization_rule(&mut vault, "Holy spring", &water.key).unwrap();

    let mut tx = payment(&card, "3", "holy spring 5l");
    tx.meta_mut().categories.clear();
    let added = crate::usecases::money::transactions::add_transaction(&mut vault, tx).unwrap();
    assert_eq!(added.meta().categories, vec![water.key]);
}

#[test]
fn a_parent_is_deleted_only_once_its_children_have_a_fate() {
    let (_dir, mut vault) = setup();
    sub(&mut vault, "Water", "groceries");
    assert_eq!(
        tree_error(scenarios::delete_category(&mut vault, "groceries")),
        CategoryTreeViolation::HasChildren
    );
}

#[test]
fn merging_moves_the_childrens_uses_into_the_parent_which_stays() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let water = sub(&mut vault, "Water", "groceries");
    let bread = sub(&mut vault, "Bread", "groceries");
    let both = spend_in(&mut vault, &card, &[&water.key, &bread.key, "gifts"]);
    scenarios::create_categorization_rule(&mut vault, "spring", &water.key).unwrap();
    crate::usecases::planning::budget::create_budget(
        &mut vault,
        crate::planning::budget::BudgetDraft {
            active: true,
            target: BudgetTarget::Category(bread.key.clone()),
            period: BudgetPeriod::Month,
            limit: amount("50"),
            currency: "usd".into(),
            warn: false,
        },
    )
    .unwrap();

    scenarios::delete_category_tree(&mut vault, "groceries", Some(ChildrenOnDelete::Merge), None)
        .unwrap();

    assert!(category(&vault, "groceries").is_some(), "the parent stays");
    assert!(category(&vault, &water.key).is_none());
    assert!(category(&vault, &bread.key).is_none());
    assert_eq!(
        categories_of(&vault, &both),
        vec!["groceries".to_string(), "gifts".into()]
    );
    assert_eq!(vault.doc.categorization_rules[0].category, "groceries");
    assert_eq!(
        vault.doc.budgets[0].target,
        BudgetTarget::Category("groceries".into())
    );
}

#[test]
fn lifting_keeps_the_children_and_moves_the_parents_own_uses() {
    let (_dir, mut vault) = setup();
    let card = vault.doc.stores[1].id.clone();
    let taxi = scenarios::move_category(&mut vault, "taxi", Some("transport")).unwrap();
    let in_taxi = spend_in(&mut vault, &card, &[&taxi.key]);
    let own = spend_in(&mut vault, &card, &["transport"]);

    let without_target = scenarios::delete_category_tree(
        &mut vault,
        "transport",
        Some(ChildrenOnDelete::Lift),
        None,
    );
    assert_eq!(
        tree_error(without_target),
        CategoryTreeViolation::ReassignRequired
    );
    let wrong_group = scenarios::delete_category_tree(
        &mut vault,
        "transport",
        Some(ChildrenOnDelete::Lift),
        Some("salary"),
    );
    assert_eq!(
        tree_error(wrong_group),
        CategoryTreeViolation::GroupMismatch
    );

    scenarios::delete_category_tree(
        &mut vault,
        "transport",
        Some(ChildrenOnDelete::Lift),
        Some("other"),
    )
    .unwrap();
    assert!(category(&vault, "transport").is_none());
    assert_eq!(category(&vault, "taxi").unwrap().parent, None);
    assert_eq!(categories_of(&vault, &in_taxi), vec!["taxi".to_string()]);
    assert_eq!(categories_of(&vault, &own), vec!["other".to_string()]);
}

#[test]
fn an_unused_parent_lifts_without_a_target() {
    let (_dir, mut vault) = setup();
    scenarios::move_category(&mut vault, "taxi", Some("transport")).unwrap();
    scenarios::delete_category_tree(&mut vault, "transport", Some(ChildrenOnDelete::Lift), None)
        .unwrap();
    assert!(category(&vault, "transport").is_none());
    assert_eq!(category(&vault, "taxi").unwrap().parent, None);
}

#[test]
fn tree_errors_have_their_own_codes() {
    assert_eq!(
        Error::CategoryTree(CategoryTreeViolation::TooDeep).code(),
        "CATEGORY_TOO_DEEP"
    );
    assert_eq!(
        Error::CategoryTree(CategoryTreeViolation::ReassignRequired).code(),
        "CATEGORY_REASSIGN_REQUIRED"
    );
}
