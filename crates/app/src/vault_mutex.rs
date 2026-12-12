//! The vault mutex (`AppState::vault`) with an agent hold (spec vault-cli E6).
//!
//! It is a `Mutex<Option<Session>>` for everyone: `lock` and `try_lock` give
//! the same guard. On top of it an agent batch takes an [`AgentHold`]: from
//! then on only the command the batch runs gets the vault; everyone else (the
//! owner's commands, the scheduler, sync) waits until the hold ends. So the
//! batch's copy before, the command's own write and the diff after happen
//! under one hold, and nothing else can land in between.
//!
//! The command is recognised by its claim: the agent's invoke carries the
//! batch id in the [`AGENT_BATCH_HEADER`] header, the command's `State`
//! extractor (`crate::commands::State`) reads it and [`VaultMutex::claim`]s
//! the hold for the task (or thread) the command runs on, until the command
//! returns. A command that reaches the vault from another task (a spawned
//! job, `spawn_blocking`) waits for the hold like anyone else; the guard test
//! `every_open_write_row_runs_inside_the_agent_hold` keeps such commands
//! closed to agents.
//!
//! A batch can end before its command does (the agent's call timed out): the
//! batch has put its copy back and let everyone in. Its command is then
//! stale: every later lock it takes gets an empty slot (no vault open), never
//! the real vault, until it returns. A command that claims an ended batch is
//! stale from the start.

use std::sync::{Condvar, LockResult, Mutex, MutexGuard, PoisonError, TryLockError, TryLockResult};
use std::thread::ThreadId;

use kopek_usecases::service::Session;

/// The invoke header that carries the id of the agent batch a call runs in.
pub const AGENT_BATCH_HEADER: &str = "x-kopek-agent-batch";

/// Who asks for the vault: the async task, or the thread outside any task.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Caller {
    Task(tokio::task::Id),
    Thread(ThreadId),
}

impl Caller {
    fn current() -> Self {
        tokio::task::try_id().map_or_else(|| Self::Thread(std::thread::current().id()), Self::Task)
    }
}

#[derive(Debug)]
struct Hold {
    id: u64,
    inside: Option<Caller>,
}

/// How many ended batch ids are remembered, so a late claim of one is
/// known as stale. Batches run one at a time, so a few are plenty.
const ENDED_KEPT: usize = 64;

#[derive(Debug, Default)]
struct Entry {
    hold: Option<Hold>,
    /// Batches that ended, newest last.
    ended: std::collections::VecDeque<u64>,
    /// Commands still running for a batch that ended: `(batch, caller)`.
    stale: Vec<(u64, Caller)>,
}

impl Entry {
    fn is_stale(&self, caller: Caller) -> bool {
        self.stale.iter().any(|(_, stale)| *stale == caller)
    }
}

/// The open vault behind one mutex, with the agent hold on top.
#[derive(Default)]
pub struct VaultMutex {
    data: Mutex<Option<Session>>,
    entry: Mutex<Entry>,
    released: Condvar,
    /// What a stale command gets instead of the vault: always empty.
    dead: Mutex<Option<Session>>,
}

impl VaultMutex {
    pub fn new(vault: Option<Session>) -> Self {
        Self {
            data: Mutex::new(vault),
            ..Self::default()
        }
    }

