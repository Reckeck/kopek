//! The agent gate (spec E9′): an agent's call runs only while the vault its
//! connection was opened on is still the open one, and lock, close and swap
//! wait for the calls in flight before they flush.
//!
//! Every open of a vault starts a new generation; a connection is bound to
//! the generation, vault id and path it was opened on ([`Binding`]). A call
//! takes a [`CallTicket`] for its whole run; [`AgentGate::shut`] refuses new
//! tickets at once, then waits until every ticket is dropped. So an agent's
//! write either finished before the flush or never started.

use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, Weak};
use std::time::{Duration, Instant};

/// How long a call may take before the agent gets `AGENT_TIMEOUT`.
pub const CALL_TIMEOUT: Duration = Duration::from_secs(60);

/// Which vault a connection works on: its id (`doc.id`) and file.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VaultIdentity {
    pub id: String,
    pub path: PathBuf,
}

/// What a connection remembers of the vault it was opened on.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Binding {
    generation: u64,
    pub vault: VaultIdentity,
}

/// Why the gate refused a call.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GateRefusal {
    /// No vault is open (locked, closing, or the sandbox).
    Locked,
    /// Another vault, or the same file opened again, is open now: the
    /// connection must be opened again.
    VaultChanged,
}

#[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
impl GateRefusal {
    pub fn code(self) -> &'static str {
        match self {
            Self::Locked => "REQUIRES_UNLOCK",
            Self::VaultChanged => "AGENT_VAULT_CHANGED",
        }
    }

    pub fn message(self) -> &'static str {
        match self {
            Self::Locked => "the vault is locked",
            Self::VaultChanged => {
                "the vault this connection was opened on is closed; connect again"
            }
        }
    }
}

#[derive(Default)]
struct GateState {
    generation: u64,
    open: Option<VaultIdentity>,
    in_flight: usize,
}

type ShutListener = Box<dyn Fn() + Send + Sync>;

/// One per app, in `AppState`.
#[derive(Default)]
pub struct AgentGate {
    state: Mutex<GateState>,
    idle: Condvar,
    listeners: Mutex<Vec<(u64, ShutListener)>>,
    next_listener: AtomicU64,
}

/// A listener registered with [`AgentGate::on_shut`]; dropping it removes
/// the listener, so a stopped server leaves nothing behind.
#[must_use = "dropping the handle removes the listener"]
pub struct ShutListening {
    gate: Weak<AgentGate>,
    id: u64,
}

impl Drop for ShutListening {
    fn drop(&mut self) {
        if let Some(gate) = self.gate.upgrade() {
            gate.listeners().retain(|(id, _)| *id != self.id);
        }
    }
}

impl AgentGate {
    fn state(&self) -> MutexGuard<'_, GateState> {
        // Nothing panics while holding it; a poisoned lock still holds valid counters.
        self.state
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// A vault was opened: a new generation, so no connection of an earlier
    /// open reaches it.
    pub fn open(&self, vault: VaultIdentity) {
        let mut state = self.state();
        state.generation += 1;
        state.open = Some(vault);
    }

    /// The first step of lock, close and swap: refuse new calls, drop the
    /// connections, then wait for the calls in flight to end.
    ///
    /// Never call it while holding the vault mutex (a call in flight may be
    /// waiting for it) or from inside an agent call.
    pub fn shut(&self) {
        self.shut_warning_after(CALL_TIMEOUT);
    }

    fn listeners(&self) -> MutexGuard<'_, Vec<(u64, ShutListener)>> {
        self.listeners
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// [`Self::shut`], warning once in the log when the calls in flight
    /// outlive `warn_after`; it never stops waiting (a call cut short could
    /// meet another vault at its diff). Whether it warned.
    pub(crate) fn shut_warning_after(&self, warn_after: Duration) -> bool {
        let was_open = {
            let mut state = self.state();
            let was_open = state.open.take().is_some();
            state.generation += 1;
            was_open
        };
        if was_open {
            for (_, listener) in self.listeners().iter() {
                listener();
            }
        }
        let started = Instant::now();
        let mut warned = false;
        let mut state = self.state();
        while state.in_flight > 0 {
            let left = warn_after.saturating_sub(started.elapsed());
            if left.is_zero() {
                if !warned {
                    warned = true;
                    tracing::warn!(
                        in_flight = state.in_flight,
                        waited_secs = started.elapsed().as_secs(),
                        "agent gate: lock, close or swap still waits for agent calls past their time-out"
                    );
                }
                state = self
                    .idle
                    .wait(state)
                    .unwrap_or_else(std::sync::PoisonError::into_inner);
            } else {
                state = self
                    .idle
                    .wait_timeout(state, left)
                    .unwrap_or_else(std::sync::PoisonError::into_inner)
                    .0;
            }
        }
        warned
    }

    /// Called after every [`Self::shut`] that found a vault open (the socket
    /// server drops its connections there).
    #[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
    pub fn on_shut(&self, listener: impl Fn() + Send + Sync + 'static) {
        let id = self.next_listener.fetch_add(1, Ordering::Relaxed);
        self.listeners().push((id, Box::new(listener)));
    }

    /// [`Self::on_shut`] until the handle is dropped (a server that stops).
    #[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
    pub fn on_shut_while(
        self: &Arc<Self>,
        listener: impl Fn() + Send + Sync + 'static,
    ) -> ShutListening {
        let id = self.next_listener.fetch_add(1, Ordering::Relaxed);
        self.listeners().push((id, Box::new(listener)));
        ShutListening {
            gate: Arc::downgrade(self),
            id,
        }
    }

    /// Listeners registered now.
    #[cfg(test)]
    pub fn shut_listeners(&self) -> usize {
        self.listeners().len()
    }

