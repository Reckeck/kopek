//! Subcategories (spec «Subcategories»): one level under a top-level category,
//! the same group as the parent. Pure decisions over a document; the writes
//! are the scenarios in `usecases::household::categories`.

use kopek_base::error::{CategoryTreeViolation, Error, Result};
use kopek_model::{
    Automation, BudgetPeriod, BudgetTarget, Category, CategoryGroup, CategoryTree,
    ChildrenOnDelete, VaultDoc,
};

use crate::bulk::TxCategories;
use crate::categories::{
    ensure_editable, find_category, used_by_automations, used_outside_automations,
};
use crate::category_removal::CategoryRemoval;

fn violation(rule: CategoryTreeViolation) -> Error {
    Error::CategoryTree(rule)
}

/// Whether `parent` may hold `key` (`None` = a category being created) of
/// `group`: an existing, live, top-level user category of the same group,
/// and `key` itself has no subcategories.
pub fn check_parent(
    doc: &VaultDoc,
    key: Option<&str>,
    parent: &str,
    group: CategoryGroup,
) -> Result<()> {
    if key == Some(parent) {
        return Err(violation(CategoryTreeViolation::Cycle));
    }
    let found = find_category(doc, parent)?;
    ensure_editable(doc, parent)?;
    if found.parent.is_some() {
        return Err(violation(CategoryTreeViolation::TooDeep));
    }
    if let Some(key) = key
        && CategoryTree::new(&doc.categories).has_children(key)
    {
        return Err(violation(CategoryTreeViolation::TooDeep));
    }
    if found.archived {
        return Err(violation(CategoryTreeViolation::ParentArchived));
    }
    if found.group != group {
        return Err(violation(CategoryTreeViolation::GroupMismatch));
    }
    Ok(())
}

/// Put a category under `parent`, or at the top level with `None`: the
/// category to write. Operations, rules and limits keep the key and follow.
pub fn plan_move_category(doc: &VaultDoc, key: &str, parent: Option<&str>) -> Result<Category> {
    let mut category = find_category(doc, key)?.clone();
    ensure_editable(doc, key)?;
    if let Some(parent) = parent {
        check_parent(doc, Some(key), parent, category.group)?;
    }
    category.parent = parent.map(str::to_string);
    Ok(category)
}

/// A regroup of `key` to `group`: its subcategories regrouped with it, and
/// a subcategory refused a group other than its parent's.
pub fn plan_regroup(doc: &VaultDoc, key: &str, group: CategoryGroup) -> Result<Vec<Category>> {
    let tree = CategoryTree::new(&doc.categories);
    if let Some(parent) = tree.parent_of(key).and_then(|parent| tree.find(parent))
        && parent.group != group
    {
        return Err(violation(CategoryTreeViolation::GroupMismatch));
    }
    Ok(tree
        .children_of(key)
        .into_iter()
        .filter(|child| child.group != group)
        .map(|child| Category {
            group,
            ..child.clone()
        })
        .collect())
}

/// Archive or restore with the tree: a parent takes its subcategories along
/// both ways; a subcategory of an archived parent cannot come back alone.
pub fn plan_archive_tree(doc: &VaultDoc, key: &str, archived: bool) -> Result<Vec<Category>> {
    let mut category = find_category(doc, key)?.clone();
    ensure_editable(doc, key)?;
    let tree = CategoryTree::new(&doc.categories);
    if !archived
        && tree
            .parent_of(key)
            .and_then(|parent| tree.find(parent))
            .is_some_and(|parent| parent.archived)
    {
        return Err(violation(CategoryTreeViolation::ParentArchived));
    }
    category.archived = archived;
    let mut out = vec![category];
    out.extend(
        tree.children_of(key)
            .into_iter()
            .filter(|child| child.archived != archived)
            .map(|child| Category {
                archived,
                ..child.clone()
            }),
    );
    Ok(out)
}

