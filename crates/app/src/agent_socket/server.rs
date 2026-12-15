//! The listener: accepts at most [`MAX_CONNECTIONS`] connections of our own
//! OS user, reads the hello frame (pairing decides who it is), binds the
//! connection to the vault open now and answers one call at a time.
//!
//! A connection ends on a frame error, when its hello does not arrive
//! whole within [`HELLO_TIMEOUT`], when a frame does not arrive whole
//! within [`READ_TIMEOUT`] (one deadline per frame, however it trickles),
//! when its vault is locked or swapped (the gate's shut drops every
//! connection at once) and when the server stops. At most [`MAX_PENDING`]
//! connections wait for their hello, apart from the [`MAX_CONNECTIONS`]
//! agents, so silent connections never take an agent's place.

use std::collections::HashMap;
use std::io;
use std::net::Shutdown;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Weak};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tauri::Runtime;

use super::dispatch::{CallSlot, Dispatcher};
use super::protocol::{
    CallError, FrameError, MAX_REQUEST, encode_response, parse_op, parse_request, read_frame,
    write_frame,
};
use super::seams::{Admission, AgentAuth, AgentId, AgentRights};

/// Connections open at once.
pub const MAX_CONNECTIONS: usize = 4;
/// Connections at once that have not said their hello yet.
pub const MAX_PENDING: usize = 2;
/// The longest wait for the next frame, whole.
pub const READ_TIMEOUT: Duration = Duration::from_secs(30);
/// From the accept to the whole hello frame.
pub const HELLO_TIMEOUT: Duration = Duration::from_secs(5);

/// How the server checks a peer and times reads (tests swap them).
#[derive(Clone, Copy)]
pub struct ServerConfig {
    pub max_connections: usize,
    pub max_pending: usize,
    pub read_timeout: Duration,
    pub hello_timeout: Duration,
    pub peer_uid: fn(&UnixStream) -> io::Result<u32>,
    pub own_uid: u32,
}

impl Default for ServerConfig {
    fn default() -> Self {
        Self {
            max_connections: MAX_CONNECTIONS,
            max_pending: MAX_PENDING,
            read_timeout: READ_TIMEOUT,
            hello_timeout: HELLO_TIMEOUT,
            peer_uid: super::peer::peer_uid,
            own_uid: super::peer::own_uid(),
        }
    }
}

/// A live connection: its stream (to drop it) and whether its hello let an
/// agent in.
struct Live {
    stream: UnixStream,
    agent: bool,
}

/// The live connections, to count them and to drop them all at once.
#[derive(Default)]
struct Connections {
    next: AtomicU64,
    open: Mutex<HashMap<u64, Live>>,
}

impl Connections {
    fn open(&self) -> std::sync::MutexGuard<'_, HashMap<u64, Live>> {
        self.open
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    fn drop_all(&self) {
        for live in self.open().values() {
            let _ = live.stream.shutdown(Shutdown::Both);
        }
    }

    /// Agents and connections still waiting for their hello.
    fn counts(open: &HashMap<u64, Live>) -> (usize, usize) {
        let agents = open.values().filter(|live| live.agent).count();
        (agents, open.len() - agents)
    }

    /// The hello let an agent in: it takes an agent's place, if one is free.
    fn admit(&self, id: u64, max_agents: usize) -> bool {
        let mut open = self.open();
        let (agents, _) = Self::counts(&open);
        match open.get_mut(&id) {
            Some(live) if agents < max_agents => {
                live.agent = true;
                true
            }
            _ => false,
        }
    }
}

/// Reads from `stream` until `until`, however the bytes trickle: each read
/// waits only for the time left.
struct ByDeadline<'stream> {
    stream: &'stream UnixStream,
    until: Instant,
}

impl io::Read for ByDeadline<'_> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let left = self.until.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err(io::ErrorKind::TimedOut.into());
        }
        self.stream.set_read_timeout(Some(left))?;
        (&mut &*self.stream).read(buffer)
    }
}

/// One frame, whole within `within` from now.
fn read_frame_within(stream: &UnixStream, within: Duration) -> Result<Vec<u8>, FrameError> {
    read_frame(
        &mut ByDeadline {
            stream,
            until: Instant::now() + within,
        },
        MAX_REQUEST,
    )
}

/// A running listener. Stopped (and its socket removed) on [`Self::stop`] or drop.
pub struct AgentServer {
    path: PathBuf,
    stopping: Arc<AtomicBool>,
    connections: Arc<Connections>,
    accept: Option<JoinHandle<()>>,
    /// Removed with the server, so restarts leave no listener behind.
    _on_shut: super::gate::ShutListening,
}

