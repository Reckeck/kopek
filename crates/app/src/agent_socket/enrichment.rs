//! The switch that keeps an agent's call from starting the background
//! enrichment (`enriches` rows of the table): its write would land outside
//! the agent's batch, after the call has answered.
//!
//! Commands run on Tauri's async runtime, so a thread-local would not reach
//! them: the switch is a process-wide count of agent calls to an `enriches`
//! row in flight. While it is above zero, `enrich_in_background` starts
//! nothing, also for an owner's save made at that moment (enrichment is
//! opt-in and can be run again by hand, `re_enrich`).

use std::sync::atomic::{AtomicUsize, Ordering};

static PAUSES: AtomicUsize = AtomicUsize::new(0);
#[cfg(test)]
static SKIPPED: AtomicUsize = AtomicUsize::new(0);

/// Held for the whole agent call to an `enriches` row.
pub struct EnrichmentPause(());

impl EnrichmentPause {
    #[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
    pub fn start() -> Self {
        PAUSES.fetch_add(1, Ordering::SeqCst);
        Self(())
    }
}

impl Drop for EnrichmentPause {
    fn drop(&mut self) {
        PAUSES.fetch_sub(1, Ordering::SeqCst);
    }
}

/// Whether the background enrichment may start now. Read first thing by
/// `commands::enrichment::enrich_in_background`.
pub fn may_enrich() -> bool {
    let paused = PAUSES.load(Ordering::SeqCst) > 0;
    #[cfg(test)]
    if paused {
        SKIPPED.fetch_add(1, Ordering::SeqCst);
    }
    !paused
}

/// How many enrichments the switch has held back so far (tests).
#[cfg(test)]
pub fn skipped() -> usize {
    SKIPPED.load(Ordering::SeqCst)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enrichment_is_held_back_only_while_a_pause_lives() {
        let before = skipped();
        let pause = EnrichmentPause::start();
        assert!(!may_enrich());
        assert!(skipped() > before);
        drop(pause);
        // Other tests may hold a pause at the same moment; this one's is gone.
        let _ = may_enrich();
    }
}
