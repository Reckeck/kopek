//! Spending and income categories, grouped the way the budget reads them.

use serde::{Deserialize, Serialize};

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum CategoryGroup {
    Income,
    /// Mandatory monthly costs: rent, utilities, loan payments.
    Fixed,
    /// Everyday spending the daily budget is about.
    #[default]
    Daily,
    Savings,
    /// Bookkeeping (trading, fees, transfers): outside budgets and month totals.
    Service,
}

/// What happens to the subcategories when their parent is deleted.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum ChildrenOnDelete {
    /// «Поднять наверх»: they become top-level categories; the parent goes.
    Lift,
    /// «Слить»: they go, their uses become the parent's; the parent stays.
    Merge,
}

/// What kind of mark a category's icon is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum CategoryIconKind {
    /// A name from the app's icon set (`shopping-cart`); the screen draws it.
    Lucide,
    /// One emoji (it may be a sequence of code points, a flag or a family).
    Emoji,
    /// One or two letters, digits or signs («ЖК», «₽»).
    Symbol,
}

/// The icon a user gave a category: a kind and its value.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct CategoryIcon {
    pub kind: CategoryIconKind,
    pub value: String,
}

/// The background colours a category's icon may have, by token name: the
/// screen maps each to its theme colour. A name outside the list is refused.
pub const CATEGORY_COLORS: &[&str] = &[
    "neutral", "mint", "sand", "rose", "green", "amber", "slate", "purple", "red", "ink",
];

/// Longest icon value of each kind, in characters (code points). A lucide
/// name is ASCII kebab-case; an emoji can be a long joined sequence.
const MAX_LUCIDE: usize = 40;
const MAX_EMOJI: usize = 16;
const MAX_SYMBOL: usize = 2;

impl CategoryIcon {
    /// Whether the value fits its kind: a lucide name is lowercase letters,
    /// digits and `-`; an emoji is one short sequence with no spaces or ASCII
    /// letters; a symbol is one or two visible characters.
    pub fn is_valid(&self) -> bool {
        let value = self.value.as_str();
        let length = value.chars().count();
        if length == 0 || value.chars().any(char::is_whitespace) {
            return false;
        }
        match self.kind {
            CategoryIconKind::Lucide => {
                length <= MAX_LUCIDE
                    && value.chars().all(|letter| {
                        letter.is_ascii_lowercase() || letter.is_ascii_digit() || letter == '-'
                    })
            }
            CategoryIconKind::Emoji => {
                length <= MAX_EMOJI && !value.chars().any(|letter| letter.is_ascii_alphanumeric())
            }
            CategoryIconKind::Symbol => {
                length <= MAX_SYMBOL && !value.chars().any(char::is_control)
            }
        }
    }
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Category {
    /// Stable key stored on transactions; never changes.
    pub key: String,
    /// User label; `None` means the built-in translation `categories.default.<key>`.
    pub name: Option<String>,
    pub group: CategoryGroup,
    /// Hidden from pickers; existing transactions keep it.
    pub archived: bool,
    /// Whether everyday spending here is a must (plan C1). `None` takes the
    /// default by key ([`DEFAULT_ESSENTIAL`]); only `Daily` reads it, `Fixed`
    /// is always essential.
    // new data may lack it: `None` is the legitimate "take the default by key" value.
    #[serde(default)]
    pub essential: Option<bool>,
    /// Whether income here comes from capital rather than work (plan D).
    /// `None` takes the default by key ([`DEFAULT_PASSIVE`]); only `Income`
    /// reads it.
    // new data may lack it: `None` is the legitimate "take the default by key" value.
    #[serde(default)]
    pub passive: Option<bool>,
    /// The default «за причину» of an operation in this category (spec D1);
    /// applied at creation only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub period_rule: Option<crate::template::PeriodRule>,
    /// The parent's key when this is a subcategory («Продукты › Вода»); `None`
    /// at the top level. One level only: a parent never has a parent itself.
    // older data lacks it: `None` is the legitimate "top level" value.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub parent: Option<String>,
    /// The icon the user chose; `None` shows the built-in one of the key.
    // older data lacks it: `None` is the legitimate "built-in icon" value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub icon: Option<CategoryIcon>,
    /// The background colour of the icon, one of [`CATEGORY_COLORS`]; `None`
    /// is the neutral default.
    // older data lacks it: `None` is the legitimate "neutral" value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub color: Option<String>,
    /// УСН 15 % «К вычету» by default for its operations (v35-q5, user-editable); `None` is not deductible. No
    /// category ships on: the spec names none (ADR 07).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub deductible: Option<bool>,
}

impl Category {
    pub fn builtin(key: &str, group: CategoryGroup) -> Self {
        Self {
            key: key.to_string(),
            name: None,
            group,
            archived: false,
            essential: None,
            passive: None,
            period_rule: None,
            parent: None,
            icon: None,
            deductible: None,
            color: None,
        }
    }

