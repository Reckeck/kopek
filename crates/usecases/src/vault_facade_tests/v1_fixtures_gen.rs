//! The v1 vault fixtures: a vault of the last build before payload version 2
//! (keys-in-vault), committed as bytes.
//!
//! `fixtures/v1.json.wallet` and `fixtures/v1.pack.wallet` are the same document
//! sealed in the two payload formats (container 2, payload 1),
//! `fixtures/v1.expected.json` is that document as JSON. Their password is
//! [`V1_PASSWORD`] (`v1-fixture-password`); it and the exchange keys inside are
//! throwaway values, never real secrets.
//!
//! They were made by the unchanged code at the base commit of keys-in-vault with
//!
//! ```text
//! cargo test -p kopek-usecases --lib vault_facade_tests::v1_fixtures_gen::generate -- --ignored
//! ```
//!
//! Regenerating after the bump would write payload 2: the generator is a record
//! of how the bytes came to be.

use std::path::Path;

use crate::model::fixtures::full_doc;
use crate::storage::{SnapshotFormat, VaultFile};
use kopek_model::{ExchangeKeys, Exchanges, VaultDoc};

/// The password of both fixtures (the one `kopek-vault` opens them with).
const V1_PASSWORD: &str = "v1-fixture-password";

/// The document of both fixtures: `full_doc` plus the keys a document below
/// level 3 still holds in `exchanges`.
fn v1_doc() -> VaultDoc {
    let mut doc = full_doc();
    doc.exchanges = Exchanges {
        bybit: vec![ExchangeKeys {
            store_id: "bybit".into(),
            api_key: "TESTKEY0123456789".into(),
            api_secret: "test-secret-not-real".into(),
            spot_store_id: Some("bybit-spot".into()),
            futures_store_id: None,
        }],
    };
    doc
}

/// The files the generator writes.
const FIXTURE_FILES: [&str; 3] = ["v1.json.wallet", "v1.pack.wallet", "v1.expected.json"];

/// Refuses to run over fixtures that already exist: they are committed bytes.
fn ensure_nothing_to_overwrite(dir: &Path) -> Result<(), String> {
    match FIXTURE_FILES.iter().find(|name| dir.join(name).exists()) {
        Some(name) => Err(format!(
            "{name} already exists in {}; the committed fixtures are never overwritten",
            dir.display()
        )),
        None => Ok(()),
    }
}

/// Writes the three fixture files into `kopek-vault`. Run by hand, see the module docs.
#[test]
#[ignore = "writes the committed fixtures; run by hand once, before the format changes"]
fn generate_v1_fixtures() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../vault/src/storage/fixtures");
    ensure_nothing_to_overwrite(&dir).unwrap_or_else(|reason| panic!("{reason}"));
    let doc = v1_doc();
    assert_eq!(doc.version, 1, "the generator needs the payload 1 build");
    for (name, fmt) in [
        ("v1.json.wallet", SnapshotFormat::Json),
        ("v1.pack.wallet", SnapshotFormat::Pack),
    ] {
        VaultFile::save(&dir.join(name), V1_PASSWORD, &doc, fmt).expect("write the fixture");
    }
    let expected = serde_json::to_string_pretty(&doc).expect("doc as JSON");
    std::fs::write(dir.join("v1.expected.json"), expected + "\n").expect("write expected");
}
