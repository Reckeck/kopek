//! Shared fixtures of the lease tests.

use std::path::PathBuf;
use std::time::Duration;

use super::claim::{LeaseFile, LeaseSettings};
use super::{LEASE_LEN, LeaseBlock};

pub(super) const HEADER_LEN: usize = 64;
pub(super) const FILE_LEN: usize = 512;

/// A file of recognisable bytes whose lease region holds `block`.
pub(super) fn vault_with(dir: &tempfile::TempDir, block: &LeaseBlock) -> PathBuf {
    let path = dir.path().join("vault.wallet");
    let mut bytes: Vec<u8> = (0..FILE_LEN).map(|index| (index % 251) as u8).collect();
    bytes[HEADER_LEN..HEADER_LEN + LEASE_LEN].copy_from_slice(&block.encode());
    std::fs::write(&path, bytes).unwrap();
    path
}

pub(super) fn settings(tag: &[u8; 8]) -> LeaseSettings {
    LeaseSettings {
        host_tag: *tag,
        lease_secs: 120,
        verify_delay: Duration::from_millis(5),
    }
}

pub(super) fn lease_file(path: &std::path::Path, tag: &[u8; 8]) -> LeaseFile {
    let file = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)
        .unwrap();
    LeaseFile::new(file, settings(tag))
}
