//! Exchange API keys of this vault (H2, moved into the document by keys-in-vault).
//!
//! At security level 3 a key is a record of the vault document
//! (`crypto_exchange_keys`, one per key store), encrypted with the vault key
//! like everything else and synced between level-3 devices. The records are
//! the single truth: `doc.exchanges` is an in-memory index of them (store,
//! sub-account targets, no key, no secret), rebuilt from the records one way
//! and never written. A key is copied out of the record for one request and
//! zeroized when that request drops it.
//!
//! Below level 3 a key is never stored nor used: what an old vault still
//! holds in its document stays there untouched (so raising the level later
//! moves it) and only says that a key existed.

use super::Session;
use crate::crypto::SealKey;
use crate::crypto::header::VaultHeader;
use crate::error::{Error, Result};
use crate::ipc_contract::security::{ExchangeKeyState, SecurityLevel};
use crate::model::store::StoreKind;
use crate::model::vault::{ExchangeKeys, StoredExchangeKey};
use crate::vault_io::device_secrets::{self, DeviceKey, DeviceSecrets};

/// What the session knows about the legacy device file (migration only).
#[derive(Default)]
pub(crate) struct DeviceKeys {
    /// The legacy file exists but does not open (damaged or foreign key):
    /// it is left as it is and nothing of it is used. Informational only:
    /// the records are the keys and are read whatever the file is.
    unreadable: bool,
}

fn has_secret(keys: &ExchangeKeys) -> bool {
    !keys.api_key.is_empty() && !keys.api_secret.is_empty()
}

impl Session {
    /// The security level of this session, from the key it was opened with.
    pub fn security_level(&self) -> SecurityLevel {
        match &self.key {
            Some(key) if key.is_plain() => SecurityLevel::Ledger,
            Some(key) if key.kdf().id == VaultHeader::KDF_ARGON2ID_HARDENED => {
                SecurityLevel::Crypto
            }
            _ => SecurityLevel::Pin,
        }
    }

    /// Keys live in the document records (level 3, a real vault).
    pub(crate) fn keys_on_device(&self) -> bool {
        !self.sandbox && self.security_level() == SecurityLevel::Crypto
    }

    /// Level 3: the index follows the key records after the document changed
    /// under it (a restore, a merge, an undo). Below it the index is the
    /// document's own.
    pub(crate) fn refresh_exchange_index(&mut self) {
        if self.keys_on_device() {
            self.doc.rebuild_exchange_index();
        }
    }

    pub(crate) fn device_seal_key(&self) -> Result<std::sync::Arc<SealKey>> {
        self.key
            .clone()
            .ok_or_else(|| Error::Crypto("the vault has no key".into()))
    }

    /// The keys and endpoints of the records, for one request (the caller
    /// drops them soon).
    pub(crate) fn device_secrets_for_request(&self) -> Result<DeviceSecrets> {
        Ok(DeviceSecrets {
            bybit: self
                .doc
                .crypto_exchange_keys
                .iter()
                .map(|record| DeviceKey {
                    keys: record.keys(),
                    verified: record.verified,
                })
                .collect(),
            crypto_networks: self.doc.crypto_networks.clone(),
        })
    }

    fn key_record(&self, store_id: &str) -> Option<&StoredExchangeKey> {
        self.doc
            .crypto_exchange_keys
            .iter()
            .find(|record| record.store_id == store_id)
    }

    /// The mask of the key stored for exactly this store.
    pub(crate) fn exchange_key_hint(&self, keys: &ExchangeKeys) -> String {
        if self.keys_on_device() {
            self.key_record(&keys.store_id)
                .map(|record| record.keys().hint())
                .unwrap_or_default()
        } else {
            keys.hint()
        }
    }

    /// The key that serves a store (its own, else its wallet's), copied out
    /// of its record for this one request. Below level 3:
    /// `SECURITY_LEVEL_REQUIRED`.
    pub fn device_key(&self, store_id: &str) -> Result<Option<DeviceKey>> {
        if !self.keys_on_device() {
            return Err(Error::SecurityLevelRequired);
        }
        let Some(owner) =
            kopek_model::bybit_key_for(&self.doc, store_id).map(|keys| keys.store_id.clone())
        else {
            return Ok(None);
        };
        Ok(self.key_record(&owner).map(|record| DeviceKey {
            keys: record.keys(),
            verified: record.verified,
        }))
    }

    /// The first key of the vault (a call that names no store).
    pub fn first_device_key(&self) -> Result<Option<DeviceKey>> {
        match self
            .doc
            .exchanges
            .bybit
            .first()
            .map(|keys| keys.store_id.clone())
        {
            Some(store_id) => self.device_key(&store_id),
            None if self.keys_on_device() => Ok(None),
            None => Err(Error::SecurityLevelRequired),
        }
    }

