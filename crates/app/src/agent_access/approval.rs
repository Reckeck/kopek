//! The owner's «Разрешить» for an agent's change (spec `vault-cli`, E7), in
//! memory only: at most one waiting request per agent, answered by the owner
//! (`answer_agent_approval`), dropped as refused after [`ASK_TIMEOUT`] or when
//! the vault is locked, closed or swapped (the gate's shut calls
//! [`AgentApprovals::drop_all`]). The vault is never held while a request
//! waits: the agent's call waits here, between its preview and its run.

use std::collections::HashMap;
use std::sync::{Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use kopek_usecases::ipc_contract::AgentApprovalRequest;

/// Two minutes without an answer is a refusal.
pub(crate) const ASK_TIMEOUT: Duration = Duration::from_secs(120);

/// Records listed in a request; the rest are only counted.
pub(crate) const LISTED_RECORDS: usize = 100;

/// How a waiting request ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Answer {
    Allow,
    Refuse,
    /// No answer in time.
    TimedOut,
    /// The vault was locked, closed or swapped while it waited.
    Dropped,
    /// The agent's connection closed while it waited.
    Disconnected,
}

/// How often a waiting request looks whether its agent is still connected.
pub(crate) const PEER_CHECK: Duration = Duration::from_millis(250);

/// The agent already has a request waiting.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Busy;

struct Pending {
    request: AgentApprovalRequest,
    asked_at: Instant,
    answer: Option<Answer>,
}

/// One per app, in `AppState`.
#[derive(Default)]
pub struct AgentApprovals {
    /// By agent id.
    pending: Mutex<HashMap<String, Pending>>,
    changed: Condvar,
}

impl AgentApprovals {
    fn pending(&self) -> MutexGuard<'_, HashMap<String, Pending>> {
        // Nothing panics while holding it; a poisoned map is still whole.
        self.pending
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// Put `request` up for the owner; refused while the same agent waits.
    pub(crate) fn open(&self, request: AgentApprovalRequest) -> Result<(), Busy> {
        let mut pending = self.pending();
        if pending.contains_key(&request.agent_id) {
            return Err(Busy);
        }
        pending.insert(
            request.agent_id.clone(),
            Pending {
                request,
                asked_at: Instant::now(),
                answer: None,
            },
        );
        Ok(())
    }

    /// Wait for the answer to request `id` of `agent` for at most `timeout`;
    /// the request is gone afterwards, whatever the answer.
    #[cfg(test)]
    pub(crate) fn wait(&self, agent: &str, id: &str, timeout: Duration) -> Answer {
        self.wait_connected(agent, id, timeout, &|| false)
    }

    /// [`Self::wait`] that also ends as [`Answer::Disconnected`] once
    /// `disconnected` says the agent is gone (looked at every [`PEER_CHECK`]),
    /// so a later «Разрешить» finds nothing to apply. An answer already given
    /// (a lock's drop included) wins over a closed connection.
    pub(crate) fn wait_connected(
        &self,
        agent: &str,
        id: &str,
        timeout: Duration,
        disconnected: &dyn Fn() -> bool,
    ) -> Answer {
        let deadline = Instant::now() + timeout;
        let mut pending = self.pending();
        loop {
            let Some(entry) = pending.get(agent).filter(|entry| entry.request.id == id) else {
                return Answer::Dropped;
            };
            if let Some(answer) = entry.answer {
                pending.remove(agent);
                return answer;
            }
            if disconnected() {
                pending.remove(agent);
                return Answer::Disconnected;
            }
            let now = Instant::now();
            if now >= deadline {
                pending.remove(agent);
                return Answer::TimedOut;
            }
            pending = self
                .changed
                .wait_timeout(pending, (deadline - now).min(PEER_CHECK))
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .0;
        }
    }

    /// The owner's answer; `false` when no such request waits (answered,
    /// timed out or dropped already).
    pub fn answer(&self, id: &str, allow: bool) -> bool {
        let mut pending = self.pending();
        let Some(entry) = pending
            .values_mut()
            .find(|entry| entry.request.id == id && entry.answer.is_none())
        else {
            return false;
        };
        entry.answer = Some(if allow { Answer::Allow } else { Answer::Refuse });
        self.changed.notify_all();
        true
    }

    /// The requests waiting for the owner, oldest first, with the seconds left.
    pub fn list(&self) -> Vec<AgentApprovalRequest> {
        let pending = self.pending();
        let mut waiting: Vec<&Pending> = pending
            .values()
            .filter(|entry| entry.answer.is_none())
            .collect();
        waiting.sort_by_key(|entry| entry.asked_at);
        waiting
            .into_iter()
            .map(|entry| {
                let left = ASK_TIMEOUT.saturating_sub(entry.asked_at.elapsed());
                AgentApprovalRequest {
                    expires_in_secs: u32::try_from(left.as_secs()).unwrap_or(u32::MAX),
                    ..entry.request.clone()
                }
            })
            .collect()
    }