    fn entry(&self) -> MutexGuard<'_, Entry> {
        // Nothing panics while holding it; a poisoned entry still holds a valid hold.
        self.entry.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The empty slot a stale command gets (see the module).
    fn dead(&self) -> MutexGuard<'_, Option<Session>> {
        self.dead.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The vault, waiting while an agent hold belongs to another caller.
    pub fn lock(&self) -> LockResult<MutexGuard<'_, Option<Session>>> {
        let caller = Caller::current();
        let mut entry = self.entry();
        loop {
            if entry.is_stale(caller) {
                drop(entry);
                return Ok(self.dead());
            }
            if !entry
                .hold
                .as_ref()
                .is_some_and(|hold| hold.inside != Some(caller))
            {
                break;
            }
            entry = self
                .released
                .wait(entry)
                .unwrap_or_else(PoisonError::into_inner);
        }
        // Taken before the entry is let go: a hold that starts now waits for
        // this guard before its copy.
        let data = self.data.lock();
        drop(entry);
        data
    }

    /// The vault if it is free now; `WouldBlock` while an agent hold belongs
    /// to another caller.
    pub fn try_lock(&self) -> TryLockResult<MutexGuard<'_, Option<Session>>> {
        let entry = match self.entry.try_lock() {
            Ok(entry) => entry,
            Err(TryLockError::Poisoned(poisoned)) => poisoned.into_inner(),
            Err(TryLockError::WouldBlock) => return Err(TryLockError::WouldBlock),
        };
        if entry.is_stale(Caller::current()) {
            drop(entry);
            return Ok(self.dead());
        }
        if entry
            .hold
            .as_ref()
            .is_some_and(|hold| hold.inside != Some(Caller::current()))
        {
            return Err(TryLockError::WouldBlock);
        }
        self.data.try_lock()
    }

    /// Start the hold of agent batch `id`: from now on only its claimed
    /// command reaches the vault. Waits for an earlier hold to end; a guard
    /// taken before is waited for by [`AgentHold::vault`].
    pub(crate) fn hold_for_agent(&self, id: u64) -> AgentHold<'_> {
        let mut entry = self.entry();
        while entry.hold.is_some() {
            entry = self
                .released
                .wait(entry)
                .unwrap_or_else(PoisonError::into_inner);
        }
        entry.hold = Some(Hold { id, inside: None });
        AgentHold { mutex: self }
    }

    /// The command of batch `id` starts on this task (or thread): it gets the
    /// vault while the returned claim lives. `None` when no such hold is
    /// running or it was claimed already.
    pub(crate) fn claim(&self, id: u64) -> Option<AgentClaim<'_>> {
        let mut entry = self.entry();
        if entry.ended.contains(&id) {
            // The batch ended before its command started: stale at once.
            entry.stale.push((id, Caller::current()));
            return Some(AgentClaim { mutex: self, id });
        }
        let hold = entry.hold.as_mut().filter(|hold| hold.id == id)?;
        if hold.inside.is_some() {
            return None;
        }
        hold.inside = Some(Caller::current());
        Some(AgentClaim { mutex: self, id })
    }
}

impl VaultMutex {
    /// The claim of the current caller, to hand to a step it waits for on
    /// another thread (`ipc::run` and its `spawn_blocking`). `None` when the
    /// caller holds no claim.
    pub(crate) fn carry(&self) -> Option<Carried> {
        let caller = Caller::current();
        let entry = self.entry();
        if let Some(&(id, _)) = entry.stale.iter().find(|(_, stale)| *stale == caller) {
            return Some(Carried { id, from: caller });
        }
        let hold = entry.hold.as_ref()?;
        (hold.inside == Some(caller)).then_some(Carried {
            id: hold.id,
            from: caller,
        })
    }

    /// Move a carried claim to the current caller until the returned value
    /// is dropped; then it goes back. A claim that is no longer the hold's
    /// is not moved.
    pub(crate) fn enter_carried(&self, carried: Carried) -> CarriedIn<'_> {
        let here = Caller::current();
        let mut entry = self.entry();
        let mut moved = entry
            .hold
            .as_mut()
            .filter(|hold| hold.id == carried.id && hold.inside == Some(carried.from))
            .map(|hold| hold.inside = Some(here))
            .is_some();
        if let Some(stale) = entry
            .stale
            .iter_mut()
            .find(|stale| **stale == (carried.id, carried.from))
        {
            stale.1 = here;
            moved = true;
        }
        CarriedIn {
            mutex: self,
            carried: moved.then_some((carried, here)),
        }
    }
}

/// A claim on its way to another thread.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Carried {
    id: u64,
    from: Caller,
}

/// A carried claim at work on this thread.
pub(crate) struct CarriedIn<'a> {
    mutex: &'a VaultMutex,
    carried: Option<(Carried, Caller)>,
}

impl Drop for CarriedIn<'_> {
    fn drop(&mut self) {
        let Some((carried, here)) = self.carried else {
            return;
        };
        let mut entry = self.mutex.entry();
        if let Some(hold) = entry
            .hold
            .as_mut()
            .filter(|hold| hold.id == carried.id && hold.inside == Some(here))
        {
            hold.inside = Some(carried.from);
        }
        // The batch may have ended while the step ran: its claim, stale now,
        // goes back all the same.
        if let Some(stale) = entry
            .stale
            .iter_mut()
            .find(|stale| **stale == (carried.id, here))
        {
            stale.1 = carried.from;
        }
    }
}

