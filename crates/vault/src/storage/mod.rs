//! Storage layer: serializing the [`VaultDoc`] snapshot and persisting the
//! encrypted container.
//!
//! Snapshot encoding depends on the build profile:
//! - `debug` build  -> pretty JSON (readable, easy to inspect & diff)
//! - `release` build -> MessagePack with field names
//!
//! Both JSON and MessagePack carry field names, so a field added with
//! `#[serde(default)]` keeps older files readable without a version bump.
//! The positional binary encoding of old builds is refused (see [`kopek_crypto::format::legacy_refusal`]).
//!
//! Every encoding lives inside the SAME encrypted container (see `crypto`),
//! and a `payload_fmt` byte in the header makes any file self-describing.
//!
//! ## Versions
//!
//! The payload's `version` is read first. Container 2 holds payload 2 (the
//! current format) and payload 1, which is converted on open by the frozen
//! [`v1`] step; container 1 holds the old payloads, of which only v4 is
//! converted once on open (see [`legacy_v4`]). A version from the future is
//! refused. To change the schema in a way an older file cannot be read with
//! (or an older build must not write back): freeze the current shape in a
//! `vN` module, bump [`kopek_model::VAULT_FORMAT_VERSION`], add the step and
//! its tests.

use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;

use crate::vault_io::local::{
    create_synced, read_back, reencrypt_tmp_path, replace_with, still_the_written_file,
};
use kopek_base::{Error, Result};
use kopek_crypto as crypto;
use kopek_crypto::SealKey;
use kopek_crypto::kdf_profile::KdfParams;
use kopek_crypto::level::RaiseStage;
use kopek_model::VaultDoc;

pub mod archive;
pub mod legacy_v4;
pub mod v1;

#[cfg(test)]
mod fixtures_v4;

pub use crate::vault_io::local::{VAULT_EXT, VaultLock, backup_path, ensure_wallet_ext};

pub use kopek_crypto::SnapshotFormat;
#[cfg(test)]
use kopek_crypto::format::LAST_LEGACY_BUILD;
use kopek_crypto::format::legacy_refusal;

/// Encode a snapshot into the raw payload bytes for a given format.
pub fn encode(doc: &VaultDoc, fmt: SnapshotFormat) -> Result<Vec<u8>> {
    match fmt {
        SnapshotFormat::Json => {
            serde_json::to_vec_pretty(doc).map_err(|err| Error::Serialize(err.to_string()))
        }
        SnapshotFormat::Pack => {
            rmp_serde::to_vec_named(doc).map_err(|err| Error::Serialize(err.to_string()))
        }
    }
}

/// The payload version of an old v4 file, read once on open and converted
/// (see [`legacy_v4`]).
const TRANSITION_FROM_VERSION: u32 = 4;

/// A decoded document and the payload version it was stored at.
#[derive(Debug)]
pub struct Decoded {
    pub doc: VaultDoc,
    /// The version on disk: [`kopek_model::VAULT_FORMAT_VERSION`] for a current file,
    /// 1 for a file the [`v1`] step converted, 4 for a file the transition converted.
    pub from_version: u32,
    /// What the transition from a v4 file hands on besides the document;
    /// `None` for a current file.
    pub carry: Option<legacy_v4::Carry>,
}

/// Decode raw payload bytes of a current (container 2) file.
pub fn decode(bytes: &[u8], fmt: SnapshotFormat) -> Result<VaultDoc> {
    decode_versioned(bytes, fmt).map(|decoded| decoded.doc)
}

/// [`decode`], also telling which version the payload was stored at. For a
/// payload this build wrote itself (container 2: a snapshot, a store entry);
/// a payload read out of a file goes through [`decode_file`].
pub(crate) fn decode_versioned(bytes: &[u8], fmt: SnapshotFormat) -> Result<Decoded> {
    decode_in_container(kopek_crypto::VAULT_CONTAINER_VERSION, bytes, fmt)
}

/// Decode `plaintext`, the opened payload of the vault file `file`, by the
/// container version in the file's header (see [`decode_in_container`]).
pub fn decode_file(file: &[u8], plaintext: &[u8], fmt: SnapshotFormat) -> Result<Decoded> {
    let (header, _) = crypto::parse_file(file)?;
    decode_in_container(header.version, plaintext, fmt)
}

/// Decode a payload from a file of `container` version, by the table: container
/// 2 holds payload 2 and payload 1 (converted by the frozen [`v1`] step, nothing
/// lost, no [`Carry`]); container 1 holds the old payloads, of which only v4 is
/// still read (converted by [`legacy_v4::transition`], with a [`Carry`]) and
/// v1-v3 are refused (the positional binary encoding never gets here, see [`kopek_crypto`]) with [`Error::LegacyVault`]; every other pair
/// is [`Error::Unsupported`].
///
/// A payload that claims a readable version but does not fit its schema is
/// [`Error::IncompatibleVault`].
///
/// [`Carry`]: legacy_v4::Carry
pub fn decode_in_container(container: u32, bytes: &[u8], fmt: SnapshotFormat) -> Result<Decoded> {
    let version = stored_version(bytes, fmt);
    match (container, version) {
        (kopek_crypto::VAULT_CONTAINER_VERSION, Some(kopek_model::VAULT_FORMAT_VERSION)) => {
            let doc = parse::<VaultDoc>(bytes, fmt).map_err(unfit)?;
            Ok(Decoded {
                doc,
                from_version: kopek_model::VAULT_FORMAT_VERSION,
                carry: None,
            })
        }
        (kopek_crypto::VAULT_CONTAINER_VERSION, Some(v1::VERSION)) => {
            let old = parse::<v1::VaultDocV1>(bytes, fmt).map_err(unfit)?;
            Ok(Decoded {
                doc: VaultDoc::from(old),
                from_version: v1::VERSION,
                carry: None,
            })
        }
        (kopek_crypto::VAULT_LEGACY_CONTAINER_VERSION, Some(TRANSITION_FROM_VERSION)) => {
            let old = parse::<legacy_v4::VaultDocV4>(bytes, fmt).map_err(unfit)?;
            let (mut doc, carry) = legacy_v4::transition(old);
            doc.version = kopek_model::VAULT_FORMAT_VERSION;
            Ok(Decoded {
                doc,
                from_version: TRANSITION_FROM_VERSION,
                carry: Some(carry),
            })
        }
        (kopek_crypto::VAULT_LEGACY_CONTAINER_VERSION, Some(1..=3)) => {
            Err(legacy_refusal(version, encoding_name(fmt)))
        }
        (_, None) => {
            // Not even a version to read: report why the payload does not parse.
            parse::<VaultDoc>(bytes, fmt)?;
            Err(Error::Unsupported)
        }
        _ => Err(Error::Unsupported),
    }
}

/// A payload claiming a readable version but not fitting its schema.
fn unfit(err: Error) -> Error {
    Error::IncompatibleVault(err.to_string())
}

/// How a refusal names the encoding of a payload.
fn encoding_name(fmt: SnapshotFormat) -> &'static str {
    match fmt {
        SnapshotFormat::Json => "json",
        SnapshotFormat::Pack => "MessagePack",
    }
}

