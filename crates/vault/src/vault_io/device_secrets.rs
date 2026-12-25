//! The legacy device secrets file, `<vault>.secrets` (exchange API keys,
//! network endpoints), read only. The keys are records of the vault document
//! now; this module opens an old file for the one-time migration
//! (`Session::migrate_device_secrets`) and removes it. Nothing writes it.
//!
//! - The key is derived from the open vault's key with HKDF-SHA256 and its own
//!   `info`, so the vault key itself is never reused for a second file.
//! - The cipher is the vault's one (XChaCha20-Poly1305); the file header is
//!   the AAD, so a swapped header byte does not open.
//! - The file was never part of the vault bytes, so the mirror, sync,
//!   transfers and backups did not carry it.
//! - Any failure to open (wrong key, a changed byte, a cut file) is
//!   [`Error::Secret`], never a panic.
//!
//! An older app re-sealed the file in two steps (`<vault>.secrets.next`); a
//! load settles a crash left in between: the file opens → `.next` is stale
//! and removed; it does not open but `.next` does → `.next` is promoted.

use std::path::{Path, PathBuf};

use zeroize::Zeroizing;

use super::local::read_all;
use kopek_base::{Error, Result};
use kopek_crypto::{KEY_LEN, SealKey, open_blob, seal_blob};
pub use kopek_model::{BlockscoutKey, DeviceKey, DeviceSecrets, NetworkEndpoints};

const MAGIC: &[u8; 8] = b"MWTDSEC\0";
const VERSION: u8 = 1;
const HEADER_LEN: usize = MAGIC.len() + 1;
const INFO: &[u8] = b"mwt device secrets v1";

/// `<vault>.secrets`.
pub fn secrets_path(vault: &Path) -> PathBuf {
    suffixed(vault, ".secrets")
}

fn staged_path(vault: &Path) -> PathBuf {
    suffixed(vault, ".secrets.next")
}