/// An agent batch's hold on the vault; dropping it lets everyone in again.
pub(crate) struct AgentHold<'a> {
    mutex: &'a VaultMutex,
}

impl AgentHold<'_> {
    /// The vault for the batch itself (its copy before and its diff after).
    pub(crate) fn vault(&self) -> LockResult<MutexGuard<'_, Option<Session>>> {
        self.mutex.data.lock()
    }
}

impl Drop for AgentHold<'_> {
    fn drop(&mut self) {
        let mut entry = self.mutex.entry();
        if let Some(hold) = entry.hold.take() {
            // The command still runs (its call timed out): stale from now on.
            if let Some(inside) = hold.inside {
                entry.stale.push((hold.id, inside));
            }
            if entry.ended.len() == ENDED_KEPT {
                entry.ended.pop_front();
            }
            entry.ended.push_back(hold.id);
        }
        drop(entry);
        self.mutex.released.notify_all();
    }
}

/// The agent's command inside a hold; ends when the command returns.
pub(crate) struct AgentClaim<'a> {
    mutex: &'a VaultMutex,
    id: u64,
}

impl Drop for AgentClaim<'_> {
    fn drop(&mut self) {
        let mut entry = self.mutex.entry();
        // A hold that timed out may already be another batch's.
        if let Some(hold) = entry.hold.as_mut().filter(|hold| hold.id == self.id) {
            hold.inside = None;
        }
        entry.stale.retain(|(batch, _)| *batch != self.id);
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;

    use super::*;

    fn wait_a_little() {
        std::thread::sleep(Duration::from_millis(50));
    }

    #[test]
    fn without_a_hold_it_is_a_plain_mutex() {
        let mutex = VaultMutex::new(None);
        assert!(mutex.lock().expect("lock").is_none());
        let guard = mutex.lock().expect("lock");
        assert!(matches!(mutex.try_lock(), Err(TryLockError::WouldBlock)));
        drop(guard);
        assert!(mutex.try_lock().is_ok());
    }

    #[test]
    fn during_a_hold_others_wait_and_get_in_after_it() {
        let mutex = Arc::new(VaultMutex::new(None));
        let hold = mutex.hold_for_agent(7);
        let got_in = Arc::new(AtomicBool::new(false));
        let owner = {
            let (mutex, got_in) = (Arc::clone(&mutex), Arc::clone(&got_in));
            std::thread::spawn(move || {
                let _guard = mutex.lock().expect("lock");
                got_in.store(true, Ordering::SeqCst);
            })
        };
        wait_a_little();
        assert!(
            !got_in.load(Ordering::SeqCst),
            "the owner waits for the hold"
        );
        assert!(matches!(mutex.try_lock(), Err(TryLockError::WouldBlock)));
        drop(hold.vault().expect("the batch reaches the vault"));
        drop(hold);
        owner.join().expect("owner");
        assert!(got_in.load(Ordering::SeqCst));
    }

    #[test]
    fn the_claimed_command_gets_in_on_its_thread_only() {
        let mutex = Arc::new(VaultMutex::new(None));
        let _hold = mutex.hold_for_agent(7);
        assert!(
            mutex.claim(8).is_none(),
            "another batch's id claims nothing"
        );
        let claim = mutex.claim(7).expect("claimed");
        assert!(mutex.claim(7).is_none(), "one command per batch");
        drop(mutex.lock().expect("the command gets the vault"));
        let other = {
            let mutex = Arc::clone(&mutex);
            std::thread::spawn(move || matches!(mutex.try_lock(), Err(TryLockError::WouldBlock)))
        };
        assert!(other.join().expect("other"), "another thread still waits");
        drop(claim);
        assert!(matches!(mutex.try_lock(), Err(TryLockError::WouldBlock)));
    }

    #[test]
    fn a_claim_follows_its_task_across_threads() {
        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .build()
            .expect("runtime");
        let mutex = Arc::new(VaultMutex::new(None));
        let hold = mutex.hold_for_agent(3);
        let task = {
            let mutex = Arc::clone(&mutex);
            runtime.spawn(async move {
                let claim = mutex.claim(3).expect("claimed");
                for _ in 0..20 {
                    drop(mutex.lock().expect("the task gets in"));
                    tokio::task::yield_now().await;
                }
                drop(claim);
            })
        };
        runtime.block_on(task).expect("task");
        drop(hold);
    }

    #[test]
    fn a_claim_carried_to_a_blocking_step_lets_the_step_in_and_comes_back() {
        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(1)
            .build()
            .expect("runtime");
        let mutex = Arc::new(VaultMutex::new(None));
        let hold = mutex.hold_for_agent(5);
        let task = {
            let mutex = Arc::clone(&mutex);
            runtime.spawn(async move {
                let _claim = mutex.claim(5).expect("claimed");
                let carried = mutex.carry().expect("the claim is here");
                let step = {
                    let mutex = Arc::clone(&mutex);
                    tokio::task::spawn_blocking(move || {
                        let _inside = mutex.enter_carried(carried);
                        drop(mutex.lock().expect("the step gets in"));
                    })
                };
                step.await.expect("step");
                drop(mutex.lock().expect("the claim came back"));
            })
        };
        runtime.block_on(task).expect("task");
        assert!(
            mutex.carry().is_none(),
            "nothing to carry outside the claim"
        );
        drop(hold);
    }

    #[test]
    fn a_hold_waits_for_a_guard_taken_before_it() {
        let mutex = Arc::new(VaultMutex::new(None));
        let guard = mutex.lock().expect("lock");
        let holder = {
            let mutex = Arc::clone(&mutex);
            std::thread::spawn(move || {
                let hold = mutex.hold_for_agent(1);
                drop(hold.vault().expect("vault"));
            })
        };
        wait_a_little();
        assert!(
            !holder.is_finished(),
            "the copy waits for the earlier guard"
        );
        drop(guard);
        holder.join().expect("holder");
    }

    fn a_vault(dir: &tempfile::TempDir) -> Session {
        Session::create_with(dir.path().join("stale.wallet"), None).expect("vault")
    }

    #[test]
    fn a_command_whose_batch_ended_never_reaches_the_vault_again() {
        let dir = tempfile::tempdir().expect("dir");
        let mutex = Arc::new(VaultMutex::new(Some(a_vault(&dir))));
        let hold = mutex.hold_for_agent(11);
        let (claimed, ended) = (
            Arc::new(AtomicBool::new(false)),
            Arc::new(AtomicBool::new(false)),
        );
        let command = {
            let (mutex, claimed, ended) =
                (Arc::clone(&mutex), Arc::clone(&claimed), Arc::clone(&ended));
            std::thread::spawn(move || {
                let _claim = mutex.claim(11).expect("claimed");
                assert!(
                    mutex.lock().expect("lock").is_some(),
                    "inside its batch it gets in"
                );
                claimed.store(true, Ordering::SeqCst);
                while !ended.load(Ordering::SeqCst) {
                    wait_a_little();
                }
                // The call timed out and the batch ended: the next lock is empty.
                let after = mutex.lock().expect("lock").is_some();
                let tried = mutex.try_lock().expect("try_lock").is_some();
                (after, tried)
            })
        };
        while !claimed.load(Ordering::SeqCst) {
            wait_a_little();
        }
        drop(hold);
        ended.store(true, Ordering::SeqCst);
        assert_eq!(command.join().expect("command"), (false, false));
        assert!(
            mutex.lock().expect("lock").is_some(),
            "everyone else gets the vault"
        );
    }

    #[test]
    fn a_command_that_claims_an_ended_batch_is_stale_from_the_start() {
        let dir = tempfile::tempdir().expect("dir");
        let mutex = VaultMutex::new(Some(a_vault(&dir)));
        drop(mutex.hold_for_agent(12));
        let claim = mutex.claim(12).expect("a stale claim");
        assert!(mutex.lock().expect("lock").is_none(), "no vault for it");
        drop(claim);
        assert!(
            mutex.lock().expect("lock").is_some(),
            "back to plain once it returned"
        );
        assert!(
            mutex.claim(13).is_none(),
            "an id that never ran claims nothing"
        );
    }

    #[test]
    fn a_late_claim_of_a_finished_batch_leaves_the_next_hold_alone() {
        let mutex = VaultMutex::new(None);
        let first = mutex.hold_for_agent(1);
        let stale = mutex.claim(1).expect("claimed");
        drop(first);
        let _second = mutex.hold_for_agent(2);
        let fresh = mutex.claim(2).expect("claimed");
        drop(stale);
        assert!(
            mutex.claim(2).is_none(),
            "the stale claim did not clear the new one"
        );
        drop(fresh);
    }
}