/// What a delete does to the document.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CategoryDeletion {
    /// Keys to drop from the list.
    pub remove: Vec<String>,
    /// Subcategories that become top-level.
    pub lift: Vec<String>,
    /// Every use of the first key becomes a use of the second.
    pub rekey: Vec<(String, String)>,
}

/// Delete a category (board «Delete category with subcategories»): one
/// without subcategories only when unused; a parent says what happens to its
/// subcategories — `Lift` (they stay, the parent goes; its own uses move to
/// `reassign_to`) or `Merge` (they go into the parent, which stays).
pub fn plan_delete_tree(
    doc: &VaultDoc,
    key: &str,
    automations: &[Automation],
    children: Option<ChildrenOnDelete>,
    reassign_to: Option<&str>,
) -> Result<CategoryDeletion> {
    ensure_editable(doc, key)?;
    let category = find_category(doc, key)?;
    let kids: Vec<String> = CategoryTree::new(&doc.categories)
        .children_of(key)
        .into_iter()
        .map(|child| child.key.clone())
        .collect();
    if kids.is_empty() {
        return plan_delete_leaf(doc, category, automations, reassign_to);
    }
    match children {
        None => Err(violation(CategoryTreeViolation::HasChildren)),
        Some(ChildrenOnDelete::Merge) => {
            if kids.iter().any(|kid| used_by_automations(automations, kid)) {
                return Err(violation(CategoryTreeViolation::InAutomation));
            }
            Ok(CategoryDeletion {
                rekey: kids
                    .iter()
                    .map(|kid| (kid.clone(), key.to_string()))
                    .collect(),
                remove: kids,
                lift: Vec::new(),
            })
        }
        Some(ChildrenOnDelete::Lift) => {
            if used_by_automations(automations, key) {
                return Err(violation(CategoryTreeViolation::InAutomation));
            }
            let mut rekey = Vec::new();
            if used_outside_automations(doc, key) {
                let target = reassign_to
                    .filter(|target| !target.is_empty())
                    .ok_or_else(|| violation(CategoryTreeViolation::ReassignRequired))?;
                check_target(doc, category, target)?;
                rekey.push((key.to_string(), target.to_string()));
            }
            Ok(CategoryDeletion {
                remove: vec![key.to_string()],
                lift: kids,
                rekey,
            })
        }
    }
}

/// Delete a category without subcategories. Unused: gone. Used by operations,
/// rules, limits or utility lines: they move to `reassign_to` (required), and
/// the category goes. An automation template that books it refuses the delete.
fn plan_delete_leaf(
    doc: &VaultDoc,
    category: &Category,
    automations: &[Automation],
    reassign_to: Option<&str>,
) -> Result<CategoryDeletion> {
    let key = category.key.as_str();
    let remove = vec![key.to_string()];
    if used_by_automations(automations, key) {
        return Err(violation(CategoryTreeViolation::InAutomation));
    }
    if !used_outside_automations(doc, key) {
        return Ok(CategoryDeletion {
            remove,
            ..CategoryDeletion::default()
        });
    }
    let target = reassign_to
        .filter(|target| !target.is_empty())
        .ok_or_else(|| violation(CategoryTreeViolation::ReassignRequired))?;
    check_target(doc, category, target)?;
    Ok(CategoryDeletion {
        remove,
        rekey: vec![(key.to_string(), target.to_string())],
        lift: Vec::new(),
    })
}

/// Where a deleted category's own uses may go: another live category on the same
/// side (spending kinds — everyday, fixed, savings — together, or income).
fn check_target(doc: &VaultDoc, category: &Category, target: &str) -> Result<()> {
    if target == category.key {
        return Err(violation(CategoryTreeViolation::Cycle));
    }
    let found = find_category(doc, target)?;
    ensure_editable(doc, target)?;
    if found.archived {
        return Err(Error::InvalidInput(format!(
            "category {target} is archived"
        )));
    }
    if (found.group == CategoryGroup::Income) != (category.group == CategoryGroup::Income) {
        return Err(violation(CategoryTreeViolation::GroupMismatch));
    }
    Ok(())
}

