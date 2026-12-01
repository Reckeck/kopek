//! The pure part of opening for write: given the lease block just read, the
//! OS lock mode and what the observer has watched, may this instance claim?
//! No I/O, no clock reads: both clocks are arguments, so tests drive them.

use std::time::Duration;

use super::{ClaimId, HostTag, LeaseBlock, LeaseState};
use crate::vault_io::lock::LockMode;

/// A wall hint that says "clearly expired" must be this far past the lease
/// end, to cover ordinary clock skew between machines.
const WALL_MARGIN_MS: u64 = 120_000;

/// Who the observer sees holding the vault.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Holder {
    /// The same installation: another window or process of this machine.
    OtherWindow,
    OtherDevice,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    /// Claim it: free, already ours, or a same-host holder the OS lock proves gone.
    Claim,
    /// Another holder looks alive: stay read-only.
    Held {
        by: Holder,
        /// Observation time left before the claim counts as expired.
        expires_in: Duration,
    },
    /// The holder stopped beating for a whole lease (or the wall hint plus
    /// the user's confirmation says so): the UI offers «Взять запись».
    Expired { by: Holder },
}

/// What one observer has seen of another's claim: `(lease_gen, beat)` and
/// when, on the observer's monotonic clock, that pair last changed.
#[derive(Debug, Default, Clone, Copy)]
pub struct Watch {
    seen: Option<(u64, u64, Duration)>,
}

impl Watch {
    /// Time the pair `(gen, beat)` has stood still as of `now`; starts at zero on a change.
    fn still_for(&mut self, block: &LeaseBlock, now: Duration) -> Duration {
        let pair = (block.lease_gen, block.beat);
        match self.seen {
            Some((seen_gen, seen_beat, since)) if (seen_gen, seen_beat) == pair => {
                now.saturating_sub(since)
            }
            _ => {
                self.seen = Some((pair.0, pair.1, now));
                Duration::ZERO
            }
        }
    }
}

/// Who is asking, and with which clocks.
#[derive(Debug, Clone, Copy)]
pub struct Asker {
    /// Claim id of this instance's own claim, when it holds one.
    pub own_claim: Option<ClaimId>,
    pub own_host_tag: HostTag,
    /// The OS lock this instance obtained before looking at the lease.
    pub os_lock: LockMode,
    pub now_mono: Duration,
    pub now_wall_ms: u64,
    /// The user confirmed taking over a claim the wall hint calls expired.
    pub user_confirmed: bool,
}

