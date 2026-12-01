//! Claiming, renewing and releasing the lease block of one open vault file.
//! Only the 64 bytes at [`LEASE_OFFSET`] are ever written; whether a claim is
//! allowed at all is decided by [`super::decision`] before [`LeaseFile::claim`].

use std::fs::File;
use std::io;
use std::time::Duration;

use rand::Rng;
use sha2::{Digest, Sha256};

use super::decision::Watch;
use super::{ClaimId, HostTag, LEASE_LEN, LEASE_OFFSET, LeaseBlock, LeaseRead, LeaseState, decode};
use crate::vault_io::local::sync_tolerant;

/// How long a fresh claim waits before it reads the block back (D10 step 7).
pub const VERIFY_DELAY: Duration = Duration::from_millis(150);

/// The lease length a writer declares (D10: 120 s, heartbeat every third).
pub const DEFAULT_LEASE_SECS: u32 = 120;

/// What a claim attempt came to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClaimOutcome {
    /// The block read back after the pause is ours.
    Held,
    /// Another claim overwrote ours: stay read-only.
    Lost,
    /// A newer app owns the block: never overwritten.
    UnknownVersion,
}

/// The tunable parts of a lease, so tests can shorten the waits.
#[derive(Debug, Clone, Copy)]
pub struct LeaseSettings {
    pub host_tag: HostTag,
    pub lease_secs: u32,
    pub verify_delay: Duration,
}

impl LeaseSettings {
    pub fn new(host_tag: HostTag) -> Self {
        Self {
            host_tag,
            lease_secs: DEFAULT_LEASE_SECS,
            verify_delay: VERIFY_DELAY,
        }
    }
}

/// The tag of this installation for one vault: a keyed hash, so two vault
/// files of one machine show no common tag and no name is revealed (D9.3).
pub fn host_tag(install_secret: &[u8], vault_name: &[u8]) -> HostTag {
    let mut hasher = Sha256::new();
    hasher.update(b"kopek.lease.host_tag\0");
    hasher.update((install_secret.len() as u64).to_le_bytes());
    hasher.update(install_secret);
    hasher.update(vault_name);
    let digest = hasher.finalize();
    digest[..8].try_into().expect("8 bytes")
}

/// A random claim id from the OS-seeded CSPRNG; carries nothing about the host.
pub fn new_claim_id() -> ClaimId {
    let mut id = [0u8; 16];
    rand::rng().fill_bytes(&mut id);
    id
}

/// What this instance has written and not yet given back.
#[derive(Debug, Clone, Copy)]
pub(super) struct Held {
    pub(super) claim_id: ClaimId,
    pub(super) lease_gen: u64,
    pub(super) beat: u64,
}

/// A vault file opened for write, with its lease block.
#[derive(Debug)]
pub struct LeaseFile {
    file: File,
    settings: LeaseSettings,
    pub(super) held: Option<Held>,
    pub(super) watch: Watch,
}

impl LeaseFile {
    pub fn new(file: File, settings: LeaseSettings) -> Self {
        Self {
            file,
            settings,
            held: None,
            watch: Watch::default(),
        }
    }

    pub fn settings(&self) -> &LeaseSettings {
        &self.settings
    }

    /// The claim id of the claim this instance holds.
    pub fn own_claim(&self) -> Option<ClaimId> {
        self.held.map(|held| held.claim_id)
    }

    pub fn read(&self) -> io::Result<LeaseRead> {
        let mut bytes = [0u8; LEASE_LEN];
        read_at(&self.file, &mut bytes, LEASE_OFFSET)?;
        Ok(decode(&bytes))
    }

    /// Writes our claim over whatever is there (the caller has decided it may),
    /// forces it out, waits, and reads it back: the later writer of a race wins.
    pub fn claim(&mut self) -> io::Result<ClaimOutcome> {
        let (lease_gen, beat) = match self.read()? {
            LeaseRead::Block(block) => (block.lease_gen, block.beat),
            LeaseRead::Corrupt => (0, 0),
            LeaseRead::UnknownVersion => return Ok(ClaimOutcome::UnknownVersion),
        };
        let held = Held {
            claim_id: new_claim_id(),
            lease_gen: lease_gen.wrapping_add(1),
            beat: beat.wrapping_add(1),
        };
        self.write_held(&held)?;
        std::thread::sleep(self.settings.verify_delay);
        if self.is_claimed_by(held.claim_id)? {
            self.held = Some(held);
            Ok(ClaimOutcome::Held)
        } else {
            Ok(ClaimOutcome::Lost)
        }
    }

    /// Gives the claim back as a free block, when it is still ours.
    pub fn release(&mut self) -> io::Result<()> {
        let Some(held) = self.held.take() else {
            return Ok(());
        };
        if let LeaseRead::Block(block) = self.read()?
            && block.state == LeaseState::Claimed
            && block.claim_id == held.claim_id
        {
            let free = LeaseBlock::free(block.lease_gen.wrapping_add(1), self.settings.lease_secs);
            self.write_block(&free)?;
        }
        Ok(())
    }

    fn is_claimed_by(&self, claim_id: ClaimId) -> io::Result<bool> {
        Ok(matches!(self.read()?, LeaseRead::Block(block)
            if block.state == LeaseState::Claimed && block.claim_id == claim_id))
    }

    pub(super) fn write_held(&mut self, held: &Held) -> io::Result<()> {
        self.write_block(&LeaseBlock {
            state: LeaseState::Claimed,
            lease_secs: self.settings.lease_secs,
            lease_gen: held.lease_gen,
            claim_id: held.claim_id,
            host_tag: self.settings.host_tag,
            beat: held.beat,
            beat_wall_ms: wall_ms(),
        })
    }

    fn write_block(&self, block: &LeaseBlock) -> io::Result<()> {
        write_at(&self.file, &block.encode(), LEASE_OFFSET)?;
        sync_tolerant(self.file.sync_all())
    }
}

pub(super) fn wall_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |since| since.as_millis() as u64)
}

#[cfg(unix)]
pub(crate) fn read_at(file: &File, buf: &mut [u8], offset: u64) -> io::Result<()> {
    std::os::unix::fs::FileExt::read_exact_at(file, buf, offset)
}

#[cfg(unix)]
pub(crate) fn write_at(file: &File, buf: &[u8], offset: u64) -> io::Result<()> {
    std::os::unix::fs::FileExt::write_all_at(file, buf, offset)
}

#[cfg(windows)]
pub(crate) fn read_at(file: &File, mut buf: &mut [u8], mut offset: u64) -> io::Result<()> {
    while !buf.is_empty() {
        let read = std::os::windows::fs::FileExt::seek_read(file, buf, offset)?;
        if read == 0 {
            return Err(io::ErrorKind::UnexpectedEof.into());
        }
        buf = &mut buf[read..];
        offset += read as u64;
    }
    Ok(())
}

#[cfg(windows)]
pub(crate) fn write_at(file: &File, mut buf: &[u8], mut offset: u64) -> io::Result<()> {
    while !buf.is_empty() {
        let written = std::os::windows::fs::FileExt::seek_write(file, buf, offset)?;
        buf = &buf[written..];
        offset += written as u64;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
