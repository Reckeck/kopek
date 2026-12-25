//! Exchange keys and network endpoints as synced records (keys-in-vault, D5/D6):
//! the level gate, the whole-record conflict, deletions, the wipe mark, and a
//! sentinel secret that must show up nowhere but in the encrypted vault and in
//! the one read that hands a key to a request.

use std::collections::BTreeMap;

use super::tests::{exchange, settle, two_devices};
use super::*;
use crate::crypto::level::{ExchangeKeyState, SecurityLevel};
use crate::ipc_contract::cryptotrack::network::SetNetworkSettingsInput;
use crate::model::chain::Chain;
use crate::model::store::StoreKind;
use crate::service::StoreExtras;
use crate::sync::{RecordStamps, RecordState, Stamp};

const SENTINEL: &str = "SENTINEL-7f3a-do-not-leak";

fn exchange_store(vault: &mut Session, name: &str) -> String {
    crate::usecases::money::stores::create_store_with(
        vault,
        name,
        StoreKind::Exchange,
        "#f0b90b",
        "",
        None,
        StoreExtras {
            provider: Some(crate::model::store::ExchangeProvider::Bybit),
            ..Default::default()
        },
    )
    .unwrap()
    .id
}

fn set_key(vault: &mut Session, store: &str, tag: &str) {
    crate::usecases::cryptotrack::exchange_import::set_exchange_key(
        vault,
        store,
        &format!("{SENTINEL}-key-{tag}"),
        &format!("{SENTINEL}-secret-{tag}"),
    )
    .unwrap();
}

fn set_network(vault: &mut Session) {
    crate::usecases::cryptotrack::network::crypto_set_network_settings(
        vault,
        &SetNetworkSettingsInput {
            chain: Chain::Base,
            rpc: format!("https://node.invalid/{SENTINEL}-rpc"),
            blockscout: String::new(),
            explorer: String::new(),
            blockscout_key: Some(format!("{SENTINEL}-scout")),
        },
    )
    .unwrap();
}

/// Two level-3 devices that both know one exchange store.
fn level3_pair() -> (tempfile::TempDir, Session, Session, String) {
    let (dir, mut left, mut right) = two_devices();
    left.raise_to_level3_for_tests();
    right.raise_to_level3_for_tests();
    let store = exchange_store(&mut left, "Bybit");
    settle(&mut left, &mut right);
    (dir, left, right, store)
}

fn key_pair(vault: &Session, store: &str) -> Option<(String, String)> {
    vault
        .doc
        .crypto_exchange_keys
        .iter()
        .find(|record| record.store_id == store)
        .map(|record| (record.api_key.clone(), record.api_secret.clone()))
}

fn is_key_record(key: &str) -> bool {
    key.starts_with("crypto_exchange_keys:") || key.starts_with("crypto_networks:")
}

