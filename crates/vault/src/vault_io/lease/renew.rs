//! The heartbeat: while the vault is open for write, the holder bumps `beat`
//! every third of its lease, so observers can tell it is alive (D10).

use std::io;
use std::time::Duration;

use super::claim::LeaseFile;
use super::{LeaseRead, LeaseState};

/// What one heartbeat came to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Beat {
    Renewed,
    /// The block is no longer ours (taken over, damaged, or never claimed):
    /// the writer turns read-only and keeps its edits as a queue (D13).
    ClaimLost,
}

impl LeaseFile {
    /// How often the caller's timer should call [`LeaseFile::renew`].
    pub fn heartbeat_interval(&self) -> Duration {
        Duration::from_secs(u64::from(self.settings().lease_secs / 3))
    }

    /// Re-reads the block and, when it is still ours, writes `beat + 1`.
    /// Never writes without a claim, so a read-only open cannot call it by mistake.
    pub fn renew(&mut self) -> io::Result<Beat> {
        let Some(held) = self.held else {
            return Ok(Beat::ClaimLost);
        };
        let ours = matches!(self.read()?, LeaseRead::Block(block)
            if block.state == LeaseState::Claimed && block.claim_id == held.claim_id);
        if !ours {
            self.held = None;
            return Ok(Beat::ClaimLost);
        }
        let next = super::claim::Held {
            beat: held.beat.wrapping_add(1),
            ..held
        };
        self.write_held(&next)?;
        self.held = Some(next);
        Ok(Beat::Renewed)
    }
}

#[cfg(test)]
mod tests;
