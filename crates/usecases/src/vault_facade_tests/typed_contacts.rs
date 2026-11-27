//! Typed contacts are additive (spec «Typed contacts», «Compatibility»): a
//! contact written before them reads with no profile and no dismissed
//! duplicates, in JSON and in MessagePack, without a format bump.

use serde_json::Value as Json;

use crate::model::fixtures::full_doc;
use crate::storage::{SnapshotFormat, decode};

#[test]
fn a_contact_without_the_typed_fields_reads_in_both_formats() {
    let doc = full_doc();
    assert!(doc.contacts.iter().all(|contact| contact.company.is_some()
        && contact.person.is_some()
        && contact.exchanger.is_some()));
    let mut json: Json = serde_json::to_value(&doc).unwrap();
    for contact in json["contacts"].as_array_mut().unwrap() {
        let fields = contact.as_object_mut().unwrap();
        fields.remove("company");
        fields.remove("not_duplicates");
        fields.remove("person");
        fields.remove("exchanger");
    }
    let payloads = [
        (SnapshotFormat::Json, serde_json::to_vec(&json).unwrap()),
        (
            SnapshotFormat::Pack,
            rmp_serde::to_vec_named(&json).unwrap(),
        ),
    ];
    for (fmt, bytes) in payloads {
        let out = decode(&bytes, fmt).unwrap();
        assert_eq!(out.contacts.len(), doc.contacts.len(), "{fmt:?}");
        for (read, written) in out.contacts.iter().zip(&doc.contacts) {
            assert_eq!(read.company, None, "{fmt:?}");
            assert!(read.not_duplicates.is_empty(), "{fmt:?}");
            assert_eq!(read.person, None, "{fmt:?}");
            assert_eq!(read.exchanger, None, "{fmt:?}");
            assert_eq!(read.name, written.name, "{fmt:?}");
            assert_eq!(read.accounts, written.accounts, "{fmt:?}");
        }
    }
}

#[test]
fn a_profile_missing_inner_fields_reads_them_as_empty() {
    let doc = full_doc();
    let mut json: Json = serde_json::to_value(&doc).unwrap();
    let company = json["contacts"][0]["company"].as_object_mut().unwrap();
    company.remove("history");
    company.remove("defaults");
    company["requisites"]
        .as_object_mut()
        .unwrap()
        .remove("bank");
    let out = decode(
        &rmp_serde::to_vec_named(&json).unwrap(),
        SnapshotFormat::Pack,
    )
    .unwrap();
    let profile = out.contacts[0].company.clone().unwrap();
    assert!(profile.history.is_empty());
    assert_eq!(profile.requisites.bank, Default::default());
    assert_eq!(profile.requisites.tax_id, "7707083893");
}

#[test]
fn the_kind_sections_round_trip_and_read_missing_inner_fields_as_empty() {
    let doc = full_doc();
    let mut json: Json = serde_json::to_value(&doc).unwrap();
    json["contacts"][0]["exchanger"]
        .as_object_mut()
        .unwrap()
        .remove("p2p");
    let out = decode(
        &rmp_serde::to_vec_named(&json).unwrap(),
        SnapshotFormat::Pack,
    )
    .unwrap();
    let read = &out.contacts[0];
    assert_eq!(read.person, doc.contacts[0].person);
    let exchanger = read.exchanger.clone().unwrap();
    assert_eq!(exchanger.platform, "Bybit P2P");
    assert!(!exchanger.p2p);
}