fn suffixed(vault: &Path, suffix: &str) -> PathBuf {
    let mut name = vault.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

fn file_key(key: &SealKey) -> Zeroizing<[u8; KEY_LEN]> {
    key.derive_subkey(INFO)
}

fn header() -> [u8; HEADER_LEN] {
    let mut out = [0u8; HEADER_LEN];
    out[..MAGIC.len()].copy_from_slice(MAGIC);
    out[MAGIC.len()] = VERSION;
    out
}

/// Seal the secrets under the file key of `key`.
pub fn seal(key: &SealKey, secrets: &DeviceSecrets) -> Result<Vec<u8>> {
    let plain = Zeroizing::new(
        serde_json::to_vec(secrets).map_err(|err| Error::Serialize(err.to_string()))?,
    );
    let head = header();
    let sealed = seal_blob(&file_key(key), &head, &plain)?;
    let mut out = Vec::with_capacity(HEADER_LEN + sealed.len());
    out.extend_from_slice(&head);
    out.extend_from_slice(&sealed);
    Ok(out)
}

/// Open what [`seal`] wrote. Anything else is [`Error::Secret`].
pub fn open(key: &SealKey, bytes: &[u8]) -> Result<DeviceSecrets> {
    let head = header();
    let body = bytes.strip_prefix(&head[..]).ok_or(Error::Secret)?;
    let plain = Zeroizing::new(open_blob(&file_key(key), &head, body).map_err(|_| Error::Secret)?);
    serde_json::from_slice(&plain).map_err(|_| Error::Secret)
}

fn read_sealed(path: &Path, key: &SealKey) -> Result<DeviceSecrets> {
    let bytes = Zeroizing::new(read_all(path)?);
    open(key, &bytes)
}

/// The secrets of the vault at `vault`, or none when there is no file.
/// Settles an interrupted rekey of an older app (see the module docs).
pub fn load(vault: &Path, key: &SealKey) -> Result<DeviceSecrets> {
    let main = secrets_path(vault);
    let staged = staged_path(vault);
    if main.exists() {
        match read_sealed(&main, key) {
            Ok(secrets) => {
                if staged.exists() {
                    let _ = std::fs::remove_file(&staged);
                }
                return Ok(secrets);
            }
            Err(err) if !staged.exists() => return Err(err),
            Err(_) => {}
        }
    }
    if staged.exists() {
        let secrets = read_sealed(&staged, key)?;
        std::fs::rename(&staged, &main)?;
        return Ok(secrets);
    }
    Ok(DeviceSecrets::default())
}

/// Write a legacy file, for tests that need one to migrate (nothing in the
/// app writes it any more).
#[cfg(any(test, feature = "testing"))]
pub fn write_for_tests(vault: &Path, key: &SealKey, secrets: &DeviceSecrets) -> Result<()> {
    super::local::atomic_write(&secrets_path(vault), &seal(key, secrets)?)
}

/// Remove the secrets file and a staged one.
pub fn remove(vault: &Path) -> Result<()> {
    for path in [secrets_path(vault), staged_path(vault)] {
        match std::fs::remove_file(&path) {
            Ok(()) => {}
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
            Err(err) => return Err(err.into()),
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault_io::local::atomic_write;
    use kopek_crypto::kdf_profile::KdfParams;
    use kopek_model::Chain;
    use kopek_model::ExchangeKeys;

    fn level3_key(password: &str) -> SealKey {
        SealKey::fresh_with(password.as_bytes(), KdfParams::hardened(64 * 1024, 3, 1)).expect("key")
    }

    fn sample() -> DeviceSecrets {
        DeviceSecrets {
            bybit: vec![DeviceKey {
                keys: ExchangeKeys {
                    store_id: "s1".into(),
                    api_key: "KEYKEYKEYKEY".into(),
                    api_secret: "SECRETSECRET".into(),
                    spot_store_id: None,
                    futures_store_id: Some("s2".into()),
                },
                verified: true,
            }],
            crypto_networks: Vec::new(),
        }
    }

    #[test]
    fn the_file_key_differs_from_the_vault_key() {
        let key = level3_key("pw");
        // The vault key, derived again from what built `key`.
        let vault_key = kopek_crypto::derive_key(b"pw", key.salt(), &key.kdf()).expect("vault key");
        assert_ne!(*file_key(&key), vault_key);
    }

    #[test]
    fn secrets_round_trip_through_the_file() {
        let dir = tempfile::tempdir().expect("dir");
        let vault = dir.path().join("v.wallet");
        let key = level3_key("pw");
        write_for_tests(&vault, &key, &sample()).expect("save");
        assert!(secrets_path(&vault).exists());
        let raw = std::fs::read(secrets_path(&vault)).expect("raw");
        assert!(!raw.windows(6).any(|win| win == b"SECRET"));
        assert_eq!(load(&vault, &key).expect("load"), sample());
    }

    #[test]
    fn no_file_is_no_secrets_and_remove_takes_the_file_and_a_staged_one() {
        let dir = tempfile::tempdir().expect("dir");
        let vault = dir.path().join("v.wallet");
        let key = level3_key("pw");
        assert!(load(&vault, &key).expect("load").is_empty());
        write_for_tests(&vault, &key, &sample()).expect("save");
        std::fs::write(staged_path(&vault), b"x").expect("staged");
        remove(&vault).expect("remove");
        assert!(!secrets_path(&vault).exists());
        assert!(!staged_path(&vault).exists());
        remove(&vault).expect("nothing to remove is fine");
    }

    #[test]
    fn a_wrong_key_or_a_changed_file_is_a_secret_error() {
        let dir = tempfile::tempdir().expect("dir");
        let vault = dir.path().join("v.wallet");
        let key = level3_key("pw");
        write_for_tests(&vault, &key, &sample()).expect("save");
        let good = std::fs::read(secrets_path(&vault)).expect("raw");

        assert!(matches!(
            load(&vault, &level3_key("other")),
            Err(Error::Secret)
        ));

        let cases: Vec<Vec<u8>> = vec![
            {
                let mut bytes = good.clone();
                let last = bytes.len() - 1;
                bytes[last] ^= 1;
                bytes
            },
            {
                let mut bytes = good.clone();
                bytes[HEADER_LEN - 1] ^= 1;
                bytes
            },
            {
                let mut bytes = good.clone();
                bytes[0] = b'X';
                bytes
            },
            good[..good.len() / 2].to_vec(),
            good[..HEADER_LEN + 3].to_vec(),
            Vec::new(),
        ];
        for bytes in cases {
            std::fs::write(secrets_path(&vault), &bytes).expect("tamper");
            assert!(matches!(load(&vault, &key), Err(Error::Secret)));
        }
    }

    #[test]
    fn the_blockscout_key_lives_only_in_the_sealed_file_and_never_prints() {
        // Built at run time: no key-shaped literal sits in the source.
        let key_text = ["blk", "-", "0123456789abcdef"].concat();
        let dir = tempfile::tempdir().expect("dir");
        let vault = dir.path().join("v.wallet");
        let key = level3_key("pw");
        let mut secrets = DeviceSecrets::default();
        secrets.crypto_networks.push(NetworkEndpoints {
            chain: Chain::Base,
            rpc: Some("https://node.example.org".into()),
            blockscout: None,
            explorer: None,
            blockscout_key: Some(BlockscoutKey::parse(&key_text).expect("key")),
        });
        write_for_tests(&vault, &key, &secrets).expect("save");
        let raw = std::fs::read(secrets_path(&vault)).expect("raw");
        assert!(
            !raw.windows(key_text.len())
                .any(|win| win == key_text.as_bytes())
        );
        assert!(!raw.windows(11).any(|win| win == b"node.example"));
        assert_eq!(load(&vault, &key).expect("load"), secrets);
        assert!(!format!("{secrets:?}").contains(&key_text));
        assert!(!format!("{:?}", secrets.crypto_networks[0]).contains(&key_text));
    }

    #[test]
    fn a_key_a_header_cannot_carry_is_refused_without_echo() {
        for bad in ["", "   ", "has space", "tab\there", "line\nbreak", "ключ"] {
            let err = BlockscoutKey::parse(bad).expect_err(bad);
            assert!(!err.to_string().contains("ключ"));
        }
        assert!(BlockscoutKey::parse(&"a".repeat(257)).is_err());
        assert!(BlockscoutKey::parse(" proapi_abc ").is_ok());
    }

    fn stage_for_tests(vault: &Path, new: &SealKey) {
        atomic_write(&staged_path(vault), &seal(new, &sample()).expect("seal")).expect("staged");
    }

    #[test]
    fn a_staged_file_beside_a_readable_one_is_stale_and_removed() {
        let dir = tempfile::tempdir().expect("dir");
        let vault = dir.path().join("v.wallet");
        let old = level3_key("old");
        write_for_tests(&vault, &old, &sample()).expect("save");
        stage_for_tests(&vault, &level3_key("new"));
        assert_eq!(load(&vault, &old).expect("old"), sample());
        assert!(!staged_path(&vault).exists());
    }

    #[test]
    fn a_staged_file_the_key_opens_is_promoted_when_the_main_one_does_not_open() {
        let dir = tempfile::tempdir().expect("dir");
        let vault = dir.path().join("v.wallet");
        let old = level3_key("old");
        let new = level3_key("new");
        write_for_tests(&vault, &old, &sample()).expect("save");
        stage_for_tests(&vault, &new);
        assert_eq!(load(&vault, &new).expect("new"), sample());
        assert!(!staged_path(&vault).exists());
        assert_eq!(load(&vault, &new).expect("again"), sample());
    }
}
