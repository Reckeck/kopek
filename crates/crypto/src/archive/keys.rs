//! Sub-keys of the data key (DEK): one per purpose, never the DEK itself.

use blake2::Blake2bMac;
use blake2::digest::consts::U32;
use blake2::digest::{KeyInit, Mac};
use zeroize::Zeroizing;

use crate::KEY_LEN;
use kopek_base::error::{Error, Result};

/// Derivation context of entry frames.
pub const CTX_ENTRY: &[u8] = b"kopek.entry";
/// Derivation context of INDEX frames.
pub const CTX_INDEX: &[u8] = b"kopek.index";

/// Which key seals a frame. `Custom` lets a blob carry its own key later
/// without a format change.
pub enum KeyClass {
    Entry,
    Index,
    Custom(Zeroizing<[u8; KEY_LEN]>),
}

/// The entry and index keys of one open archive; zeroed on drop.
pub struct ArchiveKeys {
    entry: Zeroizing<[u8; KEY_LEN]>,
    index: Zeroizing<[u8; KEY_LEN]>,
}

impl ArchiveKeys {
    pub fn from_dek(dek: &[u8; KEY_LEN]) -> Result<Self> {
        Ok(Self {
            entry: subkey(dek, CTX_ENTRY)?,
            index: subkey(dek, CTX_INDEX)?,
        })
    }

    pub(crate) fn key<'a>(&'a self, class: &'a KeyClass) -> &'a [u8; KEY_LEN] {
        match class {
            KeyClass::Entry => &self.entry,
            KeyClass::Index => &self.index,
            KeyClass::Custom(key) => key,
        }
    }
}

impl std::fmt::Debug for ArchiveKeys {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("ArchiveKeys(…)")
    }
}

/// BLAKE2b keyed with `dek` over `context`, 32 bytes.
pub fn subkey(dek: &[u8; KEY_LEN], context: &[u8]) -> Result<Zeroizing<[u8; KEY_LEN]>> {
    let mut mac = <Blake2bMac<U32> as KeyInit>::new_from_slice(dek)
        .map_err(|_| Error::Crypto("invalid key length".into()))?;
    mac.update(context);
    let mut out = Zeroizing::new([0u8; KEY_LEN]);
    out.copy_from_slice(&mac.finalize().into_bytes());
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_purpose_gets_its_own_key_and_never_the_dek() {
        let dek = [7u8; KEY_LEN];
        let keys = ArchiveKeys::from_dek(&dek).unwrap();
        assert_ne!(keys.key(&KeyClass::Entry), keys.key(&KeyClass::Index));
        assert_ne!(keys.key(&KeyClass::Entry), &dek);
        assert_ne!(keys.key(&KeyClass::Index), &dek);
        let again = ArchiveKeys::from_dek(&dek).unwrap();
        assert_eq!(keys.key(&KeyClass::Entry), again.key(&KeyClass::Entry));
        let other = ArchiveKeys::from_dek(&[8u8; KEY_LEN]).unwrap();
        assert_ne!(keys.key(&KeyClass::Entry), other.key(&KeyClass::Entry));
    }

    #[test]
    fn the_contexts_use_the_kopek_prefix() {
        assert_eq!(CTX_ENTRY, b"kopek.entry");
        assert_eq!(CTX_INDEX, b"kopek.index");
    }

    #[test]
    fn debug_prints_nothing_secret() {
        let keys = ArchiveKeys::from_dek(&[1u8; KEY_LEN]).unwrap();
        assert_eq!(format!("{keys:?}"), "ArchiveKeys(…)");
    }
}