/// Apply a planned delete: re-key the uses (operations keep each key once and
/// fold a parent next to its own child), lift the subcategories, drop the
/// removed keys. Returns what an undo needs.
pub fn apply_deletion(doc: &mut VaultDoc, plan: &CategoryDeletion) -> CategoryRemoval {
    let removal = snapshot(doc, plan);
    for (from, to) in &plan.rekey {
        rekey(doc, from, to);
    }
    for category in &mut doc.categories {
        if plan.lift.contains(&category.key) {
            category.parent = None;
        }
    }
    doc.categories
        .retain(|category| !plan.remove.contains(&category.key));
    removal
}

/// The state of everything the plan is about to touch.
fn snapshot(doc: &VaultDoc, plan: &CategoryDeletion) -> CategoryRemoval {
    let old_keys: Vec<String> = plan.rekey.iter().map(|(old, _)| old.clone()).collect();
    let from = |key: &String| old_keys.contains(key);
    CategoryRemoval {
        categories: doc
            .categories
            .iter()
            .filter(|category| plan.remove.contains(&category.key))
            .cloned()
            .collect(),
        lifted: doc
            .categories
            .iter()
            .filter(|category| plan.lift.contains(&category.key))
            .cloned()
            .collect(),
        transactions: doc
            .transactions
            .iter()
            .filter(|tx| tx.meta().categories.iter().any(from))
            .map(|tx| TxCategories {
                id: tx.meta().id.clone(),
                categories: tx.meta().categories.clone(),
            })
            .collect(),
        rules: doc
            .categorization_rules
            .iter()
            .filter(|rule| from(&rule.category))
            .cloned()
            .collect(),
        budgets: doc
            .budgets
            .iter()
            .filter(|budget| matches!(&budget.target, BudgetTarget::Category(key) if from(key)))
            .cloned()
            .collect(),
        utility_items: doc
            .utility_items
            .iter()
            .filter(|item| from(&item.category))
            .cloned()
            .collect(),
    }
}

/// Every stored use of `from` becomes `to`: operations, rules, limits, utility
/// items. A limit moves unless `to` already has one for the same period and
/// currency: then `to` keeps its own and the old one is dropped (limits are
/// never summed).
fn rekey(doc: &mut VaultDoc, from: &str, to: &str) {
    let tree = CategoryTree::new(&doc.categories);
    for tx in &mut doc.transactions {
        let categories = &mut tx.meta_mut().categories;
        if !categories.iter().any(|key| key == from) {
            continue;
        }
        let mut seen = std::collections::HashSet::new();
        let renamed: Vec<String> = categories
            .iter()
            .map(|key| {
                if key == from {
                    to.to_string()
                } else {
                    key.clone()
                }
            })
            .filter(|key| seen.insert(key.clone()))
            .collect();
        *categories = tree.fold(&renamed);
    }
    for rule in &mut doc.categorization_rules {
        if rule.category == from {
            rule.category = to.to_string();
        }
    }
    let taken: Vec<(BudgetPeriod, String)> = doc
        .budgets
        .iter()
        .filter(|budget| matches!(&budget.target, BudgetTarget::Category(key) if key == to))
        .map(|budget| (budget.period, budget.currency.clone()))
        .collect();
    doc.budgets.retain_mut(|budget| {
        if !matches!(&budget.target, BudgetTarget::Category(key) if key == from) {
            return true;
        }
        if taken.contains(&(budget.period, budget.currency.clone())) {
            return false;
        }
        budget.target = BudgetTarget::Category(to.to_string());
        true
    });
    for item in &mut doc.utility_items {
        if item.category == from {
            item.category = to.to_string();
        }
    }
}