    /// The key a network request for `store_id` (`None` = any wallet, as the
    /// global trade form asks) uses, copied out for this request only.
    /// `Ok(None)` = no key. Below level 3 a key still in the vault is not
    /// used: `SecurityLevelRequired`, so the caller offers the upgrade; with
    /// no such key it is simply `Ok(None)`.
    pub fn request_key(&self, store_id: Option<&str>) -> Result<Option<DeviceKey>> {
        if self.keys_on_device() {
            return match store_id {
                Some(id) => self.device_key(id),
                None => self.first_device_key(),
            };
        }
        let legacy = match store_id {
            Some(id) => kopek_model::bybit_key_for(&self.doc, id).is_some_and(has_secret),
            None => self.doc.exchanges.bybit.iter().any(has_secret),
        };
        if legacy {
            Err(Error::SecurityLevelRequired)
        } else {
            Ok(None)
        }
    }

    /// Where the key of a store stands on this device.
    pub fn exchange_key_state(&self, store_id: &str) -> ExchangeKeyState {
        if self.security_level() != SecurityLevel::Crypto {
            return ExchangeKeyState::LevelRequired;
        }
        let Some(keys) = kopek_model::bybit_key_for(&self.doc, store_id) else {
            return ExchangeKeyState::Missing;
        };
        match self.key_record(&keys.store_id) {
            Some(record) if record.verified => ExchangeKeyState::ReadOnly,
            Some(_) => ExchangeKeyState::NotVerified,
            None => ExchangeKeyState::Missing,
        }
    }

    /// Whether the legacy device secrets file did not open at the last
    /// migration (damaged, or sealed under another key). It is left as it
    /// is; nothing depends on it. For the open report.
    pub fn legacy_secrets_unreadable(&self) -> bool {
        self.device_keys.unreadable
    }

    /// Whether this vault holds a key: an exchange key record or a network
    /// setting that carries a key (a Blockscout key).
    pub fn has_device_keys(&self) -> bool {
        self.keys_on_device() && crate::kernel::crypto_data::doc_holds_keys(&self.doc)
    }

    /// The checks a key passes before anything is asked of the exchange:
    /// level 3, both parts given, an exchange store with a supported provider.
    pub fn check_exchange_key_input(
        &self,
        store_id: &str,
        api_key: &str,
        api_secret: &str,
    ) -> Result<()> {
        if self.security_level() != SecurityLevel::Crypto {
            return Err(Error::SecurityLevelRequired);
        }
        if api_key.trim().is_empty() || api_secret.trim().is_empty() {
            return Err(Error::InvalidInput(
                "api key and secret are required".into(),
            ));
        }
        let store = self
            .doc
            .store(store_id)
            .ok_or_else(|| Error::Missing(format!("store {store_id}")))?;
        if store.kind != StoreKind::Exchange {
            return Err(Error::InvalidInput("store is not an exchange".into()));
        }
        // Keys only make sense once the user said which exchange this is.
        if !store
            .exchange
            .as_ref()
            .is_some_and(|profile| profile.provider.supported())
        {
            return Err(Error::WalletRule(
                crate::error::WalletRule::ProviderRequired,
            ));
        }
        Ok(())
    }

    /// Store (or replace) the key record of an exchange store.
    /// `verified` = the read-only check passed (`false`: it could not run).
    /// Sub-account targets of a replaced key are kept.
    pub fn store_device_key(
        &mut self,
        store_id: &str,
        api_key: &str,
        api_secret: &str,
        verified: bool,
    ) -> Result<()> {
        self.check_exchange_key_input(store_id, api_key, api_secret)?;
        if self.sandbox {
            return Err(Error::Sandbox(
                "exchange keys are not kept in a sandbox".into(),
            ));
        }
        let (spot_store_id, futures_store_id) = self
            .doc
            .exchanges
            .bybit
            .iter()
            .find(|entry| entry.store_id == store_id)
            .map(|entry| (entry.spot_store_id.clone(), entry.futures_store_id.clone()))
            .unwrap_or_default();
        let record = StoredExchangeKey {
            store_id: store_id.to_string(),
            api_key: api_key.trim().to_string(),
            api_secret: api_secret.trim().to_string(),
            spot_store_id,
            futures_store_id,
            verified,
        };
        self.doc
            .crypto_exchange_keys
            .retain(|existing| existing.store_id != store_id);
        self.doc.crypto_exchange_keys.push(record);
        self.doc.rebuild_exchange_index();
        self.persist()
    }

    /// The read-only check passed for a key stored unverified.
    pub fn mark_device_key_verified(&mut self, store_id: &str) -> Result<()> {
        if !self.keys_on_device() {
            return Err(Error::SecurityLevelRequired);
        }
        let Some(record) = self
            .doc
            .crypto_exchange_keys
            .iter_mut()
            .find(|record| record.store_id == store_id)
        else {
            return Ok(());
        };
        if record.verified {
            return Ok(());
        }
        record.verified = true;
        self.persist()
    }

