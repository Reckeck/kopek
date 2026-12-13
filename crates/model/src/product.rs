//! The product directory (purchase-items W2.1): what the user buys again and again, named once. A line of a purchase
//! points at a product by `PurchaseItem::product_id`; the line keeps its own title, so a reader that knows nothing of
//! the directory still sees a name. Data only: the rules live in `kopek-money::products`.

use serde::{Deserialize, Serialize};

/// One product of the directory. Names are unique case- and space-insensitively (`kopek-money::products`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Product {
    pub id: String,
    pub name: String,
    /// What one of it is counted in («кг», «шт»); optional and remembered per product (W2.6).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit: Option<String>,
    /// The category it is usually bought under (`Category::key`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub category_id: Option<String>,
    #[serde(default)]
    pub archived: bool,
    /// RFC3339; empty on a product made before the field existed.
    #[serde(default)]
    pub created_at: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bare_product_reads_and_writes_without_the_optional_fields() {
        let product: Product =
            serde_json::from_value(serde_json::json!({ "id": "p1", "name": "Rice" })).unwrap();
        assert_eq!(product.unit, None);
        assert!(!product.archived);
        let written = serde_json::to_value(&product).unwrap();
        assert!(written.get("unit").is_none() && written.get("category_id").is_none());
        let packed = rmp_serde::to_vec_named(&product).unwrap();
        assert_eq!(rmp_serde::from_slice::<Product>(&packed).unwrap(), product);
    }

    #[test]
    fn a_vault_written_before_the_directory_loads_from_json_and_messagepack() {
        let mut old = serde_json::to_value(crate::VaultDoc::default()).unwrap();
        old.as_object_mut().unwrap().remove("products");
        let from_json: crate::VaultDoc = serde_json::from_value(old.clone()).unwrap();
        assert!(from_json.products.is_empty());
        let packed = rmp_serde::to_vec_named(&old).unwrap();
        let from_pack: crate::VaultDoc = rmp_serde::from_slice(&packed).unwrap();
        assert!(from_pack.products.is_empty());
    }
}
