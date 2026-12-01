//! Undoing a store change (kind, place, merge): the whole document as it was
//! before is kept and put back, unless the user's data changed in between.
//!
//! A snapshot of the whole document is the simplest way that is always right:
//! a merge rewrites references anywhere in the document (`replace_id`), so a
//! list of the touched parts would have to know every place an id can sit.
//! It costs one copy of the document, kept for one change at a time.
//!
//! What moves on its own (prices, rates, notices) and the sync bookkeeping are
//! not the user's data (nor the holdings:
//! they are worked out again from the operations, with new ids): they are neither compared nor put back.

use std::hash::{DefaultHasher, Hash, Hasher};

use kopek_base::error::{Error, Result};
use kopek_model::VaultDoc;

/// Fields of the document that change without the user and stay as they are now.
const VOLATILE: &[&str] = &[
    "sync",
    "holdings",
    "price_cache",
    "fx_cache",
    "notification_log",
    "inflation_points",
    "key_rates",
];

fn data_of(doc: &VaultDoc) -> Result<serde_json::Value> {
    let mut value = serde_json::to_value(doc).map_err(|err| Error::Serialize(err.to_string()))?;
    if let Some(map) = value.as_object_mut() {
        for field in VOLATILE {
            map.remove(*field);
        }
    }
    Ok(value)
}

/// A fingerprint of the user's data in `doc`.
pub fn data_print(doc: &VaultDoc) -> Result<u64> {
    let mut hasher = DefaultHasher::new();
    data_of(doc)?.to_string().hash(&mut hasher);
    Ok(hasher.finish())
}

/// `before`'s data with `current`'s volatile fields.
pub fn restored(before: &VaultDoc, current: &VaultDoc) -> Result<VaultDoc> {
    let mut value = data_of(before)?;
    let now = serde_json::to_value(current).map_err(|err| Error::Serialize(err.to_string()))?;
    if let (Some(map), Some(now)) = (value.as_object_mut(), now.as_object()) {
        for field in VOLATILE {
            if let Some(kept) = now.get(*field) {
                map.insert((*field).to_string(), kept.clone());
            }
        }
    }
    serde_json::from_value(value).map_err(|err| Error::Deserialize(err.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::PricePoint;

    fn doc() -> VaultDoc {
        VaultDoc {
            id: "v".into(),
            ..VaultDoc::default()
        }
    }

    #[test]
    fn volatile_fields_do_not_change_the_print_and_stay_current() {
        let before = doc();
        let mut current = before.clone();
        current.price_cache.push(PricePoint {
            asset_key: "btc".into(),
            ..PricePoint::default()
        });
        assert_eq!(data_print(&before).unwrap(), data_print(&current).unwrap());
        assert_eq!(restored(&before, &current).unwrap().price_cache.len(), 1);
    }

    #[test]
    fn user_data_changes_the_print_and_is_put_back() {
        let before = doc();
        let mut current = before.clone();
        current.id = "other".into();
        assert_ne!(data_print(&before).unwrap(), data_print(&current).unwrap());
        assert_eq!(restored(&before, &current).unwrap().id, "v");
    }
}