/// Just the `version` of a payload.
#[derive(serde::Deserialize)]
struct VersionProbe {
    version: u32,
}

/// The `version` a payload claims, read without decoding the rest of it.
fn stored_version(bytes: &[u8], fmt: SnapshotFormat) -> Option<u32> {
    match fmt {
        SnapshotFormat::Json => serde_json::from_slice::<serde_json::Value>(bytes)
            .ok()?
            .get("version")?
            .as_u64()
            .and_then(|version| u32::try_from(version).ok()),
        SnapshotFormat::Pack => rmp_serde::from_slice::<VersionProbe>(bytes)
            .ok()
            .map(|probe| probe.version),
    }
}

/// Decode a payload as `T` in the given format.
fn parse<T: DeserializeOwned>(bytes: &[u8], fmt: SnapshotFormat) -> Result<T> {
    match fmt {
        SnapshotFormat::Json => {
            serde_json::from_slice::<T>(bytes).map_err(|err| Error::Deserialize(err.to_string()))
        }
        SnapshotFormat::Pack => {
            rmp_serde::from_slice::<T>(bytes).map_err(|err| Error::Deserialize(err.to_string()))
        }
    }
}

/// Fields of the document a readable export leaves out: the exchange keys
/// (the legacy `exchanges` and the key records) and the network endpoints,
/// whose URLs and Blockscout key are credentials too.
pub const EXPORT_HIDDEN: &[&str] = &[
    "exchanges",
    "crypto_exchange_keys",
    "crypto_networks",
    "attachment_keys",
];

/// Read-only helpers applied to a vault file on disk.
pub struct VaultFile;

mod reencrypt_step {
    /// The points of a re-encryption a test can break (named by the fault-injection tests of the facade).
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    #[cfg_attr(not(any(test, feature = "testing")), allow(unreachable_pub))]
    pub enum ReencryptStep {
        Written,
        Verified,
    }
}

#[cfg(any(test, feature = "testing"))]
pub use reencrypt_step::ReencryptStep;
#[cfg(not(any(test, feature = "testing")))]
use reencrypt_step::ReencryptStep;

impl VaultFile {
    /// Create a brand new encrypted vault at `path` (refuses to overwrite).
    /// Tests only: it seals at the standard cost, so outside them a vault is
    /// created with a [`SealKey`] (`create_keyed`) that carries its cost.
    #[cfg(any(test, feature = "testing"))]
    pub fn create(path: &Path, password: &str) -> Result<PathBuf> {
        if path.exists() {
            return Err(Error::AlreadyExists(path.display().to_string()));
        }
        let doc = VaultDoc::default();
        let fmt = SnapshotFormat::for_profile();
        Self::save_impl(path, password, &doc, fmt, /*overwrite=*/ false)?;
        Ok(path.to_path_buf())
    }

    /// Open an existing vault, decrypt and decode it.
    pub fn open(path: &Path, password: &str) -> Result<(VaultDoc, SnapshotFormat)> {
        Self::open_versioned(path, password).map(|(decoded, fmt)| (decoded.doc, fmt))
    }

    /// [`Self::open`], also telling the payload version found on disk.
    pub fn open_versioned(path: &Path, password: &str) -> Result<(Decoded, SnapshotFormat)> {
        Self::open_keyed(path, password).map(|(decoded, fmt, _)| (decoded, fmt))
    }

    /// [`Self::open_versioned`], also handing back the derived key: the
    /// session saves with it instead of running the KDF again.
    pub fn open_keyed(path: &Path, password: &str) -> Result<(Decoded, SnapshotFormat, SealKey)> {
        let bytes = crate::vault_io::local::read_all(path)?;
        let (plaintext, fmt, key) = crypto::open_bytes_keyed(&bytes, password.as_bytes())?;
        let decoded = decode_file(&bytes, &plaintext, fmt)?;
        Ok((decoded, fmt, key))
    }

    /// Create a brand new vault at `path` sealed with `key` (refuses to overwrite).
    pub fn create_keyed(path: &Path, key: &SealKey) -> Result<PathBuf> {
        if path.exists() {
            return Err(Error::AlreadyExists(path.display().to_string()));
        }
        let fmt = SnapshotFormat::for_profile();
        let plaintext = encode(&VaultDoc::default(), fmt)?;
        Self::seal_and_write(path, key, &plaintext, fmt)?;
        Ok(path.to_path_buf())
    }

    /// Seal an encoded snapshot with the session key and write it atomically;
    /// hands back the bytes written (for a mirror copy). Runs no KDF, so a
    /// save costs the cipher and the disk, not a second of Argon2.
    pub fn seal_and_write(
        path: &Path,
        key: &SealKey,
        plaintext: &[u8],
        fmt: SnapshotFormat,
    ) -> Result<Vec<u8>> {
        let file = crypto::seal_with(key, fmt, plaintext)?;
        crate::vault_io::local::atomic_write(path, &file)?;
        Ok(file)
    }

    /// Move the vault at `path` onto a new key at the cost `kdf`, losing
    /// nothing: the new file is written next to the old one, opened from the
    /// disk with `password` and compared with `doc`, and only then takes the
    /// old file's place. On any failure the old file is as it was and the
    /// session key still fits it. On success the caller swaps in the returned
    /// key: until then saves would go out at the old cost.
    ///
    /// An empty `password` is refused like in `set_password`: the crypto
    /// level is never a vault without one.
    ///
    /// `doc` must be what the file holds, so the caller flushes pending saves
    /// first and keeps the vault locked. `on_stage` reports each stage before
    /// it starts; the backup before all this is the caller's.
    pub fn reencrypt_verified(
        path: &Path,
        doc: &VaultDoc,
        fmt: SnapshotFormat,
        password: &str,
        kdf: KdfParams,
        on_stage: impl FnMut(RaiseStage),
    ) -> Result<SealKey> {
        Self::reencrypt_inner(path, doc, fmt, password, kdf, on_stage, |_, _| Ok(()))
    }

    /// [`Self::reencrypt_verified`] with a `fault` called after each step, so
    /// a test can break the run exactly there (called by the facade's tests).
    #[cfg(any(test, feature = "testing"))]
    pub fn reencrypt_with_faults(
        path: &Path,
        doc: &VaultDoc,
        fmt: SnapshotFormat,
        password: &str,
        kdf: KdfParams,
        on_stage: impl FnMut(RaiseStage),
        fault: impl FnMut(ReencryptStep, &Path) -> Result<()>,
    ) -> Result<SealKey> {
        Self::reencrypt_inner(path, doc, fmt, password, kdf, on_stage, fault)
    }