#[test]
fn a_lower_peer_is_never_offered_a_key_or_an_endpoint() {
    let (_dir, mut left, _right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    set_network(&mut left);

    let (full, withheld_none) =
        crate::usecases::sync::read::sync_manifest_for(&mut left, None, SecurityLevel::Crypto)
            .unwrap();
    assert_eq!(withheld_none, 0);
    let full_keys: Vec<&String> = full.keys().filter(|key| is_key_record(key)).collect();
    assert_eq!(full_keys.len(), 2, "{full_keys:?}");

    for level in [SecurityLevel::Ledger, SecurityLevel::Pin] {
        let (manifest, withheld) =
            crate::usecases::sync::read::sync_manifest_for(&mut left, None, level).unwrap();
        assert!(manifest.keys().all(|key| !is_key_record(key)), "{level:?}");
        assert!(withheld >= 2, "{level:?}: {withheld}");
        // A hostile peer asking for the key by name gets nothing.
        let asked: Vec<String> = full_keys.iter().map(|key| (*key).clone()).collect();
        let answer =
            crate::usecases::sync::read::sync_records_for(&mut left, &asked, level).unwrap();
        assert!(answer.is_empty(), "{level:?}: {answer:?}");
    }
}

#[test]
fn a_vault_below_level_3_drops_a_key_record_it_is_sent() {
    let (_dir, mut left, _right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    let keys: Vec<String> = crate::usecases::sync::read::sync_manifest(&mut left, None)
        .unwrap()
        .into_keys()
        .filter(|key| is_key_record(key))
        .collect();
    let batch = crate::usecases::sync::read::sync_records(&mut left, &keys).unwrap();
    assert_eq!(batch.len(), 1);

    let (_plain_dir, plain) = crate::service::test_support::empty_vault();
    assert_ne!(plain.security_level(), SecurityLevel::Crypto);
    assert!(matches!(
        plain.sync_check_level(&batch),
        Err(crate::error::Error::SecurityLevelRequired)
    ));
    let (kept, dropped) = plain.sync_admit(batch);
    assert!(kept.is_empty());
    assert_eq!(dropped, 1);
    assert!(plain.doc.crypto_exchange_keys.is_empty());
}

#[test]
fn concurrent_keys_for_one_store_end_as_one_whole_record() {
    let (_dir, mut left, mut right, store) = level3_pair();
    set_key(&mut left, &store, "left");
    std::thread::sleep(std::time::Duration::from_millis(5));
    set_key(&mut right, &store, "right");
    settle(&mut left, &mut right);
    let winner = key_pair(&left, &store).expect("a key");
    assert_eq!(Some(winner.clone()), key_pair(&right, &store));
    // One side's key with the other side's secret would be a broken pair.
    let side = if winner.0.ends_with("-left") {
        "left"
    } else {
        "right"
    };
    assert!(winner.1.ends_with(&format!("-{side}")), "{winner:?}");
    assert_eq!(left.doc.crypto_exchange_keys.len(), 1);
}

#[test]
fn a_key_added_and_then_cleared_on_one_device_converges_on_the_other() {
    let (_dir, mut left, mut right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    settle(&mut left, &mut right);
    assert!(key_pair(&right, &store).is_some());
    assert!(right.has_device_keys());

    right.clear_device_key(&store).unwrap();
    let record_key = format!("crypto_exchange_keys:{store}");
    assert!(right.doc.sync.tombstones.contains_key(&record_key));
    settle(&mut left, &mut right);
    assert!(left.doc.crypto_exchange_keys.is_empty());
    assert!(left.doc.sync.tombstones.contains_key(&record_key));
    assert!(left.device_key(&store).unwrap().is_none());
    assert!(
        left.doc
            .exchanges
            .bybit
            .iter()
            .all(|entry| entry.api_key.is_empty())
    );

    // Adding it again after the deletion wins over the tombstone.
    std::thread::sleep(std::time::Duration::from_millis(5));
    set_key(&mut left, &store, "again");
    settle(&mut left, &mut right);
    assert_eq!(key_pair(&right, &store), key_pair(&left, &store));
    assert!(key_pair(&right, &store).is_some());
}

#[test]
fn a_network_setting_travels_and_clears_like_a_key() {
    let (_dir, mut left, mut right, _store) = level3_pair();
    set_network(&mut left);
    settle(&mut left, &mut right);
    assert_eq!(right.doc.crypto_networks.len(), 1);
    crate::usecases::cryptotrack::network::crypto_set_network_settings(
        &mut right,
        &SetNetworkSettingsInput {
            chain: Chain::Base,
            rpc: String::new(),
            blockscout: String::new(),
            explorer: String::new(),
            blockscout_key: Some(String::new()),
        },
    )
    .unwrap();
    settle(&mut left, &mut right);
    assert_eq!(left.doc.crypto_networks, right.doc.crypto_networks);
}

#[test]
fn a_wipe_mark_keeps_an_offline_devices_old_key_from_coming_back() {
    let (_dir, mut left, mut right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    settle(&mut left, &mut right);
    assert!(key_pair(&right, &store).is_some());

    crate::usecases::cryptotrack::wipe::crypto_wipe_module(
        &mut left,
        crate::cryptotrack::service::wipe::WIPE_CONFIRM,
    )
    .unwrap();
    assert!(left.doc.crypto_exchange_keys.is_empty());

    // `right` was offline: it still offers the key. It does not come back.
    exchange(&mut right, &mut left);
    assert!(left.doc.crypto_exchange_keys.is_empty());
    assert!(!left.has_device_keys());
    // The mark and the deletion reach `right`, which drops its copy.
    settle(&mut left, &mut right);
    assert!(right.doc.crypto_exchange_keys.is_empty());

    // A key set after the wipe travels as usual.
    std::thread::sleep(std::time::Duration::from_millis(5));
    set_key(&mut right, &store, "after");
    settle(&mut left, &mut right);
    assert_eq!(key_pair(&left, &store), key_pair(&right, &store));
    assert!(key_pair(&left, &store).is_some());
}

/// Records of a collection this build does not know (a newer build's) are
/// neither applied nor turned into tombstones: nothing here deletes them.
#[test]
fn a_collection_this_build_does_not_know_is_ignored_not_tombstoned() {
    let (_dir, mut left, _right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    set_network(&mut left);
    let keys_before = left.doc.crypto_exchange_keys.clone();
    let networks_before = left.doc.crypto_networks.clone();
    assert_eq!((keys_before.len(), networks_before.len()), (1, 1));
    let before = left.doc.sync.tombstones.clone();
    let record = RecordState {
        value: Some(serde_json::json!({"id": "x"})),
        stamps: Some(RecordStamps::created(Stamp::new(1, 0, "zzzz"))),
        tombstone: None,
    };
    let gone = RecordState {
        value: None,
        stamps: None,
        tombstone: Some(Stamp::new(2, 0, "zzzz")),
    };
    let incoming = BTreeMap::from([
        ("crypto_future_things:x".to_string(), record),
        ("crypto_future_things:y".to_string(), gone),
    ]);
    // The batch is refused whole (an older build cannot place the record):
    // nothing is applied, and no deletion is invented for what it lacks.
    assert!(peer_sync::sync_apply(&mut left, &incoming, &peer("newer")).is_err());
    assert_eq!(left.doc.sync.tombstones, before);
    assert!(
        left.doc
            .sync
            .tombstones
            .keys()
            .all(|key| !key.starts_with("crypto_future_things"))
    );
    assert_eq!(left.doc.crypto_exchange_keys, keys_before);
    assert_eq!(left.doc.crypto_networks, networks_before);
}

fn peer(name: &str) -> PeerRef {
    PeerRef {
        device_id: format!("{name}-id"),
        name: name.into(),
    }
}

/// The sentinel key and endpoint, everywhere something is written down or
/// shown: the vault's debug text, the readable export, the change journal and
/// batches, the agent's diff, the wipe preview and the settings reads.
#[test]
fn a_sentinel_secret_shows_up_in_no_dump_journal_preview_or_read() {
    let (_dir, mut left, mut right, store) = level3_pair();
    let snapshot =
        crate::usecases::agent::begin(&left.doc, crate::usecases::agent::Collection::ALL);
    set_key(&mut left, &store, "s");
    set_network(&mut left);

    // The settings screen shows the address the owner typed (an editable
    // field, closed to agents), never the Blockscout key.
    let view = crate::usecases::cryptotrack::network::crypto_network_settings(&left.books());
    assert!(view.networks.iter().any(|net| net.blockscout_key_set));
    assert!(!format!("{view:?}").contains("-scout"));

    // The one place the key may be read: the request that uses it.
    assert!(left.device_key(&store).unwrap().is_some());

    let mut seen: Vec<(&str, String)> = vec![
        ("doc debug", format!("{:?}", left.doc)),
        (
            "export_json",
            crate::VaultFile::export_json(&left.doc).unwrap(),
        ),
        ("sync state", serde_json::to_string(&left.doc.sync).unwrap()),
        (
            "agent changes",
            serde_json::to_string(&left.doc.agent_changes).unwrap(),
        ),
        (
            "key status",
            format!(
                "{:?}",
                crate::usecases::cryptotrack::exchange_import::exchange_key_status(&left, &store)
            ),
        ),
        (
            "key state",
            format!("{:?}", left.exchange_key_state(&store)),
        ),
        (
            "wipe preview",
            format!(
                "{:?}",
                crate::usecases::cryptotrack::wipe::crypto_wipe_preview(&left)
            ),
        ),
    ];
    // The agent's diff of a batch that ran while a key was set.
    match crate::usecases::agent::compare(&left.doc, &snapshot) {
        Ok(change) => seen.push((
            "agent diff",
            serde_json::to_string(&change.records).unwrap(),
        )),
        Err(outside) => seen.push(("agent diff", format!("{outside:?}"))),
    }

    // The other device takes the records in: preview, batch, journal.
    let keys: Vec<String> = crate::usecases::sync::read::sync_manifest(&mut left, None)
        .unwrap()
        .into_keys()
        .filter(|key| is_key_record(key))
        .collect();
    let batch = crate::usecases::sync::read::sync_records(&mut left, &keys).unwrap();
    assert_eq!(batch.len(), 2);
    let preview = crate::usecases::sync::read::sync_preview(&mut right, &batch).unwrap();
    seen.push(("sync preview", serde_json::to_string(&preview).unwrap()));
    seen.push(("sync preview debug", format!("{preview:?}")));
    let applied = peer_sync::sync_apply(&mut right, &batch, &peer("left"))
        .unwrap()
        .expect("the records were applied");
    seen.push(("applied batch", serde_json::to_string(&applied).unwrap()));
    seen.push((
        "right sync state",
        serde_json::to_string(&right.doc.sync).unwrap(),
    ));
    seen.push(("right doc debug", format!("{:?}", right.doc)));
    seen.push((
        "right journal",
        serde_json::to_string(&right.doc.sync.journal).unwrap(),
    ));

    for (what, text) in &seen {
        assert!(!text.contains(SENTINEL), "{what} leaks the sentinel");
    }
    // The key did arrive: the check above is not vacuous.
    assert!(key_pair(&right, &store).is_some_and(|pair| pair.0.contains(SENTINEL)));
}

fn indexed_key(vault: &Session, store: &str) -> bool {
    vault.exchange_key_state(store) != ExchangeKeyState::Missing
}

#[test]
fn undoing_a_batch_that_cleared_a_key_brings_it_back_into_the_index() {
    let (_dir, mut left, mut right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    settle(&mut left, &mut right);
    assert!(indexed_key(&right, &store));

    left.clear_device_key(&store).unwrap();
    let (_, applied) = exchange(&mut left, &mut right);
    let batch = applied.expect("the right device lost the key");
    assert!(right.device_key(&store).unwrap().is_none());
    assert!(!indexed_key(&right, &store));

    let report = peer_sync::sync_undo(&mut right, &batch.id).unwrap();
    assert!(report.restored > 0, "{report:?}");
    assert!(right.device_key(&store).unwrap().is_some());
    assert!(indexed_key(&right, &store));
}

#[test]
fn the_backup_from_before_a_sync_brings_a_cleared_key_back_into_the_index() {
    let (_dir, mut left, mut right, store) = level3_pair();
    set_key(&mut left, &store, "a");
    settle(&mut left, &mut right);
    peer_sync::sync_backup(&mut right).unwrap();

    left.clear_device_key(&store).unwrap();
    exchange(&mut left, &mut right);
    assert!(!indexed_key(&right, &store));

    peer_sync::sync_restore_backup(&mut right).unwrap();
    assert!(right.device_key(&store).unwrap().is_some());
    assert!(indexed_key(&right, &store));
}
