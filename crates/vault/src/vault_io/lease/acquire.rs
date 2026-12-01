//! Opening for write, D10 steps 4-7: read the block, decide, claim, verify.
//! Both clocks are arguments, so callers and tests drive them.

use std::io;
use std::time::Duration;

use super::LeaseRead;
use super::claim::{ClaimOutcome, LeaseFile};
use super::decision::{Asker, Decision, Holder, decide};
use crate::vault_io::lock::LockMode;

/// A block with a bad crc is read again this often before it counts as expired.
const CORRUPT_READS: usize = 3;
const CORRUPT_PAUSE: Duration = Duration::from_millis(50);

/// What the caller knows when it asks.
#[derive(Debug, Clone, Copy)]
pub struct Moment {
    pub os_lock: LockMode,
    pub now_mono: Duration,
    pub now_wall_ms: u64,
    pub user_confirmed: bool,
}

/// What opening for write came to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Acquired {
    /// The claim is ours and verified: the vault may be written.
    Write,
    /// Another holder looks alive: read-only, try again later.
    Held { by: Holder, expires_in: Duration },
    /// The holder is judged gone: read-only until the user takes over
    /// ([`LeaseFile::take_over`]).
    Expired { by: Holder },
    /// We wrote our claim and another one won the race.
    Lost,
    /// A newer app wrote the block: real read-only, nothing is written.
    UnknownHolder,
}

impl LeaseFile {
    pub fn acquire(&mut self, moment: &Moment) -> io::Result<Acquired> {
        let block = match self.read_settled()? {
            LeaseRead::Block(block) => block,
            LeaseRead::UnknownVersion => return Ok(Acquired::UnknownHolder),
            LeaseRead::Corrupt => return self.take_over(),
        };
        let asker = Asker {
            own_claim: self.own_claim(),
            own_host_tag: self.settings().host_tag,
            os_lock: moment.os_lock,
            now_mono: moment.now_mono,
            now_wall_ms: moment.now_wall_ms,
            user_confirmed: moment.user_confirmed,
        };
        match decide(&block, &asker, &mut self.watch) {
            Decision::Claim => self.take_over(),
            Decision::Held { by, expires_in } => Ok(Acquired::Held { by, expires_in }),
            Decision::Expired { by } => Ok(Acquired::Expired { by }),
        }
    }

    /// Claims without asking the decision: after a free block, an expired
    /// claim, or the user's forced takeover.
    pub fn take_over(&mut self) -> io::Result<Acquired> {
        Ok(match self.claim()? {
            ClaimOutcome::Held => Acquired::Write,
            ClaimOutcome::Lost => Acquired::Lost,
            ClaimOutcome::UnknownVersion => Acquired::UnknownHolder,
        })
    }

    /// Reads the block; a damaged one is read again a few times, because a
    /// concurrent writer may be halfway through it (D9.2).
    fn read_settled(&self) -> io::Result<LeaseRead> {
        let mut read = self.read()?;
        for _ in 1..CORRUPT_READS {
            if read != LeaseRead::Corrupt {
                break;
            }
            std::thread::sleep(CORRUPT_PAUSE);
            read = self.read()?;
        }
        Ok(read)
    }
}

#[cfg(test)]
mod tests;