impl AgentServer {
    /// Bind `path` (its directory must be prepared) and start accepting.
    pub fn start<R: Runtime>(
        path: &Path,
        dispatcher: Arc<Dispatcher<R>>,
        auth: Arc<dyn AgentAuth>,
        config: ServerConfig,
    ) -> io::Result<Self> {
        let _ = std::fs::remove_file(path);
        let listener = UnixListener::bind(path)?;
        super::place::restrict_socket(path)?;
        let stopping = Arc::new(AtomicBool::new(false));
        let connections = Arc::new(Connections::default());
        let weak: Weak<Connections> = Arc::downgrade(&connections);
        let on_shut = dispatcher.gate.on_shut_while(move || {
            if let Some(connections) = weak.upgrade() {
                connections.drop_all();
            }
        });
        let socket: Arc<str> = path.to_string_lossy().into();
        let accept = {
            let stopping = Arc::clone(&stopping);
            let connections = Arc::clone(&connections);
            std::thread::Builder::new()
                .name("agent-socket".into())
                .spawn(move || {
                    accept_loop(
                        &listener,
                        &stopping,
                        &connections,
                        &dispatcher,
                        &auth,
                        &socket,
                        config,
                    );
                })?
        };
        Ok(Self {
            path: path.to_owned(),
            stopping,
            connections,
            accept: Some(accept),
            _on_shut: on_shut,
        })
    }

    /// Stop accepting, drop every connection and remove the socket.
    pub fn stop(mut self) {
        self.shutdown();
    }

    fn shutdown(&mut self) {
        if self.stopping.swap(true, Ordering::SeqCst) {
            return;
        }
        // Wake the blocking accept.
        let _ = UnixStream::connect(&self.path);
        if let Some(accept) = self.accept.take() {
            let _ = accept.join();
        }
        self.connections.drop_all();
        let _ = std::fs::remove_file(&self.path);
    }
}

impl Drop for AgentServer {
    fn drop(&mut self) {
        self.shutdown();
    }
}

fn accept_loop<R: Runtime>(
    listener: &UnixListener,
    stopping: &AtomicBool,
    connections: &Arc<Connections>,
    dispatcher: &Arc<Dispatcher<R>>,
    auth: &Arc<dyn AgentAuth>,
    socket: &Arc<str>,
    config: ServerConfig,
) {
    for stream in listener.incoming() {
        if stopping.load(Ordering::SeqCst) {
            return;
        }
        let Ok(mut stream) = stream else {
            continue;
        };
        if !super::peer::same_user((config.peer_uid)(&stream), config.own_uid) {
            let _ = stream.shutdown(Shutdown::Both);
            continue;
        }
        let id = connections.next.fetch_add(1, Ordering::Relaxed);
        {
            let mut open = connections.open();
            let (agents, pending) = Connections::counts(&open);
            if agents >= config.max_connections || pending >= config.max_pending {
                drop(open);
                busy(&mut stream);
                continue;
            }
            let Ok(clone) = stream.try_clone() else {
                continue;
            };
            open.insert(
                id,
                Live {
                    stream: clone,
                    agent: false,
                },
            );
        }
        let own = Arc::clone(connections);
        let dispatcher = Arc::clone(dispatcher);
        let auth = Arc::clone(auth);
        let socket = Arc::clone(socket);
        let spawned = std::thread::Builder::new()
            .name("agent-connection".into())
            .spawn(move || {
                let admit = || own.admit(id, config.max_connections);
                serve(stream, &dispatcher, auth.as_ref(), &socket, config, admit);
                own.open().remove(&id);
            });
        if spawned.is_err()
            && let Some(live) = connections.open().remove(&id)
        {
            let _ = live.stream.shutdown(Shutdown::Both);
        }
    }
}

fn busy(stream: &mut UnixStream) {
    let busy = CallError::new("AGENT_BUSY", "too many agent connections");
    let _ = write_frame(stream, &encode_response(&Value::Null, &Err(busy)));
}

fn answer(stream: &mut UnixStream, id: &Value, result: &Result<Value, CallError>) -> bool {
    write_frame(stream, &encode_response(id, result)).is_ok()
}