    /// Forget the key of exactly this store: the record and the index.
    pub fn clear_device_key(&mut self, store_id: &str) -> Result<()> {
        self.doc.forget_exchange_key(store_id);
        self.persist()
    }

    /// At level 3: what the legacy device file and an old document still
    /// hold moves into the key records, and the index is rebuilt from the
    /// records. A record already in the document wins over the file's entry
    /// (the other devices have it). The file goes only after the document
    /// with the records is on disk and reads back. Runs on open and after
    /// the level is raised to 3 (H5). `true` = the document was rewritten.
    pub fn migrate_device_secrets(&mut self) -> Result<bool> {
        if !self.keys_on_device() {
            return Ok(false);
        }
        let key = self.device_seal_key()?;
        self.migrate_device_secrets_with(&key, |_| Ok(()))
    }

    /// [`Self::migrate_device_secrets`] reading the legacy file with
    /// `file_key` (the raise reads it with the key of the old level, the
    /// vault is already under the new one) and calling `fault` after each
    /// step, so a test can stop the run there.
    ///
    /// A legacy file that does not open never blocks the records: it stays
    /// as it is, is reported by [`Self::legacy_secrets_unreadable`], and the
    /// keys of the document itself still move.
    pub(crate) fn migrate_device_secrets_with(
        &mut self,
        file_key: &SealKey,
        mut fault: impl FnMut(MigrateStep) -> Result<()>,
    ) -> Result<bool> {
        if !self.keys_on_device() {
            return Ok(false);
        }
        let key = self.device_seal_key()?;
        let (file, readable) = match device_secrets::load(&self.path, file_key) {
            Ok(secrets) => (secrets, true),
            Err(Error::Secret) => (DeviceSecrets::default(), false),
            Err(err) => return Err(err),
        };
        self.device_keys.unreadable = !readable;
        let mut changed = false;
        // Keys an old document still holds in its own field: unverified, so
        // the next import checks them.
        let legacy: Vec<ExchangeKeys> = self
            .doc
            .exchanges
            .bybit
            .iter()
            .filter(|keys| has_secret(keys))
            .cloned()
            .collect();
        let from_file = file.bybit.iter().map(|entry| (&entry.keys, entry.verified));
        let from_doc = legacy.iter().map(|keys| (keys, false));
        for (keys, verified) in from_file.chain(from_doc) {
            if self.key_record(&keys.store_id).is_none() {
                self.doc
                    .crypto_exchange_keys
                    .push(StoredExchangeKey::new(keys, verified));
                changed = true;
            }
        }
        for entry in &file.crypto_networks {
            let known = self
                .doc
                .crypto_networks
                .iter()
                .any(|existing| existing.chain == entry.chain);
            if !known && !entry.is_blank() {
                self.doc.crypto_networks.push(entry.clone());
                changed = true;
            }
        }
        self.doc.rebuild_exchange_index();
        fault(MigrateStep::Merged)?;
        let had_legacy = !legacy.is_empty();
        if changed || had_legacy {
            self.persist_now()?;
            fault(MigrateStep::Persisted)?;
            self.verify_on_disk(&key)?;
            fault(MigrateStep::Verified)?;
        }
        if readable && let Err(err) = device_secrets::remove(&self.path) {
            eprintln!(
                "vault: the legacy device secrets file stays, retried on the next open: {err}"
            );
        }
        Ok(changed || had_legacy)
    }
}

