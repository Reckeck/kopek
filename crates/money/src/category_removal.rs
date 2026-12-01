//! What a category delete changed, kept so that «Отменить» can put it back:
//! the removed categories, the lifted subcategories as they were, and the
//! previous state of every operation, rule, limit and utility line that
//! pointed at a removed key. The same shape as `bulk` (delete returns the
//! undo's input, a `restore_*` command takes it back).

use serde::{Deserialize, Serialize};

use kopek_base::error::{Error, Result};
use kopek_model::{Budget, CategorizationRule, Category, UtilityItem, VaultDoc};

use crate::bulk::TxCategories;

/// A finished category delete: enough to undo it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CategoryRemoval {
    /// The categories that were dropped.
    pub categories: Vec<Category>,
    /// Subcategories that were lifted to the top level, as they were.
    #[serde(default)]
    pub lifted: Vec<Category>,
    /// Operations whose categories changed, with the categories they had.
    #[serde(default)]
    pub transactions: Vec<TxCategories>,
    /// Rules that were re-pointed, as they were.
    #[serde(default)]
    pub rules: Vec<CategorizationRule>,
    /// Limits that were re-pointed or dropped, as they were.
    #[serde(default)]
    pub budgets: Vec<Budget>,
    /// Utility lines that were re-pointed, as they were.
    #[serde(default)]
    pub utility_items: Vec<UtilityItem>,
}

/// Put a removal back. Refused when a removed key has been taken again.
pub fn restore_removal(doc: &mut VaultDoc, removal: &CategoryRemoval) -> Result<()> {
    for category in &removal.categories {
        if doc.categories.iter().any(|known| known.key == category.key) {
            return Err(Error::AlreadyExists(format!("category {}", category.key)));
        }
    }
    doc.categories.extend(removal.categories.iter().cloned());
    for lifted in &removal.lifted {
        if let Some(slot) = doc
            .categories
            .iter_mut()
            .find(|known| known.key == lifted.key)
        {
            *slot = lifted.clone();
        }
    }
    for before in &removal.transactions {
        if let Some(tx) = doc
            .transactions
            .iter_mut()
            .find(|tx| tx.meta().id == before.id)
        {
            tx.meta_mut().categories = before.categories.clone();
        }
    }
    put_back(&mut doc.categorization_rules, &removal.rules, |rule| {
        rule.id.clone()
    });
    put_back(&mut doc.budgets, &removal.budgets, |budget| {
        budget.id.clone()
    });
    put_back(&mut doc.utility_items, &removal.utility_items, |item| {
        item.id.clone()
    });
    Ok(())
}

/// Replace each record by the old one with its id, or add it back when it was dropped.
fn put_back<Item: Clone>(list: &mut Vec<Item>, before: &[Item], id_of: impl Fn(&Item) -> String) {
    for old in before {
        match list.iter_mut().find(|item| id_of(item) == id_of(old)) {
            Some(slot) => *slot = old.clone(),
            None => list.push(old.clone()),
        }
    }
}
