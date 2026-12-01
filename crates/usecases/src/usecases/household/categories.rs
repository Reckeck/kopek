//! Scenarios of the categories area: each decides in `money::categories`, then
//! ends in one `vault.transact`. Rules go through `tx.collection`; a category
//! is keyed by `key`, not `id`, so it is written on the document itself.

use crate::error::{Error, Result};
use crate::kernel::tx::Tx;
use crate::model::category::{Category, CategoryGroup};
use crate::model::planning::CategorizationRule;
use crate::money::categories::{
    check_rule, new_rule, plan_create_category, plan_rule_order, plan_set_category_look,
    plan_update_category,
};
use crate::money::category_removal::{CategoryRemoval, restore_removal};
use crate::money::category_tree::{
    apply_deletion, check_parent, plan_archive_tree, plan_delete_tree, plan_move_category,
    plan_regroup,
};
use crate::service::Session;
use kopek_model::{CategoryIcon, ChildrenOnDelete, PeriodRule};

/// Put `category` in place of the one with its key.
fn replace_category(tx: &mut Tx<'_>, category: Category) -> Result<()> {
    let slot = tx
        .doc_mut()
        .categories
        .iter_mut()
        .find(|known| known.key == category.key)
        .ok_or_else(|| Error::Missing(format!("category {}", category.key)))?;
    *slot = category;
    Ok(())
}

/// Add a category. The key is taken from `key` or derived from the name,
/// made unique, and never changes afterwards.
pub fn create_category(
    vault: &mut Session,
    key: Option<&str>,
    name: &str,
    group: CategoryGroup,
) -> Result<Category> {
    create_category_ruled(vault, key, name, group, None)
}

/// [`create_category`] with the period rule its operations get when they have none (spec D3).
pub fn create_category_ruled(
    vault: &mut Session,
    key: Option<&str>,
    name: &str,
    group: CategoryGroup,
    period_rule: Option<PeriodRule>,
) -> Result<Category> {
    create_category_in(vault, key, name, group, period_rule, None)
}

/// [`create_category_ruled`] under `parent` (a subcategory) or at the top
/// level with `None`; a subcategory is in its parent's group.
pub fn create_category_in(
    vault: &mut Session,
    key: Option<&str>,
    name: &str,
    group: CategoryGroup,
    period_rule: Option<PeriodRule>,
    parent: Option<&str>,
) -> Result<Category> {
    let mut category = plan_create_category(&vault.doc, key, name, group)?;
    if let Some(parent) = parent.filter(|parent| !parent.is_empty()) {
        check_parent(&vault.doc, None, parent, group)?;
        category.parent = Some(parent.to_string());
    }
    category.period_rule = period_rule;
    vault.transact(|tx| {
        tx.doc_mut().categories.push(category.clone());
        Ok(category)
    })
}

/// Rename or regroup. Transactions store the key, so they follow along.
/// An empty name restores the built-in label; `essential: None` and
/// `passive: None` keep the flags as they are.
pub fn update_category(
    vault: &mut Session,
    key: &str,
    name: Option<&str>,
    group: CategoryGroup,
    essential: Option<bool>,
    passive: Option<bool>,
) -> Result<Category> {
    let category = plan_update_category(&vault.doc, key, name, group, essential, passive)?;
    let children = plan_regroup(&vault.doc, key, group)?;
    vault.transact(|tx| {
        replace_category(tx, category.clone())?;
        for child in children {
            replace_category(tx, child)?;
        }
        Ok(category)
    })
}

/// What an edit does to the stored period rule of a category.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PeriodRuleChange {
    Keep,
    Clear,
    Set(PeriodRule),
}

impl PeriodRuleChange {
    /// Read the two input fields; a rule together with a clear is refused.
    pub fn parse(period_rule: Option<PeriodRule>, clear: bool) -> Result<Self> {
        match (period_rule, clear) {
            (Some(_), true) => Err(Error::InvalidInput(
                "period_rule and clear_period_rule cannot be sent together".into(),
            )),
            (Some(rule), false) => Ok(Self::Set(rule)),
            (None, true) => Ok(Self::Clear),
            (None, false) => Ok(Self::Keep),
        }
    }
}

/// [`update_category`] that also changes the period rule as asked.
pub fn update_category_ruled(
    vault: &mut Session,
    key: &str,
    name: Option<&str>,
    group: CategoryGroup,
    flags: (Option<bool>, Option<bool>),
    change: PeriodRuleChange,
) -> Result<Category> {
    let mut category = plan_update_category(&vault.doc, key, name, group, flags.0, flags.1)?;
    match change {
        PeriodRuleChange::Keep => {}
        PeriodRuleChange::Clear => category.period_rule = None,
        PeriodRuleChange::Set(rule) => category.period_rule = Some(rule),
    }
    let children = plan_regroup(&vault.doc, key, group)?;
    vault.transact(|tx| {
        replace_category(tx, category.clone())?;
        for child in children {
            replace_category(tx, child)?;
        }
        Ok(category)
    })
}

