//! The mask: what the vault browser never sends over IPC. Applied here, before serialization,
//! so the frontend holds nothing to hide.
//!
//! Sources, in order: a secret collection of the sync registry (every leaf), a secret field of
//! the registry, [`DEV_MASKED_FIELDS`], record snapshots kept as JSON text inside the
//! bookkeeping collections ([`DEV_EMBEDDING`]), and a net over key names and URL values
//! ([`credential_like`], [`credential_url`]).

use serde_json::Value;

use crate::model::registry;

/// What a masked value reads as.
pub const MASK: &str = "••••••";

/// Credential-like fields the registry does not flag, as `(collection, field)`.
///
/// Scan of 2026-12-25 (`Settings`, `SyncState`, `PairedAgent`, `AgentAccessSettings`,
/// `TaxSettings`, `DocumentSettings`): no token, password or private key is stored in them;
/// `public_key` of a peer or an agent is public and shown. An attachment link is a user-pasted
/// address that may carry a share token.
pub const DEV_MASKED_FIELDS: &[(&str, &str)] = &[("attachments", "url")];

/// Collections whose records hold snapshots of other records as JSON text (`sync.batches`,
/// `agent_changes[*].records`): the text is masked by the rules of the collection it names.
pub const DEV_EMBEDDING: &[&str] = &["sync", "agent_changes"];

/// Fields that hold such a snapshot.
const SNAPSHOT_FIELDS: &[&str] = &["value", "before", "after"];

/// Parts of a key name that mark a credential, compared in lower case.
pub const CREDENTIAL_WORDS: &[&str] = &[
    "secret",
    "password",
    "passphrase",
    "mnemonic",
    "seed",
    "private",
    "credential",
    "authorization",
    "cookie",
    "api_key",
    "apikey",
    "token",
];

/// Key names that contain a credential word and are not one: the crypto module's token tables.
pub const DEV_PLAIN_KEYS: &[&str] = &[
    "token_key",
    "token_name",
    "token_decimals",
    "tokens",
    "crypto_tokens",
];

/// Whether a key name reads as a credential, whatever collection it is in.
pub fn credential_like(key: &str) -> bool {
    let lower = key.to_lowercase();
    if DEV_PLAIN_KEYS.contains(&lower.as_str()) || lower.starts_with("crypto_tokens:") {
        return false;
    }
    CREDENTIAL_WORDS.iter().any(|word| lower.contains(word))
}