    fn reencrypt_inner(
        path: &Path,
        doc: &VaultDoc,
        fmt: SnapshotFormat,
        password: &str,
        kdf: KdfParams,
        mut on_stage: impl FnMut(RaiseStage),
        mut fault: impl FnMut(ReencryptStep, &Path) -> Result<()>,
    ) -> Result<SealKey> {
        if password.is_empty() {
            return Err(Error::InvalidInput(
                "the new password must not be empty".into(),
            ));
        }
        on_stage(RaiseStage::Reencrypt);
        let key = SealKey::fresh_with(password.as_bytes(), kdf)?;
        let sealed = crypto::seal_with(&key, fmt, &encode(doc, fmt)?)?;

        // A name of its own per run (a leftover of a crash is swept when the
        // vault opens). The handle `create_synced` keeps is what gets read
        // back and verified, and the rename only goes ahead while the name
        // still points at that very file with those very bytes.
        let tmp = reencrypt_tmp_path(path);
        let mut file = create_synced(&tmp, &sealed)?;
        let result = fault(ReencryptStep::Written, &tmp)
            .and_then(|()| {
                on_stage(RaiseStage::Verify);
                let written = read_back(&mut file)?;
                Self::verify_reencrypted(&written, doc, password, kdf)?;
                if written != sealed {
                    return Err(Error::Crypto(
                        "the re-encrypted vault is not what was written".into(),
                    ));
                }
                Ok(written)
            })
            .and_then(|written| {
                fault(ReencryptStep::Verified, &tmp)?;
                still_the_written_file(&file, &tmp, &written)?;
                replace_with(&tmp, path)
            });
        drop(file);
        if result.is_err() {
            let _ = std::fs::remove_file(&tmp);
        }
        result.map(|()| key)
    }

    fn verify_reencrypted(
        written: &[u8],
        doc: &VaultDoc,
        password: &str,
        kdf: KdfParams,
    ) -> Result<()> {
        let (plaintext, fmt, key) = crypto::open_bytes_keyed(written, password.as_bytes())?;
        let decoded = decode_file(written, &plaintext, fmt)?;
        if key.kdf() != kdf {
            return Err(Error::Crypto(
                "the re-encrypted vault has the wrong key cost".into(),
            ));
        }
        if decoded.doc != *doc {
            return Err(Error::Crypto(
                "the re-encrypted vault differs from the open one".into(),
            ));
        }
        Ok(())
    }

    /// Copy the file as it is before a migration rewrites it:
    /// `vault.wallet` → `vault.wallet.v1.bak`. An existing copy is kept, so
    /// the first, untouched file survives repeated opens. The copy is written
    /// atomically (`copy_atomically`: tmp + rename), so a new short copy cannot
    /// appear; a leftover that does not parse (a short copy an older build
    /// left) is made again. The container header holds no ciphertext length and
    /// the AEAD tag needs the password, so wholeness is judged by the header
    /// alone, never by comparing with the source: that file may have grown.
    pub fn backup_version(path: &Path, version: u32) -> Result<PathBuf> {
        let mut name = path.file_name().unwrap_or_default().to_os_string();
        name.push(format!(".v{version}.bak"));
        let target = path.with_file_name(name);
        let kept = std::fs::read(&target).is_ok_and(|bytes| crypto::parse_file(&bytes).is_ok());
        if !kept {
            copy_atomically(path, &target)?;
        }
        Ok(target)
    }

    /// Re-encrypt & atomically persist the whole document. Tests only, like
    /// [`Self::create`]: a fresh standard header would quietly lower a
    /// hardened vault's cost; real saves go through [`Self::seal_and_write`].
    #[cfg(any(test, feature = "testing"))]
    pub fn save(path: &Path, password: &str, doc: &VaultDoc, fmt: SnapshotFormat) -> Result<()> {
        Self::save_sealed(path, password, doc, fmt).map(|_| ())
    }

    /// [`Self::save`], handing back the exact bytes written (for a mirror copy).
    #[cfg(any(test, feature = "testing"))]
    pub fn save_sealed(
        path: &Path,
        password: &str,
        doc: &VaultDoc,
        fmt: SnapshotFormat,
    ) -> Result<Vec<u8>> {
        Self::save_impl(path, password, doc, fmt, /*overwrite=*/ true)
    }

    /// Export the decrypted snapshot as readable JSON (for debugging/backup).
    /// Exchange keys, their index and the network endpoints never appear in
    /// it ([`EXPORT_HIDDEN`]): a readable copy must not carry a credential.
    pub fn export_json(doc: &VaultDoc) -> Result<String> {
        let mut value =
            serde_json::to_value(doc).map_err(|err| Error::Serialize(err.to_string()))?;
        if let Some(fields) = value.as_object_mut() {
            for name in EXPORT_HIDDEN {
                fields.remove(*name);
            }
        }
        serde_json::to_string_pretty(&value).map_err(|err| Error::Serialize(err.to_string()))
    }

    /// Copy the vault file on disk to its backup slot, replacing an older one.
    ///
    /// Used before a destructive whole-document replace so the previous vault
    /// stays recoverable. A missing source is not an error: there is simply
    /// nothing to back up yet, and the target path is still returned.
    pub fn backup(path: &Path) -> Result<PathBuf> {
        if !path.exists() {
            return Ok(backup_path(path));
        }
        let target = backup_path(path);
        copy_atomically(path, &target)?;
        Ok(target)
    }

    #[cfg(any(test, feature = "testing"))]
    fn save_impl(
        path: &Path,
        password: &str,
        doc: &VaultDoc,
        fmt: SnapshotFormat,
        overwrite: bool,
    ) -> Result<Vec<u8>> {
        if path.exists() && !overwrite {
            return Err(Error::AlreadyExists(path.display().to_string()));
        }
        let plaintext = encode(doc, fmt)?;
        let (header, _, _) = crypto::random_header(fmt);
        let file = crypto::seal(&header, password.as_bytes(), &plaintext)?;
        crate::vault_io::local::atomic_write(path, &file)?;
        Ok(file)
    }
}

/// Magic + version of the file for quick format probing (UI detection).
pub fn probe(path: &Path) -> Result<SnapshotFormat> {
    let bytes = crate::vault_io::local::read_all(path)?;
    let (header, _) = crypto::parse_file(&bytes)?;
    header.payload_format().ok_or(Error::Unsupported)
}