    /// The binding of a new connection to the vault open now.
    #[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
    pub fn bind(&self) -> Result<Binding, GateRefusal> {
        let state = self.state();
        let vault = state.open.clone().ok_or(GateRefusal::Locked)?;
        Ok(Binding {
            generation: state.generation,
            vault,
        })
    }

    /// Start one call on the vault of `binding`. The ticket is held until the
    /// command has answered (or was dropped unanswered).
    #[cfg_attr(not(all(unix, desktop)), allow(dead_code))]
    pub fn enter(self: &Arc<Self>, binding: &Binding) -> Result<CallTicket, GateRefusal> {
        let mut state = self.state();
        if state.open.is_none() {
            return Err(GateRefusal::Locked);
        }
        if state.generation != binding.generation {
            return Err(GateRefusal::VaultChanged);
        }
        state.in_flight += 1;
        Ok(CallTicket {
            gate: Arc::clone(self),
        })
    }

    /// The vault open now, if any.
    #[cfg(test)]
    pub fn open_vault(&self) -> Option<VaultIdentity> {
        self.state().open.clone()
    }
}

/// An agent call in flight. Dropping it lets a waiting [`AgentGate::shut`] go on.
pub struct CallTicket {
    gate: Arc<AgentGate>,
}

impl Drop for CallTicket {
    fn drop(&mut self) {
        let mut state = self.gate.state();
        state.in_flight -= 1;
        if state.in_flight == 0 {
            self.gate.idle.notify_all();
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::AtomicUsize;

    use super::*;

    fn vault(id: &str) -> VaultIdentity {
        VaultIdentity {
            id: id.into(),
            path: PathBuf::from(format!("/vaults/{id}.wallet")),
        }
    }

    #[test]
    fn nothing_open_refuses_binding_and_calls() {
        let gate = Arc::new(AgentGate::default());
        assert_eq!(gate.bind(), Err(GateRefusal::Locked));
        gate.open(vault("a"));
        let binding = gate.bind().unwrap();
        gate.shut();
        assert_eq!(
            gate.enter(&binding).err(),
            Some(GateRefusal::Locked),
            "a call after the lock is REQUIRES_UNLOCK"
        );
    }

    #[test]
    fn a_connection_never_reaches_a_vault_opened_after_it() {
        let gate = Arc::new(AgentGate::default());
        gate.open(vault("a"));
        let on_a = gate.bind().unwrap();
        assert_eq!(on_a.vault, vault("a"));
        // Swap: close a, open b.
        gate.shut();
        gate.open(vault("b"));
        assert_eq!(gate.enter(&on_a).err(), Some(GateRefusal::VaultChanged));
        // Reopening the same file is a new generation too.
        let on_b = gate.bind().unwrap();
        gate.shut();
        gate.open(vault("b"));
        assert_eq!(gate.enter(&on_b).err(), Some(GateRefusal::VaultChanged));
        assert_eq!(GateRefusal::VaultChanged.code(), "AGENT_VAULT_CHANGED");
    }

    #[test]
    fn shut_waits_for_the_call_in_flight_and_refuses_new_ones_meanwhile() {
        let gate = Arc::new(AgentGate::default());
        gate.open(vault("a"));
        let binding = gate.bind().unwrap();
        let ticket = gate.enter(&binding).unwrap();
        let shutting = {
            let gate = Arc::clone(&gate);
            std::thread::spawn(move || gate.shut())
        };
        // The shut has started: new calls are refused while it waits.
        let refused = (0..200).any(|_| {
            std::thread::sleep(Duration::from_millis(5));
            gate.enter(&binding).is_err()
        });
        assert!(refused);
        assert!(!shutting.is_finished(), "shut waits for the ticket");
        drop(ticket);
        shutting.join().unwrap();
    }

    #[test]
    fn shut_warns_when_a_call_outlives_the_time_out_and_still_waits() {
        let gate = Arc::new(AgentGate::default());
        gate.open(vault("a"));
        let ticket = gate.enter(&gate.bind().unwrap()).unwrap();
        let shutting = {
            let gate = Arc::clone(&gate);
            std::thread::spawn(move || gate.shut_warning_after(Duration::from_millis(20)))
        };
        std::thread::sleep(Duration::from_millis(150));
        assert!(!shutting.is_finished(), "still waits after the warning");
        drop(ticket);
        assert!(shutting.join().unwrap(), "warned");
        gate.open(vault("a"));
        assert!(
            !gate.shut_warning_after(Duration::from_millis(20)),
            "nothing in flight"
        );
    }

    #[test]
    fn a_dropped_listener_handle_removes_the_listener() {
        let gate = Arc::new(AgentGate::default());
        let dropped = Arc::new(AtomicUsize::new(0));
        let seen = Arc::clone(&dropped);
        let handle = gate.on_shut_while(move || {
            seen.fetch_add(1, Ordering::SeqCst);
        });
        assert_eq!(gate.shut_listeners(), 1);
        drop(handle);
        assert_eq!(gate.shut_listeners(), 0);
        gate.open(vault("a"));
        gate.shut();
        assert_eq!(dropped.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn shut_drops_the_connections_through_its_listeners() {
        let gate = AgentGate::default();
        let dropped = Arc::new(AtomicUsize::new(0));
        let seen = Arc::clone(&dropped);
        gate.on_shut(move || {
            seen.fetch_add(1, Ordering::SeqCst);
        });
        gate.shut(); // nothing open: nothing to drop
        gate.open(vault("a"));
        gate.shut();
        assert_eq!(dropped.load(Ordering::SeqCst), 1);
    }
}
