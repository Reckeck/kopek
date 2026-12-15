//! The product directory (purchase-items W2): the inputs of its commands. The views live with their rules
//! (`kopek_money::products`, `kopek_reports::product_spending`).

use serde::{Deserialize, Serialize};

use kopek_model::Product;

/// A new product, or an old free title adopted as one.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductDraft {
    pub name: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub category_id: Option<String>,
}

/// A change of a product: a field left out is kept; an empty unit or category clears it.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UpdateProductInput {
    pub id: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub name: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub category_id: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub archived: Option<bool>,
}

/// Move every line of `from` to `into` and remove `from`.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct MergeProductsInput {
    pub from: String,
    pub into: String,
}

/// An edited product.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UpdatedProduct {
    #[serde(flatten)]
    pub product: Product,
    /// Set when a new name took purchase lines: `undo_store_change` takes it to put the name and those lines back.
    /// `None` means «undo by the reverse edit»: nothing but the product changed.
    pub undo_token: Option<String>,
}

/// What a merge made: the product that stays, and the token `undo_store_change` takes to bring the other one back.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct MergedProducts {
    pub product: Product,
    pub undo_token: String,
}

/// The combobox of «Что купили» (W2.2).
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SuggestProductsInput {
    #[serde(default)]
    pub query: String,
    /// The price currency of the lines being typed (lower case); the last price is in it.
    pub price_currency: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub category_id: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub limit: Option<u32>,
}

/// «Как в прошлый раз» (W2.3): the place is the payee of the payment being typed, a contact or a typed name.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct LastPurchaseListInput {
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub contact_id: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub payee: Option<String>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub category_id: Option<String>,
}

/// The one-tap chips under the field (W2.3).
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TopProductsInput {
    pub category_id: String,
    pub price_currency: String,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub limit: Option<u32>,
}

/// «Товары» in a budget category's detail (W2.4); `basis` as the Budget page reads.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ProductsSpendingInput {
    pub category_id: String,
    /// `YYYY-MM`.
    pub month: String,
    /// How the month is read; the Budget page's default (`period`) when left out.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub basis: Option<kopek_model::ReportBasis>,
}

/// «Моя инфляция» (W3): the window is the 12 month steps ending in `month`.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflationInput {
    /// `YYYY-MM`.
    pub month: String,
}