    /// Mandatory spending: every `Fixed` category, and `Daily` ones flagged
    /// by the user or, without a flag, by [`DEFAULT_ESSENTIAL`].
    pub fn is_essential(&self) -> bool {
        match self.group {
            CategoryGroup::Fixed => true,
            CategoryGroup::Daily => self
                .essential
                .unwrap_or_else(|| DEFAULT_ESSENTIAL.contains(&self.key.as_str())),
            _ => false,
        }
    }

    /// Income from capital: `Income` categories flagged by the user or, without
    /// a flag, by [`DEFAULT_PASSIVE`].
    pub fn is_passive(&self) -> bool {
        self.group == CategoryGroup::Income
            && self.passive.unwrap_or_else(|| is_passive_key(&self.key))
    }
}

/// Income that counts as passive until the user says otherwise (plan
/// decision 22): returns on capital, not cashback or gifts. `earn` is what
/// the Bybit Earn import books.
pub const DEFAULT_PASSIVE: &[&str] = &[
    "deposit_interest",
    "earn",
    "dividends",
    "coupons",
    "staking",
    "rent_income",
];

/// The default passive flag for a key, also for keys with no category record.
pub fn is_passive_key(key: &str) -> bool {
    DEFAULT_PASSIVE.contains(&key)
}

/// Everyday categories that count as mandatory until the user says otherwise
/// (plan decision 18).
pub const DEFAULT_ESSENTIAL: &[&str] = &[
    "groceries",
    "transport",
    "fuel",
    "medicine",
    "pharmacy",
    "household_chemicals",
    "pets",
    "therapy",
    "education",
    "repair",
    "family_help",
];

/// Built-in categories added after vaults already existed, by the revision
/// that brought them. An older vault receives each batch once when opened.
pub const CATEGORY_ADDITIONS: &[(u32, &[&str])] =
    &[(1, &["dividends", "coupons", "staking", "rent_income"])];

/// The latest revision in [`CATEGORY_ADDITIONS`]: what a new vault starts at.
pub const CATEGORIES_REV: u32 = 1;

/// Marks every operation brought in from an exchange, so they can be found
/// and told apart from the ones entered by hand.
pub const EXCHANGE_IMPORT_CATEGORY: &str = "exchange_import";

/// Categories a new vault starts with (plan §7.1, after the T—Zh budget table).
pub fn default_categories() -> Vec<Category> {
    use CategoryGroup::*;
    let groups: [(CategoryGroup, &[&str]); 5] = [
        (
            Income,
            &[
                "salary",
                "advance",
                "bonus",
                "freelance",
                "side_job",
                "gift_received",
                "cashback",
                "deposit_interest",
                "dividends",
                "coupons",
                "staking",
                "rent_income",
                "income_other",
            ],
        ),
        (
            Fixed,
            &[
                "rent_mortgage",
                "utilities",
                "internet",
                "mobile",
                "loan_payment",
                "loan_interest",
                "installments",
                "taxes",
                "insurance",
                "subscriptions",
            ],
        ),
        (
            Daily,
            &[
                "groceries",
                "food_delivery",
                "transport",
                "taxi",
                "fuel",
                "medicine",
                "pharmacy",
                "therapy",
                "sport",
                "education",
                "clothing",
                "beauty",
                "household_chemicals",
                "pets",
                "family_help",
                "gifts",
                "repair",
                "household",
                "entertainment",
                "travel",
                "other",
            ],
        ),
        (Savings, &["savings"]),
        (
            Service,
            &[
                "trading",
                "fee",
                "transfer",
                "exchange",
                "opening_balance",
                EXCHANGE_IMPORT_CATEGORY,
            ],
        ),
    ];
    groups
        .iter()
        .flat_map(|(group, keys)| keys.iter().map(|key| Category::builtin(key, *group)))
        .collect()
}
