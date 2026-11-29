//! One level of subcategories over the flat category list, and the counting
//! rule every total follows (spec «Subcategories»): an operation counts once
//! in every category it carries and once in the parent of each of those.

use std::collections::BTreeSet;

use crate::category::Category;

/// Read-only view of the categories as a two-level tree.
#[derive(Debug, Clone, Copy)]
pub struct CategoryTree<'doc> {
    categories: &'doc [Category],
}

impl<'doc> CategoryTree<'doc> {
    pub fn new(categories: &'doc [Category]) -> Self {
        Self { categories }
    }

    pub fn find(&self, key: &str) -> Option<&'doc Category> {
        self.categories.iter().find(|category| category.key == key)
    }

    /// The parent's key of a known subcategory; `None` at the top level or
    /// for an unknown key.
    pub fn parent_of(&self, key: &str) -> Option<&'doc str> {
        self.find(key)
            .and_then(|category| category.parent.as_deref())
            .filter(|parent| *parent != key)
    }

    /// The top-level category a key belongs to: its parent, or itself.
    pub fn root_of<'key>(&self, key: &'key str) -> &'key str
    where
        'doc: 'key,
    {
        self.parent_of(key).unwrap_or(key)
    }

    /// The subcategories of `key`, in list order.
    pub fn children_of(&self, key: &str) -> Vec<&'doc Category> {
        self.categories
            .iter()
            .filter(|category| category.parent.as_deref() == Some(key) && category.key != key)
            .collect()
    }

    pub fn has_children(&self, key: &str) -> bool {
        !self.children_of(key).is_empty()
    }

    /// Drop every key whose own child is also listed: `[groceries, water]`
    /// becomes `[water]`. The order of the rest is kept.
    pub fn fold(&self, keys: &[String]) -> Vec<String> {
        keys.iter()
            .filter(|key| {
                !keys
                    .iter()
                    .any(|other| self.parent_of(other) == Some(key.as_str()))
            })
            .cloned()
            .collect()
    }

    /// Whether an operation carrying `keys` counts in `target`: it carries
    /// `target` or one of its subcategories.
    pub fn covers(&self, target: &str, keys: &[String]) -> bool {
        keys.iter()
            .any(|key| key == target || self.parent_of(key) == Some(target))
    }

    /// Whether an operation carrying `keys` is in `target` itself, without
    /// any of its subcategories («Без подкатегории»).
    pub fn exact(&self, target: &str, keys: &[String]) -> bool {
        keys.iter().any(|key| key == target)
            && !keys.iter().any(|key| self.parent_of(key) == Some(target))
    }

    /// Every category an operation carrying `keys` counts in, each once:
    /// the keys and their parents.
    pub fn rollup(&self, keys: &[String]) -> BTreeSet<String> {
        let mut out = BTreeSet::new();
        for key in keys {
            out.insert(key.clone());
            if let Some(parent) = self.parent_of(key) {
                out.insert(parent.to_string());
            }
        }
        out
    }

    /// The top-level categories an operation carrying `keys` counts in, each once.
    pub fn roots(&self, keys: &[String]) -> BTreeSet<String> {
        keys.iter()
            .map(|key| self.root_of(key).to_string())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::category::CategoryGroup;
    use proptest::prelude::*;

    fn category(key: &str, parent: Option<&str>) -> Category {
        Category {
            parent: parent.map(str::to_string),
            ..Category::builtin(key, CategoryGroup::Daily)
        }
    }

    fn sample() -> Vec<Category> {
        vec![
            category("groceries", None),
            category("water", Some("groceries")),
            category("bread", Some("groceries")),
            category("transport", None),
            category("taxi", Some("transport")),
            category("gifts", None),
        ]
    }

    fn keys(raw: &[&str]) -> Vec<String> {
        raw.iter().map(|key| key.to_string()).collect()
    }

    #[test]
    fn a_parent_next_to_its_own_child_folds_into_the_child() {
        let categories = sample();
        let tree = CategoryTree::new(&categories);
        assert_eq!(
            tree.fold(&keys(&["groceries", "water", "bread"])),
            keys(&["water", "bread"])
        );
        assert_eq!(
            tree.fold(&keys(&["transport", "water"])),
            keys(&["transport", "water"])
        );
    }

    #[test]
    fn a_parent_covers_its_children_and_a_child_only_itself() {
        let categories = sample();
        let tree = CategoryTree::new(&categories);
        let carried = keys(&["water", "bread"]);
        assert!(tree.covers("groceries", &carried));
        assert!(tree.covers("water", &carried));
        assert!(!tree.covers("transport", &carried));
        assert!(!tree.exact("groceries", &carried));
        assert!(tree.exact("groceries", &keys(&["groceries", "gifts"])));
    }

    #[test]
    fn rollup_counts_a_parent_once_for_several_of_its_children() {
        let categories = sample();
        let tree = CategoryTree::new(&categories);
        let counted = tree.rollup(&keys(&["water", "bread", "taxi"]));
        assert_eq!(
            counted.into_iter().collect::<Vec<_>>(),
            keys(&["bread", "groceries", "taxi", "transport", "water"])
        );
        assert_eq!(
            tree.roots(&keys(&["water", "bread", "gifts"]))
                .into_iter()
                .collect::<Vec<_>>(),
            keys(&["gifts", "groceries"])
        );
    }

    #[test]
    fn a_self_parent_is_read_as_top_level() {
        let categories = vec![category("loop", Some("loop"))];
        let tree = CategoryTree::new(&categories);
        assert_eq!(tree.parent_of("loop"), None);
        assert!(!tree.has_children("loop"));
    }

    proptest! {
        /// Folding is idempotent, never empties a non-empty list, and never
        /// changes which categories the operation counts in.
        #[test]
        fn fold_keeps_what_the_operation_counts_in(
            picks in proptest::collection::vec(0usize..6, 1..6),
        ) {
            let categories = sample();
            let tree = CategoryTree::new(&categories);
            let carried: Vec<String> = picks
                .iter()
                .map(|index| categories[*index].key.clone())
                .collect();
            let folded = tree.fold(&carried);
            prop_assert!(!folded.is_empty());
            prop_assert_eq!(tree.fold(&folded), folded.clone());
            prop_assert_eq!(tree.rollup(&folded), tree.rollup(&carried));
        }
    }
}
