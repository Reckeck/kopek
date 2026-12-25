//! Facts about the vault file on disk for the browser's top card: its size, the 55-byte header
//! (without salt and nonce), the lease block and the files next to it.
//!
//! Side files are only stat-ed: nothing here opens `<vault>.secrets`, a backup or the lock file.

use std::io::Read;
use std::path::Path;
use std::time::SystemTime;

use kopek_contract::{DevHeaderFacts, DevLeaseFacts, DevSideFile, DevVaultFile};
use kopek_crypto::VAULT_MAGIC;
use kopek_crypto::header::VaultHeader;
use kopek_vault::vault_io::backups::backup_dir;
use kopek_vault::vault_io::lease::open::peek;
use kopek_vault::vault_io::lease::{LeaseRead, LeaseState};
use kopek_vault::vault_io::lock::LOCK_SUFFIX;

use crate::crypto::SnapshotFormat;

fn rfc3339(time: SystemTime) -> String {
    use time::format_description::well_known::Rfc3339;
    time::OffsetDateTime::from(time)
        .format(&Rfc3339)
        .unwrap_or_default()
}

fn header_facts(path: &Path) -> Option<DevHeaderFacts> {
    let mut head = [0u8; VAULT_MAGIC.len() + VaultHeader::LEN];
    std::fs::File::open(path).ok()?.read_exact(&mut head).ok()?;
    if &head[..VAULT_MAGIC.len()] != VAULT_MAGIC {
        return None;
    }
    let header = VaultHeader::from_bytes(&head[VAULT_MAGIC.len()..]).ok()?;
    let kdf = match header.kdf_id {
        VaultHeader::KDF_NONE => "none",
        VaultHeader::KDF_ARGON2ID_HARDENED => "argon2id-hardened",
        _ => "argon2id",
    };
    let payload_format = match header.payload_format() {
        Some(SnapshotFormat::Json) => "json",
        Some(SnapshotFormat::Pack) => "pack",
        None => "unknown",
    };
    Some(DevHeaderFacts {
        container_version: header.version,
        kdf: kdf.into(),
        kdf_mem_kib: header.kdf_mem_kib,
        kdf_iters: header.kdf_iters,
        kdf_par: header.kdf_par,
        payload_format: payload_format.into(),
        plain: header.is_plain(),
        header_len: VaultHeader::LEN as u32,
    })
}

fn unreadable_lease() -> DevLeaseFacts {
    DevLeaseFacts {
        state: "unreadable".into(),
        ..DevLeaseFacts::default()
    }
}

fn lease_facts(path: &Path, now: SystemTime) -> DevLeaseFacts {
    let Ok(LeaseRead::Block(block)) = peek(path) else {
        return unreadable_lease();
    };
    if block.state == LeaseState::Free {
        return DevLeaseFacts {
            state: "free".into(),
            lease_gen: block.lease_gen,
            lease_secs: block.lease_secs,
            holder: None,
            expires_at: None,
        };
    }
    let expires = SystemTime::UNIX_EPOCH
        + std::time::Duration::from_millis(block.beat_wall_ms)
        + std::time::Duration::from_secs(u64::from(block.lease_secs));
    let holder: String = block
        .host_tag
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    DevLeaseFacts {
        state: if expires < now { "expired" } else { "held" }.into(),
        lease_gen: block.lease_gen,
        lease_secs: block.lease_secs,
        holder: Some(holder),
        expires_at: Some(rfc3339(expires)),
    }
}

/// What a file named `<vault name><tail>` is.
fn side_kind(tail: &str) -> &'static str {
    if tail == ".secrets" || tail.starts_with(".secrets.") {
        "secrets"
    } else if tail == LOCK_SUFFIX {
        "lock"
    } else if tail.starts_with(".presync.") && tail.ends_with(".bak") {
        "presync"
    } else if tail.ends_with(".bak") {
        "bak"
    } else {
        "other"
    }
}

/// The files whose name starts with the vault's name and a dot, by name. Only `stat`.
fn side_files(path: &Path) -> Vec<DevSideFile> {
    let Some(vault_name) = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
    else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(backup_dir(path)) else {
        return Vec::new();
    };
    let mut files: Vec<DevSideFile> = entries
        .filter_map(|entry| {
            let entry = entry.ok()?;
            let name = entry.file_name().to_string_lossy().into_owned();
            let tail = name.strip_prefix(&vault_name)?;
            if !tail.starts_with('.') {
                return None;
            }
            let meta = entry.metadata().ok()?;
            if !meta.is_file() {
                return None;
            }
            Some(DevSideFile {
                kind: side_kind(tail).into(),
                size_bytes: meta.len(),
                modified_at: meta.modified().ok().map(rfc3339),
                name,
            })
        })
        .collect();
    files.sort_by(|left, right| left.name.cmp(&right.name));
    files
}