    /// Lock, close or swap: every waiting request ends as refused.
    pub fn drop_all(&self) {
        let mut pending = self.pending();
        for entry in pending.values_mut() {
            entry.answer.get_or_insert(Answer::Dropped);
        }
        self.changed.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;

    fn request(agent: &str, id: &str) -> AgentApprovalRequest {
        AgentApprovalRequest {
            id: id.into(),
            agent_id: agent.into(),
            agent_name: "helper".into(),
            command: "delete_contact".into(),
            area: "contacts".into(),
            reason: "delete".into(),
            removed: 1,
            ..AgentApprovalRequest::default()
        }
    }

    /// Wait on another thread; the handle gives the answer.
    fn waiting(
        approvals: &Arc<AgentApprovals>,
        agent: &'static str,
        id: &'static str,
        timeout: Duration,
    ) -> std::thread::JoinHandle<Answer> {
        let approvals = Arc::clone(approvals);
        std::thread::spawn(move || approvals.wait(agent, id, timeout))
    }

    #[test]
    fn agent_approval_one_pending_request_per_agent() {
        let approvals = AgentApprovals::default();
        approvals.open(request("agent-1", "r1")).expect("first");
        assert_eq!(approvals.open(request("agent-1", "r2")), Err(Busy));
        approvals
            .open(request("agent-2", "r3"))
            .expect("another agent asks on its own");
        assert_eq!(approvals.list().len(), 2);
    }

    #[test]
    fn agent_approval_answers_reach_the_waiting_call_and_end_the_request() {
        let approvals = Arc::new(AgentApprovals::default());
        approvals.open(request("agent-1", "r1")).expect("open");
        let allowed = waiting(&approvals, "agent-1", "r1", Duration::from_secs(10));
        assert!(approvals.answer("r1", true));
        assert_eq!(allowed.join().expect("thread"), Answer::Allow);
        assert!(approvals.list().is_empty());
        assert!(!approvals.answer("r1", true), "answered once only");

        approvals
            .open(request("agent-1", "r2"))
            .expect("free again");
        let refused = waiting(&approvals, "agent-1", "r2", Duration::from_secs(10));
        assert!(approvals.answer("r2", false));
        assert_eq!(refused.join().expect("thread"), Answer::Refuse);
        assert!(!approvals.answer("nope", true));
    }

    #[test]
    fn agent_approval_without_an_answer_times_out() {
        let approvals = AgentApprovals::default();
        approvals.open(request("agent-1", "r1")).expect("open");
        assert_eq!(
            approvals.wait("agent-1", "r1", Duration::from_millis(50)),
            Answer::TimedOut
        );
        assert!(approvals.list().is_empty());
        assert!(!approvals.answer("r1", true), "too late");
    }

    #[test]
    fn agent_approval_lock_drops_the_waiting_request() {
        let approvals = Arc::new(AgentApprovals::default());
        approvals.open(request("agent-1", "r1")).expect("open");
        let dropped = waiting(&approvals, "agent-1", "r1", Duration::from_secs(10));
        std::thread::sleep(Duration::from_millis(20));
        approvals.drop_all();
        assert_eq!(dropped.join().expect("thread"), Answer::Dropped);
        assert!(approvals.list().is_empty());
    }

    #[test]
    fn agent_approval_agent_gone_drops_the_request() {
        let approvals = AgentApprovals::default();
        approvals.open(request("agent-1", "r1")).expect("open");
        let gone = std::sync::atomic::AtomicBool::new(false);
        let answer = std::thread::scope(|scope| {
            let waiting = scope.spawn(|| {
                approvals.wait_connected("agent-1", "r1", Duration::from_secs(10), &|| {
                    gone.load(std::sync::atomic::Ordering::SeqCst)
                })
            });
            std::thread::sleep(Duration::from_millis(20));
            gone.store(true, std::sync::atomic::Ordering::SeqCst);
            waiting.join().expect("thread")
        });
        assert_eq!(answer, Answer::Disconnected);
        assert!(approvals.list().is_empty());
        assert!(!approvals.answer("r1", true), "nothing left to allow");
    }

    #[test]
    fn agent_approval_list_counts_down() {
        let approvals = AgentApprovals::default();
        approvals.open(request("agent-1", "r1")).expect("open");
        let listed = approvals.list();
        assert_eq!(listed[0].id, "r1");
        assert!(listed[0].expires_in_secs <= 120 && listed[0].expires_in_secs >= 119);
    }
}