/// One connection from the hello to its end: the challenge (bound to the
/// vault open now and to this socket), the hello, then calls.
fn serve<R: Runtime>(
    mut stream: UnixStream,
    dispatcher: &Dispatcher<R>,
    auth: &dyn AgentAuth,
    socket: &str,
    config: ServerConfig,
    admit: impl FnOnce() -> bool,
) {
    let hello_by = Instant::now() + config.hello_timeout;
    if stream
        .set_write_timeout(Some(config.hello_timeout))
        .is_err()
    {
        return;
    }
    let binding = match dispatcher.gate.bind() {
        Ok(binding) => binding,
        Err(refusal) => {
            let refused = CallError::new(refusal.code(), refusal.message());
            answer(&mut stream, &Value::Null, &Err(refused));
            return;
        }
    };
    let mut challenge = super::auth::new_challenge(&binding.vault.id, socket);
    let pid = super::peer::peer_pid(&stream);
    challenge.peer = kopek_usecases::usecases::agent::pairing::Requester {
        pid,
        exe: super::peer::exe_name(pid),
    };
    if !answer(
        &mut stream,
        &Value::Null,
        &Ok(super::auth::challenge_frame(&challenge)),
    ) {
        return;
    }
    let Ok(hello) = read_frame(
        &mut ByDeadline {
            stream: &stream,
            until: hello_by,
        },
        MAX_REQUEST,
    ) else {
        return;
    };
    let hello: Value = match serde_json::from_slice(&hello) {
        Ok(hello) => hello,
        Err(_) => {
            let bad = CallError::new("BAD_REQUEST", "the hello is a JSON object");
            answer(&mut stream, &Value::Null, &Err(bad));
            return;
        }
    };
    let agent = match auth.authenticate(&hello, &challenge) {
        Ok(Admission::Agent(agent)) => agent,
        Ok(Admission::Reply(reply)) => {
            answer(&mut stream, &Value::Null, &Ok(reply));
            return;
        }
        Err(refused) => {
            answer(&mut stream, &Value::Null, &Err(refused));
            return;
        }
    };
    if !admit() {
        busy(&mut stream);
        return;
    }
    if stream.set_write_timeout(Some(config.read_timeout)).is_err() {
        return;
    }
    let mut welcome = json!({ "agent": agent.0, "vault": binding.vault.id });
    if let Some(zone) = dispatcher.rights.zone() {
        welcome["zone"] = json!(zone);
    }
    if !answer(&mut stream, &Value::Null, &Ok(welcome)) {
        return;
    }
    let mut slot = CallSlot::watching(stream.try_clone().ok());
    loop {
        let body = match read_frame_within(&stream, config.read_timeout) {
            Ok(body) => body,
            Err(FrameError::TooLarge(length)) => {
                let refused = CallError::new(
                    "BAD_REQUEST",
                    format!("a request of {length} bytes is over {MAX_REQUEST}"),
                );
                answer(&mut stream, &Value::Null, &Err(refused));
                return;
            }
            Err(FrameError::Closed | FrameError::Io) => return,
        };
        if let Some((id, op)) = parse_op(&body) {
            if !answer(&mut stream, &id, &run_op(dispatcher, &agent, &op)) {
                return;
            }
            continue;
        }
        let (id, result) = match parse_request(&body) {
            Ok(request) => {
                let result = dispatcher.dispatch(
                    &agent,
                    &binding,
                    &mut slot,
                    &request.command,
                    request.args,
                );
                (request.id, result)
            }
            Err((id, error)) => (id, Err(error)),
        };
        let vault_gone = matches!(
            &result,
            Err(error) if error.code == "REQUIRES_UNLOCK" || error.code == "AGENT_VAULT_CHANGED"
        );
        if !answer(&mut stream, &id, &result) || vault_gone {
            return;
        }
    }
}

/// An op after the hello. `commands`: what this agent may call now (`kopek-cli
/// commands`, `describe`, `status`), with each row's area, access and flags,
/// and the areas it may read and write. The handlers' doc lines are not kept
/// at run time, so a row carries its name only.
fn run_op<R: Runtime>(
    dispatcher: &Dispatcher<R>,
    agent: &AgentId,
    op: &str,
) -> Result<Value, CallError> {
    match op {
        "commands" => Ok(commands_of(dispatcher.rights.as_ref(), agent)),
        _ => Err(CallError::new(
            "BAD_REQUEST",
            format!("no op `{op}`; the ops are: commands"),
        )),
    }
}

fn commands_of(rights: &dyn AgentRights, agent: &AgentId) -> Value {
    use std::collections::BTreeSet;

    use super::dispatch::{allowed, area_name};
    use crate::agent_access::Access;

    let mut read = BTreeSet::new();
    let mut write = BTreeSet::new();
    let mut commands: Vec<Value> = crate::agent_access::all_rows()
        .filter(|command| command.closed.is_none())
        .filter_map(|command| allowed(rights, agent, command.name).ok())
        .map(|command| {
            let area = area_name(command.area);
            let access = match command.access {
                Access::Read => {
                    read.insert(area.clone());
                    "read"
                }
                Access::Write => {
                    write.insert(area.clone());
                    "write"
                }
            };
            let flags = command.flags;
            let named = [
                (flags.delete, "delete"),
                (flags.bulk, "bulk"),
                (flags.runs_later, "runs_later"),
                (flags.network, "network"),
                (flags.releases_lock, "releases_lock"),
            ];
            json!({
                "name": command.name,
                "area": area,
                "access": access,
                "flags": named.iter().filter(|(on, _)| *on).map(|(_, name)| *name).collect::<Vec<_>>(),
                "asks_owner": rights.asks(agent, command).map(super::seams::AskReason::name),
                "also_reads": command.also_reads.iter().copied().map(area_name).collect::<Vec<_>>(),
            })
        })
        .collect();
    commands.sort_by(|left, right| left["name"].as_str().cmp(&right["name"].as_str()));
    json!({
        "commands": commands,
        "areas": { "read": read, "write": write },
    })
}