/// Where a migration of the legacy secrets can be stopped by a test.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum MigrateStep {
    /// Records merged in memory, nothing written.
    Merged,
    /// The document with the records is on disk, the file still there.
    Persisted,
    /// The document read back; the file is next to go.
    Verified,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::store::ExchangeProvider;
    use crate::service::StoreExtras;
    use crate::service::test_support::*;

    fn bybit(vault: &mut Session, name: &str) -> String {
        crate::usecases::money::stores::create_store_with(
            vault,
            name,
            StoreKind::Exchange,
            "#f0b90b",
            "",
            None,
            StoreExtras {
                provider: Some(ExchangeProvider::Bybit),
                ..Default::default()
            },
        )
        .unwrap()
        .id
    }

    fn level3_with_key() -> (tempfile::TempDir, Session, String) {
        let (dir, mut vault) = empty_vault();
        vault.raise_to_level3_for_tests();
        let store = bybit(&mut vault, "Bybit");
        vault
            .store_device_key(&store, "KEYKEYKEY123", "SECRETSECRET456", true)
            .unwrap();
        vault.flush_pending().unwrap();
        (dir, vault, store)
    }

    fn contains(haystack: &[u8], needle: &str) -> bool {
        haystack
            .windows(needle.len())
            .any(|window| window == needle.as_bytes())
    }

    #[test]
    fn below_level_3_a_key_is_refused_and_the_state_says_so() {
        let (_dir, mut vault) = empty_vault();
        let store = bybit(&mut vault, "Bybit");
        assert!(matches!(
            crate::usecases::cryptotrack::exchange_import::set_exchange_key(
                &mut vault, &store, "key", "secret"
            ),
            Err(Error::SecurityLevelRequired)
        ));
        assert_eq!(
            vault.exchange_key_state(&store),
            ExchangeKeyState::LevelRequired
        );
        assert!(matches!(
            vault.device_key(&store),
            Err(Error::SecurityLevelRequired)
        ));
        assert!(!vault.has_device_keys());
        assert_eq!(
            Error::SecurityLevelRequired.code(),
            "SECURITY_LEVEL_REQUIRED"
        );
        assert_eq!(
            Error::ExchangeKeyNotReadOnly.code(),
            "EXCHANGE_KEY_NOT_READ_ONLY"
        );
    }

    #[test]
    fn a_key_is_a_record_of_the_vault_and_no_file_is_written() {
        let (_dir, vault, store) = level3_with_key();
        let file = std::fs::read(&vault.path).unwrap();
        let (doc, _) = crate::storage::VaultFile::open(&vault.path, "pw").unwrap();
        assert!(doc.exchanges.bybit.is_empty(), "the index is never written");
        assert_eq!(doc.crypto_exchange_keys.len(), 1, "the record is");
        assert_eq!(doc.crypto_exchange_keys[0].api_secret, "SECRETSECRET456");
        assert!(!contains(&file, "SECRETSECRET456"), "encrypted on disk");
        assert!(!device_secrets::secrets_path(&vault.path).exists());
        let key = vault.device_key(&store).unwrap().expect("key");
        assert_eq!(key.keys.api_secret, "SECRETSECRET456");
        assert!(key.verified);
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);
        assert_eq!(
            crate::usecases::cryptotrack::exchange_import::exchange_key_status(&vault, &store)
                .hint
                .as_deref(),
            Some("KEYK…Y123")
        );
        assert!(vault.has_device_keys());
    }

    #[test]
    fn the_index_is_rebuilt_from_the_records_on_open() {
        let (_dir, vault, store) = level3_with_key();
        let path = vault.path.clone();
        drop(vault);
        let reopened = Session::open(path, "pw").unwrap();
        assert_eq!(reopened.doc.exchanges.bybit.len(), 1);
        assert_eq!(reopened.doc.exchanges.bybit[0].store_id, store);
        assert!(reopened.doc.exchanges.bybit[0].api_secret.is_empty());
        assert_eq!(
            reopened.exchange_key_state(&store),
            ExchangeKeyState::ReadOnly
        );
        assert_eq!(
            reopened.device_key(&store).unwrap().unwrap().keys.api_key,
            "KEYKEYKEY123"
        );
    }

    #[test]
    fn the_index_follows_records_that_change_under_it() {
        let (_dir, mut vault, store) = level3_with_key();
        vault.doc.crypto_exchange_keys.clear();
        vault.doc.rebuild_exchange_index();
        assert!(vault.doc.exchanges.bybit.is_empty());
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::Missing);
    }

    #[test]
    fn deleting_the_store_drops_index_and_record_together() {
        let (_dir, mut vault, store) = level3_with_key();
        crate::usecases::money::stores::delete_store(&mut vault, &store).unwrap();
        assert!(vault.doc.exchanges.bybit.is_empty());
        assert!(vault.doc.crypto_exchange_keys.is_empty());
    }

    #[test]
    fn a_replaced_key_resets_nothing_else_and_a_new_secret_is_unverified() {
        let (_dir, mut vault, store) = level3_with_key();
        vault
            .store_device_key(&store, "NEWKEYNEWKEY", "NEWSECRET", false)
            .unwrap();
        assert_eq!(vault.doc.crypto_exchange_keys.len(), 1);
        assert_eq!(
            vault.exchange_key_state(&store),
            ExchangeKeyState::NotVerified
        );
        assert_eq!(vault.doc.exchanges.bybit.len(), 1);
    }

    #[test]
    fn the_json_export_has_no_key() {
        let (_dir, vault, _store) = level3_with_key();
        let json = crate::storage::VaultFile::export_json(&vault.doc).unwrap();
        assert!(!json.contains("SECRETSECRET456"));
        assert!(!json.contains("KEYKEYKEY123"));
        assert!(!json.contains("\"exchanges\""));
    }

    #[test]
    fn a_backup_has_no_key() {
        let (_dir, mut vault, _store) = level3_with_key();
        let backup = vault.create_backup().unwrap();
        let path = crate::vault_io::backups::resolve(&vault.path, &backup.name).unwrap();
        let bytes = std::fs::read(&path).unwrap();
        assert!(!contains(&bytes, "SECRETSECRET456"));
        let (doc, _) = crate::storage::VaultFile::open(&path, "pw").unwrap();
        assert!(doc.exchanges.bybit.is_empty());
    }

    #[test]
    fn the_sync_manifest_names_the_key_records_but_not_their_values() {
        let (_dir, mut vault, store) = level3_with_key();
        let manifest = crate::usecases::sync::read::sync_manifest(&mut vault, None).unwrap();
        assert!(
            manifest
                .keys()
                .any(|key| key.starts_with("crypto_exchange_keys")),
            "the record is synced between level-3 devices"
        );
        assert!(!manifest.keys().any(|key| key.starts_with("exchanges")));
        let text = serde_json::to_string(&manifest).unwrap();
        assert!(!text.contains("SECRETSECRET456"));
        assert!(!text.contains("KEYKEYKEY123"));
        let _ = store;
    }

    #[test]
    fn an_old_vault_with_keys_moves_them_into_the_records() {
        let (dir, mut vault) = empty_vault();
        let store = bybit(&mut vault, "Bybit");
        // A document from before H2: the key sits in the vault itself.
        vault.doc.exchanges.bybit.push(ExchangeKeys {
            store_id: store.clone(),
            api_key: "OLDKEY123456".into(),
            api_secret: "OLDSECRET789".into(),
            spot_store_id: None,
            futures_store_id: Some(store.clone()),
        });
        vault.persist().unwrap();
        // Level 2 keeps it as it was, and does not use it.
        assert_eq!(
            vault.exchange_key_state(&store),
            ExchangeKeyState::LevelRequired
        );
        assert!(
            crate::usecases::cryptotrack::exchange_import::exchange_key_status(&vault, &store)
                .configured
        );
        vault.raise_to_level3_for_tests();
        let path = vault.path.clone();
        drop(vault);
        assert!(!contains(&std::fs::read(&path).unwrap(), "OLDSECRET789"));

        let reopened = Session::open(path.clone(), "pw").unwrap();
        let (doc, _) = crate::storage::VaultFile::open(&path, "pw").unwrap();
        assert!(doc.exchanges.bybit.is_empty());
        let key = reopened.device_key(&store).unwrap().expect("moved");
        assert_eq!(key.keys.api_secret, "OLDSECRET789");
        assert_eq!(key.keys.futures_store_id.as_deref(), Some(store.as_str()));
        // Moved keys were never checked: the next import checks them.
        assert_eq!(
            reopened.exchange_key_state(&store),
            ExchangeKeyState::NotVerified
        );
        drop(dir);
    }

    #[test]
    fn an_old_level3_file_with_keys_moves_them_on_open() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("old.wallet");
        let kdf = crate::crypto::kdf_profile::KdfParams::hardened(
            crate::crypto::kdf_profile::KDF_MEM_KIB_MIN,
            1,
            1,
        );
        let mut doc = crate::model::vault::VaultDoc::default();
        doc.exchanges.bybit.push(ExchangeKeys {
            store_id: "s1".into(),
            api_key: "OLDKEY123456".into(),
            api_secret: "OLDSECRET789".into(),
            spot_store_id: None,
            futures_store_id: None,
        });
        let key = SealKey::fresh_with(b"pw", kdf).unwrap();
        let fmt = crate::storage::SnapshotFormat::Pack;
        crate::storage::VaultFile::seal_and_write(
            &path,
            &key,
            &crate::storage::encode(&doc, fmt).unwrap(),
            fmt,
        )
        .unwrap();
        let vault = Session::open(path.clone(), "pw").unwrap();
        drop(vault);
        let (on_disk, _) = crate::storage::VaultFile::open(&path, "pw").unwrap();
        assert!(
            on_disk.exchanges.bybit.is_empty(),
            "the index is not written"
        );
        assert_eq!(on_disk.crypto_exchange_keys.len(), 1);
        assert_eq!(on_disk.crypto_exchange_keys[0].api_secret, "OLDSECRET789");
        assert!(!on_disk.crypto_exchange_keys[0].verified);
        assert!(!contains(&std::fs::read(&path).unwrap(), "OLDSECRET789"));
        assert!(!device_secrets::secrets_path(&path).exists());
        let vault = Session::open(path, "pw").unwrap();
        let moved = vault.device_secrets_for_request().unwrap();
        assert_eq!(moved.bybit.len(), 1);
        assert_eq!(moved.bybit[0].keys.api_secret, "OLDSECRET789");
    }

    #[test]
    fn a_damaged_legacy_file_does_not_block_the_records_and_is_left_alone() {
        let (_dir, vault, store) = level3_with_key();
        let path = vault.path.clone();
        drop(vault);
        let secrets = device_secrets::secrets_path(&path);
        std::fs::write(&secrets, b"not a sealed file").unwrap();
        let vault = Session::open(path, "pw").unwrap();
        assert!(vault.legacy_secrets_unreadable(), "reported, informational");
        let key = vault
            .device_key(&store)
            .unwrap()
            .expect("the record is used");
        assert_eq!(key.keys.api_secret, "SECRETSECRET456");
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);
        assert_eq!(vault.device_secrets_for_request().unwrap().bybit.len(), 1);
        assert!(vault.first_device_key().unwrap().is_some());
        assert_eq!(
            std::fs::read(&secrets).unwrap(),
            b"not a sealed file",
            "the file is untouched"
        );
    }

    #[test]
    fn a_legacy_file_merges_into_the_records_and_goes() {
        let (dir, mut vault, store) = level3_with_key();
        let key = vault.device_seal_key().unwrap();
        let other = "other-store".to_string();
        let file = DeviceSecrets {
            bybit: vec![
                // Same wallet, another key: the record in the document wins.
                DeviceKey {
                    keys: ExchangeKeys {
                        store_id: store.clone(),
                        api_key: "FILEKEY".into(),
                        api_secret: "FILESECRET".into(),
                        spot_store_id: None,
                        futures_store_id: None,
                    },
                    verified: false,
                },
                DeviceKey {
                    keys: ExchangeKeys {
                        store_id: other.clone(),
                        api_key: "OTHERKEY".into(),
                        api_secret: "OTHERSECRET".into(),
                        spot_store_id: None,
                        futures_store_id: None,
                    },
                    verified: true,
                },
            ],
            crypto_networks: Vec::new(),
        };
        device_secrets::write_for_tests(&vault.path, &key, &file).unwrap();
        assert!(vault.migrate_device_secrets().unwrap());
        assert_eq!(vault.doc.crypto_exchange_keys.len(), 2);
        assert_eq!(
            vault
                .doc
                .crypto_exchange_keys
                .iter()
                .find(|record| record.store_id == store)
                .unwrap()
                .api_secret,
            "SECRETSECRET456"
        );
        assert!(!device_secrets::secrets_path(&vault.path).exists());
        assert!(
            !vault.migrate_device_secrets().unwrap(),
            "second run is a no-op"
        );
        drop(dir);
    }

    #[test]
    fn retargets_and_removals_reach_the_records() {
        let (_dir, mut vault, store) = level3_with_key();
        let sub = crate::usecases::money::stores::create_store_with(
            &mut vault,
            "Futures",
            StoreKind::Exchange,
            "",
            "",
            Some(store.clone()),
            StoreExtras {
                sub_type: Some(crate::model::store::SubType::Futures),
                ..Default::default()
            },
        )
        .unwrap()
        .id;
        crate::usecases::cryptotrack::exchange_import::set_exchange_targets(
            &mut vault,
            &store,
            None,
            Some(sub.clone()),
        )
        .unwrap();
        vault.flush_pending().unwrap();
        let on_file = vault.device_secrets_for_request().unwrap();
        assert_eq!(
            on_file.bybit[0].keys.futures_store_id.as_deref(),
            Some(sub.as_str())
        );
        // A sub-account uses its wallet's key.
        assert!(vault.device_key(&sub).unwrap().is_some());
        vault.clear_device_key(&store).unwrap();
        vault.flush_pending().unwrap();
        assert!(!device_secrets::secrets_path(&vault.path).exists());
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::Missing);
    }

    #[test]
    fn an_unverified_key_is_marked_once_the_check_passes() {
        let (_dir, mut vault) = empty_vault();
        vault.raise_to_level3_for_tests();
        let store = bybit(&mut vault, "Bybit");
        crate::usecases::cryptotrack::exchange_import::set_exchange_key(
            &mut vault,
            &store,
            "KEYKEYKEY123",
            "SECRET",
        )
        .unwrap();
        assert_eq!(
            vault.exchange_key_state(&store),
            ExchangeKeyState::NotVerified
        );
        vault.mark_device_key_verified(&store).unwrap();
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);
        assert!(vault.device_key(&store).unwrap().unwrap().verified);
    }

    #[test]
    fn a_doc_replaced_from_an_export_keeps_the_device_keys() {
        let (_dir, mut vault, store) = level3_with_key();
        let mut copy = vault.doc.clone();
        copy.exchanges.bybit.clear();
        copy.crypto_exchange_keys.clear();
        vault.replace_doc_from_export(copy).unwrap();
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);
    }

    #[test]
    fn a_doc_replaced_from_an_export_keeps_every_hidden_collection() {
        let (_dir, mut vault, store) = level3_with_key();
        vault.doc.attachment_keys = vec![crate::model::attachment::AttachmentKey {
            id: "att1".into(),
            key: "ATTACHMENTKEY".into(),
        }];
        vault.persist().unwrap();
        let export = crate::storage::VaultFile::export_json(&vault.doc).unwrap();
        for name in crate::storage::EXPORT_HIDDEN {
            assert!(!export.contains(&format!("\"{name}\"")), "{name}");
        }
        let typed = crate::storage::decode(export.as_bytes(), crate::storage::SnapshotFormat::Json)
            .unwrap();
        vault.replace_doc_from_export(typed).unwrap();
        assert_eq!(vault.doc.attachment_keys.len(), 1);
        assert_eq!(vault.doc.attachment_keys[0].key, "ATTACHMENTKEY");
        assert_eq!(vault.doc.crypto_exchange_keys.len(), 1);
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);
    }

    #[test]
    fn restoring_a_backup_brings_back_the_backups_key_records() {
        let (_dir, mut vault, store) = level3_with_key();
        let backup = vault.create_backup().unwrap();
        vault
            .store_device_key(&store, "OTHERKEY12345", "OTHERSECRET678", true)
            .unwrap();
        vault.restore_backup(&backup.name).unwrap();
        let key = vault.device_key(&store).unwrap().expect("key");
        assert_eq!(key.keys.api_key, "KEYKEYKEY123");
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);

        // A backup made before the key had none: the restore drops it.
        let (_dir2, mut other) = empty_vault();
        other.raise_to_level3_for_tests();
        let store = bybit(&mut other, "Bybit");
        let before_key = other.create_backup().unwrap();
        other
            .store_device_key(&store, "KEYKEYKEY123", "SECRETSECRET456", true)
            .unwrap();
        other.restore_backup(&before_key.name).unwrap();
        assert!(other.doc.crypto_exchange_keys.is_empty());
        assert!(other.doc.exchanges.bybit.is_empty());
    }

    #[test]
    fn records_written_from_a_copy_reach_the_key_index_without_reopening() {
        let (_dir, mut vault, store) = level3_with_key();
        let copy = vault.doc.clone();
        vault.clear_device_key(&store).unwrap();
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::Missing);
        vault.apply_records_of(&copy).unwrap();
        assert_eq!(vault.doc.exchanges.bybit.len(), 1);
        assert_eq!(vault.exchange_key_state(&store), ExchangeKeyState::ReadOnly);
    }

    #[test]
    fn a_new_vault_drops_a_stale_device_file_of_the_same_name() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        std::fs::write(device_secrets::secrets_path(&path), b"stale").unwrap();
        let _vault = Session::create(path.clone(), "pw").unwrap();
        assert!(!device_secrets::secrets_path(&path).exists());
    }

    // ---- fault points of the migration: keys are never lost ----

    const FILE_KEY: &str = "FILEONLYKEY1";

    fn file_with_a_key_and_a_network(vault: &Session) {
        let key = vault.device_seal_key().unwrap();
        let file = DeviceSecrets {
            bybit: vec![DeviceKey {
                keys: ExchangeKeys {
                    store_id: "file-store".into(),
                    api_key: FILE_KEY.into(),
                    api_secret: "FILEONLYSECRET".into(),
                    spot_store_id: None,
                    futures_store_id: None,
                },
                verified: true,
            }],
            crypto_networks: vec![crate::vault_io::device_secrets::NetworkEndpoints {
                chain: crate::model::Chain::Base,
                rpc: Some("https://node.example.org/key".into()),
                blockscout: None,
                explorer: None,
                blockscout_key: None,
            }],
        };
        device_secrets::write_for_tests(&vault.path, &key, &file).unwrap();
    }

    /// Where the migrated entries are right now: (in the file, in the
    /// document on the disk).
    fn where_the_keys_are(path: &std::path::Path, key: &SealKey) -> (bool, bool) {
        let in_file = device_secrets::load(path, key)
            .map(|file| file.bybit_for("file-store").is_some() && !file.crypto_networks.is_empty())
            .unwrap_or(false);
        let (doc, _) = crate::storage::VaultFile::open(path, "pw").unwrap();
        let in_doc = doc
            .crypto_exchange_keys
            .iter()
            .any(|record| record.store_id == "file-store")
            && !doc.crypto_networks.is_empty();
        (in_file, in_doc)
    }

    #[test]
    fn a_crash_at_any_step_of_the_migration_never_loses_the_keys_and_a_reopen_finishes_it() {
        for stop in [
            MigrateStep::Merged,
            MigrateStep::Persisted,
            MigrateStep::Verified,
        ] {
            let (_dir, mut vault, store) = level3_with_key();
            file_with_a_key_and_a_network(&vault);
            let path = vault.path.clone();
            let key = vault.device_seal_key().unwrap();
            let result = vault.migrate_device_secrets_with(&key, |at| {
                if at == stop {
                    Err(Error::Io("injected".into()))
                } else {
                    Ok(())
                }
            });
            assert!(result.is_err(), "{stop:?}");
            // The process dies here: no drop, no last flush.
            std::mem::forget(vault);

            let (in_file, in_doc) = where_the_keys_are(&path, &key);
            assert!(in_file || in_doc, "{stop:?}: the keys are lost");
            assert_eq!(
                in_doc,
                stop != MigrateStep::Merged,
                "{stop:?}: the document is written only from the persist on"
            );
            assert!(in_file, "{stop:?}: the file goes only after the read-back");

            let mut reopened = Session::open(path.clone(), "pw").unwrap();
            let (in_file, in_doc) = where_the_keys_are(&path, &key);
            assert!(!in_file && in_doc, "{stop:?}: the reopen completes it");
            assert!(!device_secrets::secrets_path(&path).exists());
            let moved = reopened.device_secrets_for_request().unwrap();
            assert_eq!(moved.bybit.len(), 2, "{stop:?}: no duplicate, nothing lost");
            assert_eq!(moved.crypto_networks.len(), 1, "{stop:?}");
            assert!(reopened.device_key(&store).unwrap().is_some());
            assert!(
                !reopened.migrate_device_secrets().unwrap(),
                "{stop:?}: a second run is a no-op"
            );
        }
    }

    /// A level-3 file written as an older app did: its key sits in the
    /// document's own `exchanges` field.
    fn old_level3_file_with_a_doc_key(dir: &tempfile::TempDir) -> std::path::PathBuf {
        let path = dir.path().join("old.wallet");
        let kdf = crate::crypto::kdf_profile::KdfParams::hardened(
            crate::crypto::kdf_profile::KDF_MEM_KIB_MIN,
            1,
            1,
        );
        let mut doc = crate::model::vault::VaultDoc::default();
        doc.exchanges.bybit.push(ExchangeKeys {
            store_id: "s1".into(),
            api_key: "DOCKEY123456".into(),
            api_secret: "DOCSECRET789".into(),
            spot_store_id: None,
            futures_store_id: None,
        });
        let key = SealKey::fresh_with(b"pw", kdf).unwrap();
        let fmt = crate::storage::SnapshotFormat::Pack;
        crate::storage::VaultFile::seal_and_write(
            &path,
            &key,
            &crate::storage::encode(&doc, fmt).unwrap(),
            fmt,
        )
        .unwrap();
        path
    }

    #[test]
    fn a_level_3_document_with_old_keys_and_a_file_with_networks_moves_everything() {
        let dir = tempfile::tempdir().unwrap();
        let path = old_level3_file_with_a_doc_key(&dir);
        // The legacy file next to it: another key and a network.
        let mut vault = Session::open(path.clone(), "pw").unwrap();
        assert_eq!(
            vault.doc.crypto_exchange_keys.len(),
            1,
            "doc key moved on open"
        );
        file_with_a_key_and_a_network(&vault);
        assert!(vault.migrate_device_secrets().unwrap());
        drop(vault);

        let reopened = Session::open(path.clone(), "pw").unwrap();
        let moved = reopened.device_secrets_for_request().unwrap();
        assert_eq!(moved.bybit.len(), 2);
        assert_eq!(
            moved.bybit_for("s1").unwrap().keys.api_secret,
            "DOCSECRET789"
        );
        assert!(
            !moved.bybit_for("s1").unwrap().verified,
            "doc keys re-check"
        );
        assert!(moved.bybit_for("file-store").unwrap().verified);
        assert_eq!(moved.crypto_networks.len(), 1);
        assert!(!device_secrets::secrets_path(&path).exists());
        let (doc, _) = crate::storage::VaultFile::open(&path, "pw").unwrap();
        assert!(doc.exchanges.bybit.is_empty());
        assert_eq!(doc.crypto_exchange_keys.len(), 2);
        assert_eq!(doc.crypto_networks.len(), 1);
    }

    #[test]
    fn a_damaged_file_still_lets_the_documents_own_keys_move() {
        let dir = tempfile::tempdir().unwrap();
        let path = old_level3_file_with_a_doc_key(&dir);
        let secrets = device_secrets::secrets_path(&path);
        std::fs::write(&secrets, b"damaged").unwrap();
        let reopened = Session::open(path.clone(), "pw").unwrap();
        assert!(reopened.legacy_secrets_unreadable());
        assert!(
            reopened
                .device_secrets_for_request()
                .unwrap()
                .bybit_for("s1")
                .is_some()
        );
        assert_eq!(std::fs::read(&secrets).unwrap(), b"damaged");
        drop(reopened);
        let (doc, _) = crate::storage::VaultFile::open(&path, "pw").unwrap();
        assert_eq!(doc.crypto_exchange_keys.len(), 1, "written to the document");
    }
}
