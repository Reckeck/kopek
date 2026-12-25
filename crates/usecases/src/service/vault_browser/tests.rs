use serde_json::json;

use super::*;
use crate::service::test_support::{empty_vault, income, setup};
use kopek_model::{
    AgentChange, AttachmentKey, ChangeAuthor, ChangeCounts, ChangeResult, ExchangeKeys,
    RecordChange, VarScope, WorkflowVar,
};

const SENTINEL: &str = "SENTINEL-9f3c";

fn input(collection: &str) -> DevRecordsInput {
    DevRecordsInput {
        collection: collection.into(),
        ..DevRecordsInput::default()
    }
}

/// A document with a sentinel wherever a credential can sit.
fn seeded() -> (tempfile::TempDir, crate::service::Session) {
    let (dir, mut vault) = setup();
    let doc = &mut vault.doc;
    doc.exchanges.bybit.push(ExchangeKeys {
        store_id: "store-1".into(),
        api_key: SENTINEL.into(),
        api_secret: SENTINEL.into(),
        spot_store_id: None,
        futures_store_id: None,
    });
    doc.crypto_exchange_keys.push(
        serde_json::from_value(json!({
            "store_id": "store-2", "api_key": SENTINEL, "api_secret": SENTINEL, "verified": true
        }))
        .expect("an exchange key record"),
    );
    doc.crypto_networks.push(
        serde_json::from_value(json!({
            "chain": "ethereum",
            "rpc": format!("https://node.example/v1/{SENTINEL}"),
            "blockscout_key": SENTINEL
        }))
        .expect("a network record"),
    );
    doc.attachment_keys.push(AttachmentKey {
        id: "att-1".into(),
        key: SENTINEL.into(),
    });
    doc.workflow_vars.push(WorkflowVar {
        scope: VarScope::Global,
        name: "rate".into(),
        value: SENTINEL.into(),
        updated_at: "2026-12-25T10:00:00Z".into(),
    });
    let source = json!({
        "id": "src-1", "name": "Bank rates", "url": format!("https://bank.example/{SENTINEL}"),
        "method": {"kind": "json", "path": "data.rate"}, "output": "number", "interval": "day",
        "created_at": "2026-12-25T10:00:00Z", "updated_at": "2026-12-25T10:00:00Z"
    });
    doc.data_sources
        .push(serde_json::from_value(source).expect("a data source"));
    doc.agent_changes.push(AgentChange {
        id: "change-1".into(),
        author: ChangeAuthor::Owner,
        command: "create_contact".into(),
        area: "Contacts".into(),
        at: "2026-12-25T10:00:00Z".into(),
        result: ChangeResult::Applied,
        counts: ChangeCounts::default(),
        records: vec![
            RecordChange {
                collection: "contacts".into(),
                id: "c1".into(),
                before: None,
                after: Some(format!(
                    r#"{{"id":"c1","name":"Anna","access_token":"{SENTINEL}"}}"#
                )),
            },
            RecordChange {
                collection: "workflow_vars".into(),
                id: "rate".into(),
                before: Some(format!(r#"{{"name":"rate","value":"{SENTINEL}"}}"#)),
                after: None,
            },
        ],
        undoes: None,
        undone_by: None,
    });
    (dir, vault)
}

#[test]
fn the_sentinel_is_in_the_document_and_in_no_output() {
    let (dir, vault) = seeded();
    std::fs::write(dir.path().join("test.wallet.secrets"), SENTINEL).unwrap();
    let whole = serde_json::to_string(&vault.doc).unwrap();
    assert!(
        whole.matches(SENTINEL).count() >= 10,
        "the seed reached the document"
    );
    assert!(
        !vault.doc.data_sources.is_empty(),
        "the data source was seeded"
    );

    let overview = overview(&vault.doc, &vault.path).unwrap();
    let mut output = serde_json::to_string(&overview).unwrap();
    for collection in &overview.collections {
        let page = records(&vault.doc, &input(&collection.name)).unwrap();
        output.push_str(&serde_json::to_string(&page).unwrap());
        for row in &page.items {
            let value = record(&vault.doc, &collection.name, row.index).unwrap();
            output.push_str(&value.to_string());
        }
        let found = records(
            &vault.doc,
            &DevRecordsInput {
                query: Some(SENTINEL.to_lowercase()),
                ..input(&collection.name)
            },
        )
        .unwrap();
        assert_eq!(
            found.total, 0,
            "a masked value matched in {}",
            collection.name
        );
        output.push_str(&serde_json::to_string(&found).unwrap());
    }
    assert!(!output.contains(SENTINEL));
    assert!(output.contains(mask::MASK));
    assert!(
        overview
            .file
            .side_files
            .iter()
            .any(|file| file.kind == "secrets"),
        "the secrets file is listed by name"
    );
}

#[test]
fn every_document_field_is_one_collection_with_its_registry_scope() {
    let (_dir, vault) = setup();
    let overview = overview(&vault.doc, &vault.path).unwrap();
    let whole = serde_json::to_value(&vault.doc).unwrap();
    let names: Vec<&str> = overview
        .collections
        .iter()
        .map(|row| row.name.as_str())
        .collect();
    let mut expected: Vec<&str> = whole
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    let mut sorted = names.clone();
    sorted.sort_unstable();
    expected.sort_unstable();
    assert_eq!(sorted, expected);

    let row = |name: &str| {
        overview
            .collections
            .iter()
            .find(|row| row.name == name)
            .unwrap()
    };
    for name in [
        "holdings",
        "exchanges",
        "crypto_cursors",
        "agents",
        "agent_access",
        "agent_changes",
        "agent_calls",
        "sync",
        "version",
        "id",
        "created_at",
    ] {
        assert_eq!(row(name).scope, "device", "{name}");
        assert_eq!(row(name).rule, None, "{name}");
    }
    for name in ["price_cache", "fx_cache", "crypto_prices"] {
        assert_eq!(row(name).scope, "derived", "{name}");
    }
    for name in ["transactions", "stores", "settings", "attachment_keys"] {
        assert_eq!(row(name).scope, "synced", "{name}");
    }
    assert_eq!(
        (row("stores").kind.as_str(), row("stores").count),
        ("list", vault.doc.stores.len() as u32)
    );
    assert_eq!(
        (row("settings").kind.as_str(), row("settings").count),
        ("single", 1)
    );
    assert_eq!(row("stores").rule.as_deref(), Some("records"));
    assert_eq!(row("settings").rule.as_deref(), Some("single"));
    assert!(row("stores").approx_bytes > 2);
    let masked: Vec<&str> = overview
        .collections
        .iter()
        .filter(|row| row.masked)
        .map(|row| row.name.as_str())
        .collect();
    assert_eq!(
        masked,
        [
            "exchanges",
            "attachment_keys",
            "crypto_exchange_keys",
            "crypto_networks"
        ]
    );
    assert_eq!(overview.payload_version, vault.doc.version);
    assert_eq!(overview.doc_id, vault.doc.id);
}

#[test]
fn rows_carry_the_id_and_a_readable_label() {
    let (_dir, mut vault) = setup();
    let store = vault.doc.stores[0].id.clone();
    vault
        .doc
        .transactions
        .push(income(&store, "100", "Salary for May"));
    let stores = records(&vault.doc, &input("stores")).unwrap();
    assert_eq!(stores.total as usize, vault.doc.stores.len());
    assert_eq!(stores.items[0].key, vault.doc.stores[0].id);
    assert_eq!(stores.items[0].label, vault.doc.stores[0].name);
    assert!(!stores.items[0].masked);

    let transactions = records(&vault.doc, &input("transactions")).unwrap();
    assert_eq!(transactions.items[0].label, "topup · Salary for May");
    assert!(!transactions.items[0].key.is_empty() && transactions.items[0].key != "0");

    let single = records(&vault.doc, &input("settings")).unwrap();
    assert_eq!(
        (single.total, single.items.len(), single.items[0].index),
        (1, 1, 0)
    );
    let version = record(&vault.doc, "version", 0).unwrap();
    assert_eq!(version, json!(vault.doc.version));
}

#[test]
fn a_masked_collection_shows_only_positions() {
    let (_dir, vault) = seeded();
    let keys = records(&vault.doc, &input("attachment_keys")).unwrap();
    let row = &keys.items[0];
    assert_eq!(
        (row.key.as_str(), row.label.as_str(), row.masked),
        ("0", "#0", true)
    );
    let value = record(&vault.doc, "attachment_keys", 0).unwrap();
    assert_eq!(value, json!({"id": mask::MASK, "key": mask::MASK}));
}

#[test]
fn a_query_matches_keys_and_values_whatever_the_case() {
    let (_dir, mut vault) = setup();
    let store = vault.doc.stores[0].id.clone();
    for comment in ["Coffee beans", "Rent", "coffee to go"] {
        vault.doc.transactions.push(income(&store, "5", comment));
    }
    let query = |text: &str| {
        records(
            &vault.doc,
            &DevRecordsInput {
                query: Some(text.into()),
                ..input("transactions")
            },
        )
        .unwrap()
    };
    let found = query("COFFEE");
    assert_eq!(found.total, 2);
    assert_eq!(
        found.items.iter().map(|row| row.index).collect::<Vec<_>>(),
        [0, 2]
    );
    assert_eq!(query("store_id").total, 3, "key names match too");
    assert_eq!(query("no such text").total, 0);
    assert_eq!(query("  ").total, 3, "a blank query is no query");
}

#[test]
fn a_page_is_bounded_by_its_limit_on_a_large_vault() {
    let (_dir, mut vault) = setup();
    let store = vault.doc.stores[0].id.clone();
    let sample = income(&store, "5", "Bulk");
    vault.doc.transactions = vec![sample; 20_000];
    let started = std::time::Instant::now();
    let overview = overview(&vault.doc, &vault.path).unwrap();
    let page = records(&vault.doc, &input("transactions")).unwrap();
    assert_eq!(
        (page.total, page.items.len()),
        (20_000, DEFAULT_LIMIT as usize)
    );
    let last = records(
        &vault.doc,
        &DevRecordsInput {
            offset: 19_990,
            limit: 5_000,
            ..input("transactions")
        },
    )
    .unwrap();
    assert_eq!((last.items.len(), last.items[0].index), (10, 19_990));
    let capped = records(
        &vault.doc,
        &DevRecordsInput {
            limit: 5_000,
            ..input("transactions")
        },
    )
    .unwrap();
    assert_eq!(capped.items.len(), MAX_LIMIT as usize);
    let row = overview
        .collections
        .iter()
        .find(|row| row.name == "transactions")
        .unwrap();
    assert_eq!(row.count, 20_000);
    // Loose: an unoptimized build under a loaded machine still finishes well inside this.
    assert!(started.elapsed() < std::time::Duration::from_secs(30));
    assert!(serde_json::to_vec(&page).unwrap().len() < 200 * 400);
}

#[test]
fn an_unknown_collection_or_position_is_not_found() {
    let (_dir, vault) = empty_vault();
    for result in [
        records(&vault.doc, &input("no_such")).map(|_| ()),
        record(&vault.doc, "no_such", 0).map(|_| ()),
        record(&vault.doc, "stores", 99).map(|_| ()),
        record(&vault.doc, "settings", 1).map(|_| ()),
    ] {
        assert!(matches!(result, Err(Error::NotFound(_))));
    }
}

/// What the browser mock and the page's group table mirror from Rust: the document's fields and
/// every list the mask reads. `UPDATE_DEV_VAULT_FIXTURE=1` rewrites the file.
#[test]
fn the_frontend_fixture_mirrors_the_document_and_the_mask() {
    let mut fields = Vec::new();
    pick::each_field(&VaultDoc::default(), &mut |name, _| fields.push(name)).unwrap();
    let secret_fields: serde_json::Map<String, Value> = fields
        .iter()
        .filter_map(|name| {
            let mut listed: Vec<&str> = registry::find(name)
                .map_or(&[][..], |rule| rule.secret_fields)
                .to_vec();
            listed.extend(
                mask::DEV_MASKED_FIELDS
                    .iter()
                    .filter(|(collection, _)| collection == name)
                    .map(|(_, field)| *field),
            );
            (!listed.is_empty()).then(|| ((*name).to_string(), json!(listed)))
        })
        .collect();
    let named = |keep: &dyn Fn(&str) -> bool| -> Vec<&str> {
        fields.iter().copied().filter(|name| keep(name)).collect()
    };
    let expected = json!({
        "fields": fields,
        "device": named(&|name| scope_of(name) == "device"),
        "derived": named(&|name| scope_of(name) == "derived"),
        "secret_collections": named(&mask::masked_collection),
        "secret_fields": secret_fields,
        "embedding": mask::DEV_EMBEDDING,
        "plain_keys": mask::DEV_PLAIN_KEYS,
        "credential_words": mask::CREDENTIAL_WORDS,
        "mask": mask::MASK,
    });
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../src/shared/api/mock/dev-vault-registry.json");
    if std::env::var_os("UPDATE_DEV_VAULT_FIXTURE").is_some() {
        let text = serde_json::to_string_pretty(&expected).unwrap() + "\n";
        std::fs::write(&path, text).unwrap();
    }
    let stored: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap_or_default())
        .unwrap_or_default();
    assert_eq!(
        stored, expected,
        "src/shared/api/mock/dev-vault-registry.json is stale: rerun this test with \
         UPDATE_DEV_VAULT_FIXTURE=1, then put a new field into a group of \
         src/pages/vault-browser/model/groups.ts"
    );
}