/// The card's file part. A file that is gone (a sandbox copy) gives zeros, not an error.
pub fn read(path: &Path) -> DevVaultFile {
    let meta = std::fs::metadata(path).ok();
    DevVaultFile {
        path: path.display().to_string(),
        size_bytes: meta.as_ref().map_or(0, std::fs::Metadata::len),
        modified_at: meta
            .and_then(|meta| meta.modified().ok())
            .map(rfc3339)
            .unwrap_or_default(),
        header: header_facts(path),
        lease: lease_facts(path, SystemTime::now()),
        side_files: side_files(path),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::service::test_support::empty_vault;

    #[test]
    fn the_header_of_a_new_vault_is_read_without_key_material() {
        let (_dir, vault) = empty_vault();
        let facts = read(&vault.path);
        assert!(facts.size_bytes > 0);
        assert!(!facts.modified_at.is_empty());
        let header = facts.header.clone().expect("a vault file has a header");
        assert_eq!(
            header.container_version,
            kopek_crypto::VAULT_CONTAINER_VERSION
        );
        assert_eq!(header.header_len, 55);
        assert_eq!(header.kdf, "argon2id");
        assert!(!header.plain);
        assert!(["json", "pack"].contains(&header.payload_format.as_str()));
        let text = serde_json::to_string(&facts).unwrap();
        assert!(!text.contains("salt") && !text.contains("nonce"));
    }

    #[test]
    fn side_files_are_listed_by_name_and_kind() {
        let (dir, vault) = empty_vault();
        for tail in [
            ".bak",
            ".presync.bak",
            ".presync.1.bak",
            ".20261022-094000.bak",
            ".tmp",
        ] {
            std::fs::write(dir.path().join(format!("test.wallet{tail}")), b"12345").unwrap();
        }
        std::fs::write(dir.path().join("other.wallet.bak"), b"1").unwrap();
        std::fs::write(dir.path().join("test.walletx"), b"1").unwrap();
        let facts = read(&vault.path);
        let kinds: Vec<(String, String)> = facts
            .side_files
            .iter()
            .filter(|file| file.kind != "lock" && file.kind != "secrets")
            .map(|file| (file.name.clone(), file.kind.clone()))
            .collect();
        let expected = [
            ("test.wallet.20261022-094000.bak", "bak"),
            ("test.wallet.bak", "bak"),
            ("test.wallet.presync.1.bak", "presync"),
            ("test.wallet.presync.bak", "presync"),
            ("test.wallet.tmp", "other"),
        ]
        .map(|(name, kind)| (name.to_string(), kind.to_string()));
        assert_eq!(kinds, expected);
        assert!(
            facts
                .side_files
                .iter()
                .all(|file| file.name.starts_with("test.wallet."))
        );
    }

    #[cfg(unix)]
    #[test]
    fn the_secrets_file_is_only_stat_ed_never_opened() {
        use std::os::unix::fs::PermissionsExt;

        let (dir, vault) = empty_vault();
        let secrets = dir.path().join("test.wallet.secrets");
        std::fs::write(&secrets, b"SENTINEL-SECRETS").unwrap();
        // No permission to read: opening it would fail, a stat does not.
        std::fs::set_permissions(&secrets, std::fs::Permissions::from_mode(0o000)).unwrap();
        let facts = read(&vault.path);
        let row = facts
            .side_files
            .iter()
            .find(|file| file.kind == "secrets")
            .expect("the secrets file is listed");
        assert_eq!(
            (row.name.as_str(), row.size_bytes),
            ("test.wallet.secrets", 16)
        );
        assert!(!serde_json::to_string(&facts).unwrap().contains("SENTINEL"));
        let source = include_str!("file_facts.rs");
        let code = source.split("#[cfg(test)]").next().unwrap();
        assert!(
            !code.contains("device_secrets"),
            "this module never touches the secrets module"
        );
        assert!(!code.contains("read_to") && !code.contains("fs::read("));
    }

    #[test]
    fn a_missing_file_gives_zeros_and_an_unreadable_lease() {
        let facts = read(Path::new("/nonexistent/dir/none.wallet"));
        assert_eq!(facts.size_bytes, 0);
        assert!(facts.header.is_none());
        assert_eq!(facts.lease.state, "unreadable");
        assert!(facts.side_files.is_empty());
    }

    #[test]
    fn a_claimed_block_is_held_until_its_wall_clock_runs_out() {
        use kopek_vault::vault_io::lease::{LEASE_OFFSET, LeaseBlock};

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("lease.wallet");
        let block = LeaseBlock {
            state: LeaseState::Claimed,
            lease_secs: 60,
            lease_gen: 7,
            claim_id: [1; 16],
            host_tag: [0xab; 8],
            beat: 3,
            beat_wall_ms: 1_000_000,
        };
        let mut bytes = vec![0u8; LEASE_OFFSET as usize];
        bytes.extend_from_slice(&block.encode());
        std::fs::write(&path, bytes).unwrap();
        let at = |secs: u64| SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(secs);
        let held = lease_facts(&path, at(1_030));
        assert_eq!((held.state.as_str(), held.lease_gen), ("held", 7));
        assert_eq!(held.holder.as_deref(), Some("abababababababab"));
        assert_eq!(lease_facts(&path, at(1_061)).state, "expired");
        std::fs::write(&path, {
            let mut free = vec![0u8; LEASE_OFFSET as usize];
            free.extend_from_slice(&LeaseBlock::free(8, 60).encode());
            free
        })
        .unwrap();
        let free = lease_facts(&path, at(0));
        assert_eq!(
            (free.state.as_str(), free.lease_gen, free.holder),
            ("free", 8, None)
        );
    }
}