/// D10 step 5.
pub fn decide(block: &LeaseBlock, asker: &Asker, watch: &mut Watch) -> Decision {
    if block.state == LeaseState::Free || asker.own_claim == Some(block.claim_id) {
        return Decision::Claim;
    }
    let same_host = block.host_tag == asker.own_host_tag;
    if same_host && asker.os_lock != LockMode::Unguarded {
        return Decision::Claim;
    }
    let by = if same_host {
        Holder::OtherWindow
    } else {
        Holder::OtherDevice
    };
    let lease = Duration::from_secs(u64::from(block.lease_secs));
    let still = watch.still_for(block, asker.now_mono);
    let wall_says_expired = block
        .beat_wall_ms
        .saturating_add(lease.as_millis() as u64)
        .saturating_add(WALL_MARGIN_MS)
        < asker.now_wall_ms;
    if still >= lease || (wall_says_expired && asker.user_confirmed) {
        Decision::Expired { by }
    } else {
        Decision::Held {
            by,
            expires_in: lease - still,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: HostTag = *b"me-tag!!";
    const OTHER: HostTag = *b"other!!!";
    const WALL: u64 = 1_764_700_000_000;

    fn block(host: HostTag, gen_: u64, beat: u64) -> LeaseBlock {
        LeaseBlock {
            state: LeaseState::Claimed,
            lease_secs: 120,
            lease_gen: gen_,
            claim_id: [9; 16],
            host_tag: host,
            beat,
            beat_wall_ms: WALL,
        }
    }

    fn asker(os_lock: LockMode, secs: u64) -> Asker {
        Asker {
            own_claim: None,
            own_host_tag: ME,
            os_lock,
            now_mono: Duration::from_secs(secs),
            now_wall_ms: WALL,
            user_confirmed: false,
        }
    }

    #[test]
    fn a_free_block_and_our_own_claim_may_be_claimed() {
        let mut watch = Watch::default();
        let free = LeaseBlock::free(3, 120);
        assert_eq!(
            decide(&free, &asker(LockMode::Unguarded, 0), &mut watch),
            Decision::Claim
        );
        let mut own = asker(LockMode::Unguarded, 0);
        own.own_claim = Some([9; 16]);
        assert_eq!(
            decide(&block(OTHER, 1, 1), &own, &mut watch),
            Decision::Claim
        );
    }

    #[test]
    fn the_same_host_with_an_os_lock_is_stale_at_once() {
        for lock in [LockMode::Flock, LockMode::RecordLock] {
            let mut watch = Watch::default();
            assert_eq!(
                decide(&block(ME, 1, 1), &asker(lock, 0), &mut watch),
                Decision::Claim
            );
        }
    }

    #[test]
    fn the_same_host_without_an_os_lock_must_be_watched() {
        let mut watch = Watch::default();
        let held = block(ME, 1, 1);
        assert_eq!(
            decide(&held, &asker(LockMode::Unguarded, 0), &mut watch),
            Decision::Held {
                by: Holder::OtherWindow,
                expires_in: Duration::from_secs(120)
            }
        );
    }

    #[test]
    fn another_device_is_live_until_a_whole_lease_passes_unchanged() {
        let mut watch = Watch::default();
        let held = block(OTHER, 1, 5);
        let at = |secs| asker(LockMode::Flock, secs);
        assert_eq!(
            decide(&held, &at(10), &mut watch),
            Decision::Held {
                by: Holder::OtherDevice,
                expires_in: Duration::from_secs(120)
            }
        );
        assert_eq!(
            decide(&held, &at(100), &mut watch),
            Decision::Held {
                by: Holder::OtherDevice,
                expires_in: Duration::from_secs(30)
            }
        );
        assert_eq!(
            decide(&held, &at(130), &mut watch),
            Decision::Expired {
                by: Holder::OtherDevice
            }
        );
    }

    #[test]
    fn a_beat_restarts_the_observation() {
        let mut watch = Watch::default();
        let at = |secs| asker(LockMode::Flock, secs);
        decide(&block(OTHER, 1, 5), &at(0), &mut watch);
        assert!(matches!(
            decide(&block(OTHER, 1, 6), &at(100), &mut watch),
            Decision::Held { .. }
        ));
        assert!(matches!(
            decide(&block(OTHER, 1, 6), &at(210), &mut watch),
            Decision::Held { .. }
        ));
        assert!(matches!(
            decide(&block(OTHER, 1, 6), &at(220), &mut watch),
            Decision::Expired { .. }
        ));
        assert!(matches!(
            decide(&block(OTHER, 2, 6), &at(221), &mut watch),
            Decision::Held { .. }
        ));
    }

    #[test]
    fn the_wall_hint_alone_never_expires_a_claim() {
        let mut watch = Watch::default();
        for skew in [3_600_000i64, -3_600_000] {
            let mut held = block(OTHER, 1, 5);
            held.beat_wall_ms = WALL.saturating_add_signed(skew);
            assert!(
                matches!(
                    decide(&held, &asker(LockMode::Flock, 1), &mut watch),
                    Decision::Held { .. }
                ),
                "skew {skew}"
            );
        }
    }

    #[test]
    fn a_future_wall_hint_does_not_keep_a_silent_holder_live_forever() {
        let mut watch = Watch::default();
        let mut held = block(OTHER, 1, 5);
        held.beat_wall_ms = WALL + 3_600_000;
        decide(&held, &asker(LockMode::Flock, 0), &mut watch);
        assert!(matches!(
            decide(&held, &asker(LockMode::Flock, 121), &mut watch),
            Decision::Expired { .. }
        ));
    }

    #[test]
    fn a_clearly_old_wall_hint_plus_confirmation_expires_the_claim_at_once() {
        let mut watch = Watch::default();
        let mut held = block(OTHER, 1, 5);
        held.beat_wall_ms = WALL - 120_000 - 120_000 - 1;
        let mut ask = asker(LockMode::Flock, 1);
        assert!(matches!(
            decide(&held, &ask, &mut watch),
            Decision::Held { .. }
        ));
        ask.user_confirmed = true;
        assert!(matches!(
            decide(&held, &ask, &mut watch),
            Decision::Expired { .. }
        ));
        held.beat_wall_ms = WALL - 120_000 - 120_000;
        assert!(
            matches!(decide(&held, &ask, &mut watch), Decision::Held { .. }),
            "inside the skew margin the hint is not clear"
        );
    }
}
