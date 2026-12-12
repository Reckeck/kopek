//! The listener: accepts at most [`MAX_CONNECTIONS`] connections of our own
//! OS user, reads the hello frame (pairing decides who it is), binds the
//! connection to the vault open now and answers one call at a time.
//!
//! A connection ends on a frame error, on 30 s without a frame, when its
//! vault is locked or swapped (the gate's shut drops every connection at
//! once) and when the server stops.

use std::collections::HashMap;
use std::io;
use std::net::Shutdown;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Weak};
use std::thread::JoinHandle;
use std::time::Duration;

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
/// The longest wait for the next frame.
pub const READ_TIMEOUT: Duration = Duration::from_secs(30);

/// How the server checks a peer and times reads (tests swap them).
#[derive(Clone, Copy)]
pub struct ServerConfig {
    pub max_connections: usize,
    pub read_timeout: Duration,
    pub peer_uid: fn(&UnixStream) -> io::Result<u32>,
    pub own_uid: u32,
}

impl Default for ServerConfig {
    fn default() -> Self {
        Self {
            max_connections: MAX_CONNECTIONS,
            read_timeout: READ_TIMEOUT,
            peer_uid: super::peer::peer_uid,
            own_uid: super::peer::own_uid(),
        }
    }
}

/// The live connections, to count them and to drop them all at once.
#[derive(Default)]
struct Connections {
    next: AtomicU64,
    open: Mutex<HashMap<u64, UnixStream>>,
}

impl Connections {
    fn open(&self) -> std::sync::MutexGuard<'_, HashMap<u64, UnixStream>> {
        self.open
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    fn drop_all(&self) {
        for stream in self.open().values() {
            let _ = stream.shutdown(Shutdown::Both);
        }
    }
}

/// A running listener. Stopped (and its socket removed) on [`Self::stop`] or drop.
pub struct AgentServer {
    path: PathBuf,
    stopping: Arc<AtomicBool>,
    connections: Arc<Connections>,
    accept: Option<JoinHandle<()>>,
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
        dispatcher.gate.on_shut(move || {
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
            if open.len() >= config.max_connections {
                drop(open);
                let busy = CallError::new("AGENT_BUSY", "too many agent connections");
                let _ = write_frame(&mut stream, &encode_response(&Value::Null, &Err(busy)));
                continue;
            }
            let Ok(clone) = stream.try_clone() else {
                continue;
            };
            open.insert(id, clone);
        }
        let own = Arc::clone(connections);
        let dispatcher = Arc::clone(dispatcher);
        let auth = Arc::clone(auth);
        let socket = Arc::clone(socket);
        let spawned = std::thread::Builder::new()
            .name("agent-connection".into())
            .spawn(move || {
                serve(stream, &dispatcher, auth.as_ref(), &socket, config);
                own.open().remove(&id);
            });
        if spawned.is_err()
            && let Some(stream) = connections.open().remove(&id)
        {
            let _ = stream.shutdown(Shutdown::Both);
        }
    }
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
) {
    if stream.set_read_timeout(Some(config.read_timeout)).is_err()
        || stream.set_write_timeout(Some(config.read_timeout)).is_err()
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
    let challenge = super::auth::new_challenge(&binding.vault.id, socket);
    if !answer(
        &mut stream,
        &Value::Null,
        &Ok(super::auth::challenge_frame(&challenge)),
    ) {
        return;
    }
    let Ok(hello) = read_frame(&mut stream, MAX_REQUEST) else {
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
    let welcome = json!({ "agent": agent.0, "vault": binding.vault.id });
    if !answer(&mut stream, &Value::Null, &Ok(welcome)) {
        return;
    }
    let mut slot = CallSlot::watching(stream.try_clone().ok());
    loop {
        let body = match read_frame(&mut stream, MAX_REQUEST) {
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