/// Copy `from` to `to` through the atomic write: `to` is either absent, the
/// old file or the whole new one, never a short one.
fn copy_atomically(from: &Path, to: &Path) -> Result<()> {
    let bytes = std::fs::read(from).map_err(|err| Error::Io(err.to_string()))?;
    crate::vault_io::local::atomic_write(to, &bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_base::Amount;
    use kopek_model::VAULT_FORMAT_VERSION;
    use kopek_model::{ExchangeKeys, Exchanges};
    use kopek_model::{KindDetails, PriceStamp, TopupTx, Transaction, TxMeta};
    use serde_json::Value as Json;

    fn sample_doc() -> VaultDoc {
        let mut doc = VaultDoc::default();
        let store = kopek_model::Store::new("Binance", kopek_model::StoreKind::Exchange, "#f0b90b");
        let btc = kopek_model::AssetRef::crypto(
            "BTC",
            "Bitcoin",
            Some("bitcoin"),
            kopek_model::Chain::Bitcoin,
        );
        let mut meta = TxMeta::new("first buy");
        meta.categories = vec!["salary".into()];
        let tx = Transaction::Topup(TopupTx {
            parts: Vec::new(),
            distribution: None,
            meta,
            store_id: store.id.clone(),
            asset: btc.clone(),
            amount: Amount::parse("0.5").unwrap(),
            fee: None,
            from: None,
            details: KindDetails::default(),
            price: PriceStamp {
                price_usd: Some(Amount::parse("65000").unwrap()),
                ..Default::default()
            },
        });
        doc.stores.push(store);
        doc.holdings.push(kopek_model::Holding {
            id: uuid::Uuid::new_v4().to_string(),
            store_id: doc.stores[0].id.clone(),
            asset: btc,
            quantity: Amount::parse("0.5").unwrap(),
            avg_cost: None,
        });
        doc.transactions.push(tx);
        doc
    }

    #[test]
    fn json_roundtrip_keeps_comments_and_amounts() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.wallet");
        let doc = sample_doc();
        VaultFile::create(&path, "pw").unwrap();
        VaultFile::save(&path, "pw", &doc, SnapshotFormat::Json).unwrap();

        let (out, fmt) = VaultFile::open(&path, "pw").unwrap();
        assert_eq!(fmt, SnapshotFormat::Json);
        assert_eq!(out.stores.len(), 1);
        assert_eq!(out.stores[0].name, "Binance");
        let tx = &out.transactions[0];
        assert_eq!(tx.tag(), "topup");
        assert_eq!(tx.meta().comment, "first buy");
        // The whole variant survives the round trip, not just its amount.
        assert_eq!(tx.legs()[0].amount.to_string(), "0.5");
        assert_eq!(tx.legs()[0].price_usd.unwrap().to_string(), "65000");
        assert_eq!(out.transactions, doc.transactions);
    }

    #[test]
    fn backup_copies_previous_vault_and_survives_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        let doc = sample_doc();
        VaultFile::create(&path, "pw").unwrap();
        VaultFile::save(&path, "pw", &doc, SnapshotFormat::Json).unwrap();

        let bak = VaultFile::backup(&path).unwrap();
        assert_eq!(bak, dir.path().join("v.wallet.bak"));
        assert!(bak.exists());

        // A later save must not clobber the backup we just took.
        let mut emptied = sample_doc();
        emptied.transactions.clear();
        VaultFile::save(&path, "pw", &emptied, SnapshotFormat::Json).unwrap();

        let (out, _) = VaultFile::open(&bak, "pw").unwrap();
        assert_eq!(out.transactions.len(), doc.transactions.len());
        assert_eq!(out.id, doc.id);
    }

    #[test]
    fn a_whole_version_copy_is_kept() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        VaultFile::create(&path, "pw").unwrap();
        let first = VaultFile::backup_version(&path, 3).unwrap();
        let kept = std::fs::read(&first).unwrap();
        VaultFile::save(&path, "pw", &sample_doc(), SnapshotFormat::Json).unwrap();
        VaultFile::backup_version(&path, 3).unwrap();
        assert_eq!(std::fs::read(&first).unwrap(), kept);
    }

    #[test]
    fn a_partial_pre_migration_copy_is_remade() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        VaultFile::create(&path, "pw").unwrap();
        let target = dir.path().join("v.wallet.v3.bak");
        std::fs::write(&target, b"short").unwrap();
        VaultFile::backup_version(&path, 3).unwrap();
        assert_eq!(
            std::fs::read(&target).unwrap(),
            std::fs::read(&path).unwrap()
        );
        let leftovers = std::fs::read_dir(dir.path())
            .unwrap()
            .flatten()
            .filter(|entry| entry.file_name().to_string_lossy().contains(".tmp."))
            .count();
        assert_eq!(leftovers, 0);
    }

    #[test]
    fn backup_of_missing_vault_is_a_noop() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("absent.wallet");
        let bak = VaultFile::backup(&path).unwrap();
        assert_eq!(bak, dir.path().join("absent.wallet.bak"));
        assert!(!bak.exists());
    }

    #[test]
    fn rejects_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v.wallet");
        VaultFile::create(&path, "pw").unwrap();
        assert!(matches!(
            VaultFile::create(&path, "pw"),
            Err(Error::AlreadyExists(_))
        ));
    }

    #[test]
    fn wrong_file_magic() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("junk.wallet");
        std::fs::write(&path, b"not a vault at all").unwrap();
        assert!(matches!(
            VaultFile::open(&path, "pw"),
            Err(Error::Unsupported)
        ));
    }

    /// A payload from any other version must be rejected (Unsupported).
    #[test]
    fn future_payload_version_is_rejected() {
        let doc = VaultDoc {
            version: VAULT_FORMAT_VERSION + 1,
            ..sample_doc()
        };
        let fmt = SnapshotFormat::Pack;
        let err =
            decode(&encode(&doc, fmt).unwrap(), fmt).expect_err("newer payload must be rejected");
        assert!(matches!(err, Error::Unsupported), "got {err:?}");

        let mut json: Json = serde_json::to_value(&doc).unwrap();
        json["version"] = Json::from(VAULT_FORMAT_VERSION + 1);
        let err = decode(&serde_json::to_vec(&json).unwrap(), SnapshotFormat::Json)
            .expect_err("newer payload must be rejected");
        assert!(matches!(err, Error::Unsupported), "got {err:?}");
    }

    /// The mark of a raise cut short (`Settings::crypto_raise_pending`) is
    /// additive: it survives a save and an open in both file formats, and a
    /// document written before it existed reads as "no raise pending".
    #[test]
    fn the_raise_mark_survives_saving_and_opening_in_both_formats() {
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let dir = tempfile::tempdir().unwrap();
            let path = dir.path().join("test.wallet");
            let mut doc = sample_doc();
            doc.settings.crypto_raise_pending = true;
            VaultFile::create(&path, "pw").unwrap();
            VaultFile::save(&path, "pw", &doc, fmt).unwrap();

            let (out, read) = VaultFile::open(&path, "pw").unwrap();
            assert_eq!(read, fmt);
            assert!(out.settings.crypto_raise_pending, "{fmt:?}");

            // A file from a build that did not know the field.
            let mut json = serde_json::to_value(&doc).unwrap();
            json["settings"]
                .as_object_mut()
                .unwrap()
                .remove("crypto_raise_pending")
                .expect("the field is serialized");
            let old = encode_as(&json, fmt);
            let older = decode(&old, fmt).unwrap();
            assert!(!older.settings.crypto_raise_pending, "{fmt:?}");
        }
    }

    /// A raw JSON document as the payload bytes of a format that carries field names.
    fn encode_as(payload: &impl serde::Serialize, fmt: SnapshotFormat) -> Vec<u8> {
        match fmt {
            SnapshotFormat::Pack => rmp_serde::to_vec_named(payload).expect("a packed payload"),
            _ => serde_json::to_vec(payload).expect("a json payload"),
        }
    }

    // -- the reader table (D2) -----------------------------------------------

    /// The payload bytes of a document of that `version`, as the format holds
    /// it: JSON and MessagePack carry field names, so the live document with
    /// another `version` stands in for an old one (the table looks at the
    /// version and the container, not at the rest).
    fn payload_of_version(version: u32, fmt: SnapshotFormat) -> Vec<u8> {
        let mut json: Json = serde_json::to_value(sample_doc()).unwrap();
        json["version"] = Json::from(version);
        match fmt {
            SnapshotFormat::Json => serde_json::to_vec(&json).unwrap(),
            SnapshotFormat::Pack => rmp_serde::to_vec_named(&json).unwrap(),
        }
    }

    /// Vaults written before the bank notifications were cut still carry their
    /// four fields; reading ignores them in both formats.
    #[test]
    fn retired_bank_fields_are_ignored_on_read() {
        let mut json: Json = serde_json::to_value(sample_doc()).unwrap();
        json["bank_inbox"] = serde_json::json!([]);
        json["bank_push"] = serde_json::json!({ "banks": ["demo"], "review_notice": true });
        json["bank_cards"] =
            serde_json::json!([{ "bank": "demo", "mask": "1111", "store_id": "s" }]);
        json["bank_sources"] = serde_json::json!([{ "id": "app", "name": "App", "rules": [] }]);
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let bytes = match fmt {
                SnapshotFormat::Json => serde_json::to_vec(&json).unwrap(),
                SnapshotFormat::Pack => rmp_serde::to_vec_named(&json).unwrap(),
            };
            assert!(decode(&bytes, fmt).is_ok());
        }
    }

    /// A derived reading and an operation's own formula survive both formats; the files
    /// of before them read with the defaults (a typed reading, no formula).
    #[test]
    fn a_derived_reading_and_an_operation_formula_round_trip() {
        let mut doc = sample_doc();
        doc.meter_readings.push(kopek_model::MeterReading {
            id: "reading".into(),
            item_id: "water".into(),
            value: Amount::parse("1113.33").unwrap(),
            period: "2026-10".into(),
            recorded_at: "2026-10-31T00:00:00Z".into(),
            day: Some(31),
            zone: None,
            restart: false,
            source: kopek_model::ReadingSource::FromSum,
        });
        doc.transactions[0].meta_mut().utility_formula = Some("used * tariff + 50".into());
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let back = decode(&encode(&doc, fmt).unwrap(), fmt).unwrap();
            assert_eq!(back.meter_readings, doc.meter_readings, "{fmt:?}");
            assert_eq!(
                back.transactions[0].meta().utility_formula.as_deref(),
                Some("used * tariff + 50"),
                "{fmt:?}"
            );
        }
    }

    #[test]
    fn files_without_the_derived_fields_read_with_their_defaults() {
        let mut doc = sample_doc();
        doc.meter_readings.push(kopek_model::MeterReading {
            id: "reading".into(),
            item_id: "water".into(),
            value: Amount::parse("10").unwrap(),
            period: "2026-10".into(),
            recorded_at: "2026-10-31T00:00:00Z".into(),
            day: None,
            zone: None,
            restart: false,
            source: kopek_model::ReadingSource::Typed,
        });
        let mut json: Json = serde_json::to_value(&doc).unwrap();
        assert!(json["meter_readings"][0].get("source").is_none());
        assert!(
            json["transactions"][0]["data"]["meta"]
                .get("utility_formula")
                .is_none()
        );
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let bytes = match fmt {
                SnapshotFormat::Json => serde_json::to_vec(&json).unwrap(),
                SnapshotFormat::Pack => rmp_serde::to_vec_named(&json).unwrap(),
            };
            let back = decode(&bytes, fmt).unwrap();
            assert_eq!(
                back.meter_readings[0].source,
                kopek_model::ReadingSource::Typed
            );
            assert_eq!(back.transactions[0].meta().utility_formula, None);
        }
        json["meter_readings"][0]["source"] = Json::from("from_sum");
        let back = decode(&serde_json::to_vec(&json).unwrap(), SnapshotFormat::Json).unwrap();
        assert_eq!(
            back.meter_readings[0].source,
            kopek_model::ReadingSource::FromSum
        );
    }

    /// The payload of the committed v4 fixture of that format, as it is inside
    /// its container 1.
    fn v4_payload(fmt: SnapshotFormat) -> Vec<u8> {
        let (_, _, bytes) = V4_FIXTURES.iter().find(|(_, own, _)| *own == fmt).unwrap();
        let (plaintext, read) = crypto::open_bytes(bytes, V4_PASSWORD.as_bytes()).unwrap();
        assert_eq!(read, fmt);
        plaintext
    }

    fn assert_refused_as_legacy(err: Error, format_text: &str) {
        let Error::LegacyVault(message) = &err else {
            panic!("expected LegacyVault, got {err:?}");
        };
        assert_eq!(err.code(), "UNSUPPORTED");
        assert!(message.contains(format_text), "{message}");
        assert!(message.contains("no longer reads"), "{message}");
        assert!(message.contains(LAST_LEGACY_BUILD), "{message}");
    }

    /// Every row of the table of D2, one by one.
    #[test]
    fn the_reader_table_holds_row_by_row() {
        let json = SnapshotFormat::Json;
        let new_container = kopek_crypto::VAULT_CONTAINER_VERSION;
        let old_container = kopek_crypto::VAULT_LEGACY_CONTAINER_VERSION;
        assert_eq!((old_container, new_container), (1, 2));

        // Container 2, payload 2: the current format, nothing to convert.
        let current = decode_in_container(2, &payload_of_version(2, json), json).unwrap();
        assert_eq!(current.from_version, 2);
        assert_eq!(current.doc.version, VAULT_FORMAT_VERSION);
        assert!(current.carry.is_none());

        // Container 2, payload 1 (Json or Pack): the frozen v1 step, no carry.
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let moved = decode_in_container(2, &payload_of_version(1, fmt), fmt).unwrap();
            assert_eq!(moved.from_version, 1, "{fmt:?}");
            assert_eq!(moved.doc.version, VAULT_FORMAT_VERSION, "{fmt:?}");
            assert!(moved.carry.is_none(), "{fmt:?}");
        }

        // Container 1, payload 4 (Json or Pack): the transition.
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let moved = decode_in_container(1, &v4_payload(fmt), fmt).unwrap();
            assert_eq!(moved.from_version, 4, "{fmt:?}");
            assert_eq!(moved.doc.version, VAULT_FORMAT_VERSION, "{fmt:?}");
            assert!(moved.carry.is_some(), "{fmt:?}");
        }

        // Container 1, payload 1, 2, 3 (Json or Pack): refused as legacy.
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            for version in 1..=3 {
                let err =
                    decode_in_container(1, &payload_of_version(version, fmt), fmt).unwrap_err();
                assert_refused_as_legacy(err, &format!("format {version}"));
            }
        }

        // Container 2 with anything but payload 1 or 2 (3 is what a build of payload 2
        // answers to the next bump, as a payload 1 build answers to 2), container 1 with
        // 5 or more or 0, any other container: Unsupported.
        for (container, version) in [
            (2, 0),
            (2, 3),
            (2, 4),
            (2, 5),
            (1, 0),
            (1, 5),
            (1, 99),
            (0, 1),
            (3, 1),
            (3, 4),
            (99, 1),
        ] {
            let err = decode_in_container(container, &payload_of_version(version, json), json)
                .unwrap_err();
            assert!(
                matches!(err, Error::Unsupported),
                "container {container}, payload {version}: {err:?}"
            );
        }
    }

    #[test]
    fn an_old_v2_and_v3_payload_is_refused() {
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            for version in [2, 3] {
                let err =
                    decode_in_container(1, &payload_of_version(version, fmt), fmt).unwrap_err();
                assert_refused_as_legacy(err, &format!("format {version}"));
            }
        }
    }

    /// A vault file of container 1 holding an old payload: opening it names the
    /// problem and leaves the file as it was.
    #[test]
    fn an_old_vault_file_is_refused_on_open_and_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        for (version, fmt) in [
            (1, SnapshotFormat::Json),
            (2, SnapshotFormat::Pack),
            (3, SnapshotFormat::Json),
        ] {
            let path = dir.path().join(format!("v{version}-{fmt:?}.wallet"));
            let header = old_build_header(1, fmt);
            let file = crypto::seal(&header, b"pw", &payload_of_version(version, fmt)).unwrap();
            std::fs::write(&path, &file).unwrap();

            let err = VaultFile::open(&path, "pw").unwrap_err();
            assert!(matches!(err, Error::LegacyVault(_)), "{err:?}");
            assert_eq!(std::fs::read(&path).unwrap(), file);
        }
    }

    /// An old positional-binary file (payload_fmt 1) is refused as legacy and
    /// left alone, whatever the container.
    #[test]
    fn a_file_in_the_old_binary_encoding_is_refused_on_open() {
        let dir = tempfile::tempdir().unwrap();
        for container in [1, 2] {
            let path = dir.path().join(format!("c{container}.wallet"));
            let mut header = old_build_header(container, SnapshotFormat::Json);
            header.payload_fmt = crypto::header::VaultHeader::FMT_BIN;
            let file = crypto::seal(&header, b"pw", b"whatever").unwrap();
            std::fs::write(&path, &file).unwrap();

            let err = VaultFile::open(&path, "pw").unwrap_err();
            assert_refused_as_legacy(err, "positional binary");
            assert_eq!(std::fs::read(&path).unwrap(), file);
        }
    }

    /// A file written now is container 2, payload 2, in both formats.
    #[test]
    fn a_new_file_is_container_2_payload_2() {
        let dir = tempfile::tempdir().unwrap();
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let path = dir.path().join(format!("{fmt:?}.wallet"));
            VaultFile::create(&path, "pw").unwrap();
            VaultFile::save(&path, "pw", &sample_doc(), fmt).unwrap();
            let bytes = std::fs::read(&path).unwrap();
            let (header, _) = crypto::parse_file(&bytes).unwrap();
            assert_eq!(header.version, 2);
            let (decoded, _) = VaultFile::open_versioned(&path, "pw").unwrap();
            assert_eq!(decoded.from_version, 2);
            assert_eq!(decoded.doc.version, 2);
            assert!(decoded.carry.is_none());
        }
        let plain = dir.path().join("plain.wallet");
        let doc = sample_doc();
        let file = crypto::seal_plain(
            SnapshotFormat::Json,
            &encode(&doc, SnapshotFormat::Json).unwrap(),
        );
        std::fs::write(&plain, file).unwrap();
        let (header, _) = crypto::parse_file(&std::fs::read(&plain).unwrap()).unwrap();
        assert_eq!(header.version, 2);
    }

    /// A version-1 file from before the schema break says so, instead of
    /// reporting a parse error (plan §4.10).
    #[test]
    fn an_old_vault_is_reported_as_incompatible() {
        let mut json: Json = serde_json::to_value(sample_doc()).unwrap();
        json["transactions"] = serde_json::json!([{
            "income": {
                "meta": { "id": "x", "timestamp": "2026-01-01T00:00:00Z", "comment": "", "categories": [] },
                "store_id": "s", "asset": { "symbol": "USD", "name": "", "coingecko_id": null, "chain": null, "contract": null, "quote": "USD" },
                "amount": "1", "source": "salary", "price": {}
            }
        }]);
        let err = decode(&serde_json::to_vec(&json).unwrap(), SnapshotFormat::Json).unwrap_err();
        assert!(matches!(err, Error::IncompatibleVault(_)), "got {err:?}");
        assert_eq!(err.code(), "INCOMPATIBLE_VAULT");
    }

    #[test]
    fn corrupt_payload_is_an_error_not_a_panic() {
        let junk = vec![0xffu8; 32];
        assert!(decode(b"{not json", SnapshotFormat::Json).is_err());
        assert!(decode(&junk, SnapshotFormat::Pack).is_err());
    }

    /// The vault password now also guards an exchange secret, so the secret must
    /// never be reachable through logging or debugging output.
    #[test]
    fn exchange_keys_debug_redacts_the_secret() {
        let keys = ExchangeKeys {
            store_id: "store-1".into(),
            api_key: "abcdef123456".into(),
            api_secret: "s3cr3t".into(),
            spot_store_id: None,
            futures_store_id: None,
        };
        let shown = format!("{keys:?}");
        assert!(!shown.contains("s3cr3t"), "secret leaked: {shown}");
        assert!(shown.contains("<redacted>"), "{shown}");
        assert_eq!(keys.hint(), "abcd…3456");

        // Nor through the enclosing document.
        let doc = VaultDoc {
            exchanges: Exchanges { bybit: vec![keys] },
            ..Default::default()
        };
        assert!(!format!("{doc:?}").contains("s3cr3t"));
    }

    /// `hint()` must stay non-reversible even for very short keys.
    #[test]
    fn exchange_key_hint_never_reveals_short_keys() {
        assert_eq!(
            ExchangeKeys {
                store_id: "s".into(),
                api_key: "abcd".into(),
                api_secret: "x".into(),
                spot_store_id: None,
                futures_store_id: None,
            }
            .hint(),
            "****"
        );
    }

    // -- files of every version ---------------------------------------------

    /// The header as builds before the crypto level wrote it, field by field:
    /// nothing here follows the current constants. `container` is the container
    /// version written into it.
    fn old_build_header(container: u32, fmt: SnapshotFormat) -> crypto::header::VaultHeader {
        crypto::header::VaultHeader {
            version: container,
            kdf_id: 0,
            kdf_mem_kib: 64 * 1024,
            kdf_iters: 3,
            kdf_par: 1,
            salt: [0x11; crypto::SALT_LEN],
            nonce: [0x22; crypto::NONCE_LEN],
            payload_fmt: fmt.as_u8(),
        }
    }

    // -- the committed v1 fixtures (payload 2, keys-in-vault) ----------------

    /// The password of the v1 fixtures (`vault_facade_tests/v1_fixtures_gen.rs` wrote them).
    const V1_PASSWORD: &str = "v1-fixture-password";

    const V1_FIXTURES: [(&str, SnapshotFormat, &[u8]); 2] = [
        (
            "v1.json.wallet",
            SnapshotFormat::Json,
            include_bytes!("fixtures/v1.json.wallet"),
        ),
        (
            "v1.pack.wallet",
            SnapshotFormat::Pack,
            include_bytes!("fixtures/v1.pack.wallet"),
        ),
    ];

    fn v1_expected() -> Json {
        serde_json::from_str(include_str!("fixtures/v1.expected.json")).unwrap()
    }

    fn open_v1_fixture(name: &str, bytes: &[u8]) -> (Decoded, SnapshotFormat) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(name);
        std::fs::write(&path, bytes).unwrap();
        VaultFile::open_versioned(&path, V1_PASSWORD).unwrap()
    }

    /// A payload 1 file of the last build before the bump opens in JSON and
    /// MessagePack, keeps every field it had (the legacy keys in `exchanges`
    /// too) and gains the two key collections, empty.
    #[test]
    fn v1_fixture_opens_in_both_formats_and_equals_the_expected_document() {
        let expected = v1_expected();
        assert_eq!(expected["version"], 1);
        assert!(expected.get("crypto_exchange_keys").is_none());
        for (name, fmt, bytes) in V1_FIXTURES {
            let (header, _) = crypto::parse_file(bytes).unwrap();
            assert_eq!(
                header.version,
                kopek_crypto::VAULT_CONTAINER_VERSION,
                "{name}"
            );
            let (decoded, read) = open_v1_fixture(name, bytes);
            assert_eq!(read, fmt, "{name}");
            assert_eq!(decoded.from_version, 1, "{name}");
            assert!(decoded.carry.is_none(), "{name}");
            let converted = serde_json::to_value(&decoded.doc).unwrap();
            assert_eq!(converted["version"], VAULT_FORMAT_VERSION, "{name}");
            for (field, value) in expected.as_object().unwrap() {
                if field == "version" {
                    continue;
                }
                assert_eq!(&converted[field], value, "{name}: {field}");
            }
            let added: Vec<&String> = converted
                .as_object()
                .unwrap()
                .keys()
                .filter(|field| expected.get(field.as_str()).is_none())
                .collect();
            assert_eq!(added, ["crypto_exchange_keys", "crypto_networks"], "{name}");
            assert_eq!(converted["crypto_exchange_keys"], serde_json::json!([]));
            assert_eq!(converted["crypto_networks"], serde_json::json!([]));
            assert_eq!(
                decoded.doc.exchanges.bybit[0].api_secret, "test-secret-not-real",
                "{name}"
            );
        }
    }

    #[test]
    fn v1_fixtures_hold_the_same_document_and_fill_every_collection() {
        let [(json_name, _, json_bytes), (pack_name, _, pack_bytes)] = V1_FIXTURES;
        let (from_json, _) = open_v1_fixture(json_name, json_bytes);
        let (from_pack, _) = open_v1_fixture(pack_name, pack_bytes);
        assert_eq!(from_json.doc, from_pack.doc);
        // The converted document round trips at the current version in both formats.
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let again = decode_versioned(&encode(&from_json.doc, fmt).unwrap(), fmt).unwrap();
            assert_eq!(again.from_version, VAULT_FORMAT_VERSION, "{fmt:?}");
            assert_eq!(again.doc, from_json.doc, "{fmt:?}");
        }
        // The fixture is not a thin document: the collections of the model have records in it.
        let expected = v1_expected();
        for field in [
            "stores",
            "transactions",
            "crypto_accounts",
            "crypto_events",
            "budgets",
        ] {
            assert!(
                expected[field]
                    .as_array()
                    .is_some_and(|items| !items.is_empty()),
                "{field}"
            );
        }
    }

    #[test]
    fn v1_fixture_is_refused_with_another_password() {
        for (name, _, bytes) in V1_FIXTURES {
            let dir = tempfile::tempdir().unwrap();
            let path = dir.path().join(name);
            std::fs::write(&path, bytes).unwrap();
            assert!(matches!(
                VaultFile::open(&path, "wrong"),
                Err(Error::Secret)
            ));
        }
    }

    /// A payload 1 document that does not fit the frozen schema says so.
    #[test]
    fn a_v1_payload_that_does_not_fit_is_incompatible() {
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let mut json: Json = serde_json::to_value(sample_doc()).unwrap();
            json["version"] = Json::from(1);
            json["stores"] = Json::from("not a list");
            let err = decode(&encode_as(&json, fmt), fmt).unwrap_err();
            assert!(
                matches!(err, Error::IncompatibleVault(_)),
                "{fmt:?}: {err:?}"
            );
        }
    }

    /// The key records round trip in both formats, and a payload 2 document
    /// written without them (they are `serde(default)`) still reads.
    #[test]
    fn the_key_collections_round_trip_in_both_formats() {
        let mut doc = sample_doc();
        doc.crypto_exchange_keys = vec![kopek_model::StoredExchangeKey {
            store_id: "bybit".into(),
            api_key: "TESTKEY0123456789".into(),
            api_secret: "test-secret-not-real".into(),
            spot_store_id: Some("spot".into()),
            futures_store_id: None,
            verified: true,
        }];
        doc.crypto_networks = vec![kopek_model::NetworkEndpoints {
            chain: kopek_model::Chain::Ethereum,
            rpc: Some("https://node.invalid/key".into()),
            blockscout: None,
            explorer: None,
            blockscout_key: Some(kopek_model::BlockscoutKey::parse("scout-key").unwrap()),
        }];
        for fmt in [SnapshotFormat::Json, SnapshotFormat::Pack] {
            let out = decode(&encode(&doc, fmt).unwrap(), fmt).unwrap();
            assert_eq!(out, doc, "{fmt:?}");

            let mut json = serde_json::to_value(&doc).unwrap();
            let fields = json.as_object_mut().unwrap();
            fields.remove("crypto_exchange_keys").expect("serialized");
            fields.remove("crypto_networks").expect("serialized");
            let without = decode(&encode_as(&json, fmt), fmt).unwrap();
            assert!(without.crypto_exchange_keys.is_empty(), "{fmt:?}");
            assert!(without.crypto_networks.is_empty(), "{fmt:?}");
        }
    }

    /// A readable export carries no key, no secret, no endpoint and no Blockscout key.
    #[test]
    fn export_json_carries_no_credential() {
        const SENTINEL: &str = "SENTINEL-do-not-leak-7f3a";
        let mut doc = sample_doc();
        doc.exchanges = Exchanges {
            bybit: vec![ExchangeKeys {
                store_id: "bybit".into(),
                api_key: format!("{SENTINEL}-legacy-key"),
                api_secret: format!("{SENTINEL}-legacy-secret"),
                spot_store_id: None,
                futures_store_id: None,
            }],
        };
        doc.crypto_exchange_keys = vec![kopek_model::StoredExchangeKey {
            store_id: "bybit".into(),
            api_key: format!("{SENTINEL}-key"),
            api_secret: format!("{SENTINEL}-secret"),
            spot_store_id: None,
            futures_store_id: None,
            verified: true,
        }];
        doc.attachment_keys = vec![kopek_model::AttachmentKey {
            id: "att1".into(),
            key: format!("{SENTINEL}-attachment"),
        }];
        doc.crypto_networks = vec![kopek_model::NetworkEndpoints {
            chain: kopek_model::Chain::Ethereum,
            rpc: Some(format!("https://node.invalid/{SENTINEL}")),
            blockscout: Some(format!("https://scout.invalid/{SENTINEL}")),
            explorer: Some(format!("https://explorer.invalid/{SENTINEL}")),
            blockscout_key: Some(kopek_model::BlockscoutKey::parse(SENTINEL).unwrap()),
        }];
        let export = VaultFile::export_json(&doc).unwrap();
        assert!(!export.contains(SENTINEL));
        for name in EXPORT_HIDDEN {
            assert!(!export.contains(&format!("\"{name}\"")), "{name}");
        }
        // The plain encoding does carry them: the export is what strips.
        let stored = String::from_utf8(encode(&doc, SnapshotFormat::Json).unwrap()).unwrap();
        assert!(stored.contains(SENTINEL));
        assert!(!format!("{doc:?}").contains(SENTINEL));
    }

    // -- the committed v4 fixtures (vault reset) -----------------------------

    use super::fixtures_v4::{V4_PASSWORD, V4_VERSION};

    const V4_FIXTURES: [(&str, SnapshotFormat, &[u8]); 2] = [
        (
            "v4.json.wallet",
            SnapshotFormat::Json,
            include_bytes!("fixtures/v4.json.wallet"),
        ),
        (
            "v4.pack.wallet",
            SnapshotFormat::Pack,
            include_bytes!("fixtures/v4.pack.wallet"),
        ),
    ];

    /// The document the fixtures hold, as written by the generator.
    fn v4_expected() -> Json {
        serde_json::from_str(include_str!("fixtures/v4.expected.json")).unwrap()
    }

    /// Opens the committed fixture with the password written in the generator.
    fn open_v4_fixture(name: &str, bytes: &[u8]) -> (Decoded, SnapshotFormat) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(name);
        std::fs::write(&path, bytes).unwrap();
        VaultFile::open_versioned(&path, V4_PASSWORD).unwrap()
    }

    #[test]
    fn v4_fixture_opens_in_both_formats_and_equals_the_expected_document() {
        let expected = v4_expected();
        for (name, fmt, bytes) in V4_FIXTURES {
            let (decoded, read) = open_v4_fixture(name, bytes);
            assert_eq!(read, fmt, "{name}");
            assert_eq!(decoded.from_version, V4_VERSION, "{name}");
            assert!(decoded.carry.is_some(), "{name}");
            // The transition renumbers the document; its content is the fixture's.
            let mut transitioned = serde_json::to_value(&decoded.doc).unwrap();
            assert_eq!(transitioned["version"], VAULT_FORMAT_VERSION);
            transitioned["version"] = expected["version"].clone();
            // The graphs are brought to the live version by the transition, so the fields
            // that hold them differ by design.
            let graph_fields = ["workflows", "workflow_waits", "workflow_queue"];
            // The reset drops some settings fields (`legacy_v4::dropped`): compare without them.
            assert_eq!(
                legacy_v4::dropped::without_dropped(transitioned.clone())["settings"],
                legacy_v4::dropped::without_dropped(expected.clone())["settings"],
                "{name}: settings"
            );
            for (field, value) in expected.as_object().unwrap() {
                if graph_fields.contains(&field.as_str()) || field == "settings" {
                    continue;
                }
                assert_eq!(&transitioned[field], value, "{name}: {field}");
            }
        }
    }

    /// Every key an op-period field would write; none may appear in a record of the old fixture.
    const OP_PERIOD_KEYS: [&str; 7] = [
        "period",
        "spread",
        "parts",
        "distribution",
        "income_ref",
        "operation_template_id",
        "period_rule",
    ];

    fn keys_found(value: &Json, found: &mut Vec<String>) {
        match value {
            Json::Object(entries) => {
                for (key, inner) in entries {
                    if OP_PERIOD_KEYS.contains(&key.as_str()) {
                        found.push(key.clone());
                    }
                    keys_found(inner, found);
                }
            }
            Json::Array(items) => items.iter().for_each(|item| keys_found(item, found)),
            _ => {}
        }
    }

    /// M2: the old fixture opens in JSON and MessagePack with equal data, and re-saving it
    /// writes no op-period key for old records.
    #[test]
    fn m2_old_fixture_opens_equal_and_writes_no_new_key() {
        let [(json_name, _, json_bytes), (pack_name, _, pack_bytes)] = V4_FIXTURES;
        let (from_json, _) = open_v4_fixture(json_name, json_bytes);
        let (from_pack, _) = open_v4_fixture(pack_name, pack_bytes);
        assert_eq!(from_json.doc, from_pack.doc);
        assert!(from_json.doc.operation_templates.is_empty());
        let written = serde_json::to_value(&from_json.doc).unwrap();
        // Records that gain fields: operations, categories, automations (budgets have their own `period`).
        let mut found = Vec::new();
        for collection in ["transactions", "categories", "workflows"] {
            keys_found(&written[collection], &mut found);
        }
        assert!(
            found.is_empty(),
            "new keys written for old records: {found:?}"
        );
        let packed = rmp_serde::to_vec_named(&from_pack.doc).unwrap();
        let reread: kopek_model::VaultDoc = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(reread, from_pack.doc);
    }

    #[test]
    fn v4_fixture_is_refused_with_another_password() {
        for (name, _, bytes) in V4_FIXTURES {
            let dir = tempfile::tempdir().unwrap();
            let path = dir.path().join(name);
            std::fs::write(&path, bytes).unwrap();
            assert!(matches!(
                VaultFile::open(&path, "wrong"),
                Err(Error::Secret)
            ));
        }
    }

    #[test]
    fn v4_fixture_fills_every_collection() {
        let doc = v4_expected();
        let fields = doc.as_object().unwrap();
        // Added after the fixture was sealed (op-period T1, redesign ADR 06, ADR 07): the old file has none, by design.
        let added_later = [
            "operation_templates",
            "expected",
            "documents",
            "document_templates",
            "document_settings",
            "tax_exports",
            // vault-cli E6: agents' changes, this device's own.
            "agent_changes",
            // vault-cli E11: agents' reads and refused calls, this device's own.
            "agent_calls",
            // vault-cli E4: agents paired on this device and the switch.
            "agents",
            "agent_access",
            "products",
        ];
        for (field, value) in fields {
            if added_later.contains(&field.as_str()) {
                continue;
            }
            let empty = match value {
                Json::Array(items) => items.is_empty(),
                Json::Object(entries) => entries.is_empty(),
                Json::Null => true,
                _ => false,
            };
            assert!(!empty, "the fixture leaves `{field}` empty");
        }
        for (field, value) in fields["sync"].as_object().unwrap() {
            let must_be_filled = [
                "stamps",
                "tombstones",
                "tombstones_seen",
                "peers",
                "batches",
            ];
            assert!(
                !must_be_filled.contains(&field.as_str())
                    || !value.as_object().map_or_else(
                        || value.as_array().is_some_and(Vec::is_empty),
                        |entries| entries.is_empty()
                    ),
                "the fixture's sync leaves `{field}` empty"
            );
        }
    }

    #[test]
    fn v4_fixture_carries_what_the_reset_has_to_transition() {
        let doc = v4_expected();
        assert_eq!(doc["settings"]["crypto"], true);
        assert!(!doc["pending_imports"].as_array().unwrap().is_empty());
        assert!(!doc["sync"]["tombstones"].as_object().unwrap().is_empty());
        let graph: Json =
            serde_json::from_str(doc["workflows"][0]["graph"].as_str().unwrap()).unwrap();
        assert_eq!(graph["version"], 2);
        let (decoded, _) = open_v4_fixture(V4_FIXTURES[0].0, V4_FIXTURES[0].2);
        assert!(decoded.carry.is_some(), "a v4 file hands on a carry");
        let bybit = &decoded.doc.exchanges.bybit;
        assert!(!bybit.is_empty());
        assert!(bybit.iter().all(|key| !key.api_secret.is_empty()));
    }
}