/// Set or clear the icon and its colour of a category (both replaced as
/// given); returns the category as stored.
pub fn set_category_look(
    vault: &mut Session,
    key: &str,
    icon: Option<CategoryIcon>,
    color: Option<String>,
) -> Result<Category> {
    let category = plan_set_category_look(&vault.doc, key, icon, color)?;
    vault.transact(|tx| {
        replace_category(tx, category.clone())?;
        Ok(category)
    })
}

/// Archive or restore; a parent takes its subcategories along both ways.
pub fn archive_category(vault: &mut Session, key: &str, archived: bool) -> Result<()> {
    let changed = plan_archive_tree(&vault.doc, key, archived)?;
    vault.transact(|tx| {
        for category in changed {
            replace_category(tx, category)?;
        }
        Ok(())
    })
}

/// Put a category under `parent`, or at the top level with `None`.
pub fn move_category(vault: &mut Session, key: &str, parent: Option<&str>) -> Result<Category> {
    let category = plan_move_category(&vault.doc, key, parent.filter(|parent| !parent.is_empty()))?;
    vault.transact(|tx| {
        replace_category(tx, category.clone())?;
        Ok(category)
    })
}

/// Only an unused category can be deleted; otherwise archive it. The
/// automations are the planning area's: read through the vault (OD6).
pub fn delete_category(vault: &mut Session, key: &str) -> Result<()> {
    delete_category_tree(vault, key, None, None).map(|_| ())
}

/// [`delete_category`] of a parent too: `children` says whether its
/// subcategories are lifted to the top level (its own uses then move to
/// `reassign_to`) or merged into it (spec «Subcategories», board 523394).
pub fn delete_category_tree(
    vault: &mut Session,
    key: &str,
    children: Option<ChildrenOnDelete>,
    reassign_to: Option<&str>,
) -> Result<CategoryRemoval> {
    let automations = crate::usecases::planning::automations::automations(vault);
    let plan = plan_delete_tree(&vault.doc, key, &automations, children, reassign_to)?;
    vault.transact(|tx| Ok(apply_deletion(tx.doc_mut(), &plan)))
}

/// The undo of [`delete_category_tree`]: put the removed categories and every
/// use it moved back, all or nothing.
pub fn restore_category(vault: &mut Session, removal: CategoryRemoval) -> Result<()> {
    vault.transact(|tx| restore_removal(tx.doc_mut(), &removal))
}

/// Add a rule at the end of the list.
pub fn create_categorization_rule(
    vault: &mut Session,
    pattern: &str,
    category: &str,
) -> Result<CategorizationRule> {
    check_rule(&vault.doc, pattern, category)?;
    vault.transact(|tx| {
        let rule = new_rule(
            tx.doc(),
            uuid::Uuid::new_v4().to_string(),
            pattern,
            category,
        );
        tx.collection::<CategorizationRule>().insert(rule.clone())?;
        Ok(rule)
    })
}

pub fn update_categorization_rule(
    vault: &mut Session,
    id: &str,
    pattern: &str,
    category: &str,
    active: bool,
) -> Result<CategorizationRule> {
    check_rule(&vault.doc, pattern, category)?;
    vault.transact(|tx| {
        tx.collection::<CategorizationRule>()
            .update(id, |rule| {
                rule.pattern = pattern.trim().to_string();
                rule.category = category.to_string();
                rule.active = active;
                rule.clone()
            })
            .map_err(|_| Error::Missing(format!("rule {id}")))
    })
}

pub fn delete_categorization_rule(vault: &mut Session, id: &str) -> Result<()> {
    vault.transact(|tx| {
        tx.collection::<CategorizationRule>()
            .remove(id)
            .map(|_| ())
            .map_err(|_| Error::Missing(format!("rule {id}")))
    })
}

/// Put the rules in the given order; ids not listed keep their relative
/// order after the listed ones.
pub fn reorder_categorization_rules(vault: &mut Session, ids: &[String]) -> Result<()> {
    let order = plan_rule_order(&vault.doc, ids);
    vault.transact(|tx| {
        let mut rules = tx.collection::<CategorizationRule>();
        for (id, position) in order {
            rules.update(&id, |rule| rule.order = position)?;
        }
        Ok(())
    })
}