/// Whether a text is an address that carries a credential: user info before the host, or a
/// query parameter named like one.
pub fn credential_url(text: &str) -> bool {
    let Some((_, rest)) = text.split_once("://") else {
        return false;
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or_default();
    if authority.contains('@') {
        return true;
    }
    rest.split_once('?').is_some_and(|(_, query)| {
        query
            .split(['&', '#'])
            .filter_map(|pair| pair.split_once('='))
            .any(|(name, _)| credential_like(name) || name.eq_ignore_ascii_case("key"))
    })
}

/// Whether every value of the collection is masked.
pub fn masked_collection(collection: &str) -> bool {
    registry::is_secret(collection)
}

/// Whether the collection holds anything the registry calls a credential.
fn sensitive(collection: &str) -> bool {
    registry::is_secret(collection)
        || registry::find(collection).is_some_and(|rule| !rule.secret_fields.is_empty())
        || DEV_MASKED_FIELDS
            .iter()
            .any(|(name, _)| *name == collection)
}

fn masked_field(collection: &str, field: &str) -> bool {
    registry::is_secret_field(collection, field) || DEV_MASKED_FIELDS.contains(&(collection, field))
}

/// Every leaf becomes the mask; key names and the shape stay, `null` stays.
fn mask_all(value: &mut Value) {
    match value {
        Value::Null => {}
        Value::Array(items) => items.iter_mut().for_each(mask_all),
        Value::Object(fields) => fields.values_mut().for_each(mask_all),
        _ => *value = Value::String(MASK.to_string()),
    }
}

/// The collection a bookkeeping entry talks about: its `collection`, or the head of a
/// `collection:key` in `key`.
fn named_collection(fields: &serde_json::Map<String, Value>) -> Option<String> {
    if let Some(Value::String(name)) = fields.get("collection") {
        return Some(name.clone());
    }
    match fields.get("key") {
        Some(Value::String(key)) => key.split_once(':').map(|(name, _)| name.to_string()),
        _ => None,
    }
}

/// A snapshot of a record of `about`, kept as JSON text: masked whole when that collection
/// holds credentials, otherwise parsed and masked like a record of it.
fn mask_snapshot(about: &str, value: &mut Value) {
    let Value::String(text) = value else {
        return;
    };
    if sensitive(about) {
        *value = Value::String(MASK.to_string());
        return;
    }
    if let Ok(mut parsed) = serde_json::from_str::<Value>(text)
        && (parsed.is_object() || parsed.is_array())
    {
        walk(about, &mut parsed, true, None, false);
        *value = parsed;
    }
}

/// `top`: the value is a record (or a single), so the registry's field flags apply to its keys.
/// `about`: the collection a surrounding bookkeeping entry names. `embedding`: inside a
/// collection of [`DEV_EMBEDDING`].
fn walk(collection: &str, value: &mut Value, top: bool, about: Option<&str>, embedding: bool) {
    match value {
        Value::Array(items) => {
            for item in items {
                walk(collection, item, false, about, embedding);
            }
        }
        Value::Object(fields) => {
            let named = if embedding {
                named_collection(fields)
            } else {
                None
            };
            let about = named.as_deref().or(about);
            for (key, item) in fields.iter_mut() {
                if credential_like(key) || (top && masked_field(collection, key)) {
                    mask_all(item);
                } else if let Some(about) = about
                    && item.is_string()
                    && SNAPSHOT_FIELDS.contains(&key.as_str())
                {
                    mask_snapshot(about, item);
                } else {
                    walk(collection, item, false, about, embedding);
                }
            }
        }
        Value::String(text) if credential_url(text) => {
            *value = Value::String(MASK.to_string());
        }
        _ => {}
    }
}

/// Masks one record (or the whole single) of `collection` in place.
pub fn mask_record(collection: &str, value: &mut Value) {
    if masked_collection(collection) {
        mask_all(value);
    } else {
        walk(
            collection,
            value,
            true,
            None,
            DEV_EMBEDDING.contains(&collection),
        );
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn masked(collection: &str, mut value: Value) -> Value {
        mask_record(collection, &mut value);
        value
    }

    #[test]
    fn a_secret_collection_keeps_its_shape_and_no_value() {
        let record = masked(
            "attachment_keys",
            json!({"id": "att-1", "key": "SENTINEL", "n": 3, "none": null}),
        );
        assert_eq!(
            record,
            json!({"id": MASK, "key": MASK, "n": MASK, "none": null})
        );
        let exchanges = masked(
            "exchanges",
            json!({"bybit": [{"store_id": "s1", "api_key": "SENTINEL", "api_secret": "SENTINEL"}]}),
        );
        assert!(!exchanges.to_string().contains("SENTINEL"));
        assert!(exchanges.to_string().contains("api_secret"));
    }

    #[test]
    fn a_registry_secret_field_is_masked_and_the_rest_is_shown() {
        let var = masked(
            "workflow_vars",
            json!({"scope": "global", "name": "rate", "value": "SENTINEL"}),
        );
        assert_eq!(
            var,
            json!({"scope": "global", "name": "rate", "value": MASK})
        );
        let source = masked(
            "data_sources",
            json!({"id": "d1", "name": "Bank", "url": "https://bank.example/SENTINEL"}),
        );
        assert_eq!(source["url"], MASK);
        assert_eq!(source["name"], "Bank");
    }

    #[test]
    fn the_field_flag_applies_to_the_record_not_to_a_nested_object() {
        let record = masked("workflow_vars", json!({"name": "x", "meta": {"value": 1}}));
        assert_eq!(record["meta"]["value"], 1);
    }

    #[test]
    fn a_credential_like_key_is_masked_in_any_collection_at_any_depth() {
        let record = masked(
            "workflows",
            json!({"id": "w1", "nodes": [{"config": {
                "apiKey": "SENTINEL", "access_token": "SENTINEL", "Authorization": "Bearer SENTINEL",
                "password": {"deep": "SENTINEL"}, "url": "https://example.org/rates"
            }}]}),
        );
        assert!(!record.to_string().contains("SENTINEL"));
        assert_eq!(
            record["nodes"][0]["config"]["url"],
            "https://example.org/rates"
        );
        assert_eq!(record["id"], "w1");
    }

    #[test]
    fn the_token_tables_of_the_crypto_module_are_not_credentials() {
        for key in DEV_PLAIN_KEYS {
            assert!(!credential_like(key), "{key}");
        }
        assert!(!credential_like("crypto_tokens:eth:0xabc"));
        assert!(!credential_like("public_key"));
        for key in [
            "token",
            "refresh_token",
            "apiSecret",
            "API_KEY",
            "seed_phrase",
        ] {
            assert!(credential_like(key), "{key}");
        }
    }

    #[test]
    fn an_address_with_a_credential_is_masked_by_its_value() {
        assert!(credential_url("https://user:SENTINEL@host/path"));
        assert!(credential_url("https://host/path?token=SENTINEL"));
        assert!(credential_url("https://host/v1?x=1&key=SENTINEL"));
        assert!(!credential_url("https://host/path?page=2"));
        assert!(!credential_url("a note about user@example.org"));
        let record = masked(
            "contacts",
            json!({"note": "https://host/x?apikey=SENTINEL"}),
        );
        assert_eq!(record["note"], MASK);
    }

    #[test]
    fn a_snapshot_of_a_sensitive_collection_in_the_sync_batches_is_masked_whole() {
        let sync = masked(
            "sync",
            json!({"batches": [{"id": "b1", "entries": [
                {"key": "workflow_vars:rate", "before": {"value": "{\"name\":\"rate\",\"value\":\"SENTINEL\"}", "stamps": null}, "after": {"value": null}},
                {"key": "attachment_keys:att-1", "before": {"value": "{\"id\":\"att-1\",\"key\":\"SENTINEL\"}"}, "after": {"value": null}},
                {"key": "contacts:c1", "before": {"value": "{\"id\":\"c1\",\"name\":\"Anna\",\"api_token\":\"SENTINEL\"}"}, "after": {"value": null}}
            ]}]}),
        );
        let text = sync.to_string();
        assert!(!text.contains("SENTINEL"), "{text}");
        let entries = &sync["batches"][0]["entries"];
        assert_eq!(entries[0]["before"]["value"], MASK);
        assert_eq!(entries[1]["before"]["value"], MASK);
        assert_eq!(entries[2]["before"]["value"]["name"], "Anna");
        assert_eq!(entries[2]["before"]["value"]["api_token"], MASK);
    }

    #[test]
    fn a_snapshot_in_an_agent_change_follows_its_collection() {
        let change = masked(
            "agent_changes",
            json!({"id": "ch1", "records": [
                {"collection": "data_sources", "id": "d1", "before": null, "after": "{\"url\":\"https://x/SENTINEL\"}"},
                {"collection": "categories", "id": "c1", "before": "{\"name\":\"Food\"}", "after": null}
            ]}),
        );
        assert!(!change.to_string().contains("SENTINEL"));
        assert_eq!(change["records"][0]["after"], MASK);
        assert_eq!(change["records"][1]["before"]["name"], "Food");
    }

    #[test]
    fn every_registry_flag_is_a_mask_whatever_the_collection_is_called() {
        for rule in registry::COLLECTIONS {
            if rule.secret {
                assert!(masked_collection(rule.name), "{}", rule.name);
                let record = masked(rule.name, json!({"anything": "SENTINEL"}));
                assert_eq!(record["anything"], MASK, "{}", rule.name);
            }
            for field in rule.secret_fields {
                let mut record = serde_json::Map::new();
                record.insert((*field).to_string(), json!("SENTINEL"));
                let record = masked(rule.name, Value::Object(record));
                assert_eq!(record[*field], MASK, "{}.{field}", rule.name);
            }
        }
        assert!(masked_collection("exchanges"));
    }

    #[test]
    fn the_extra_field_list_is_pinned() {
        assert_eq!(DEV_MASKED_FIELDS, &[("attachments", "url")]);
        assert_eq!(DEV_EMBEDDING, &["sync", "agent_changes"]);
    }
}
