//! `kopek-cli mcp`: a Model Context Protocol server over stdio, so an assistant
//! without a shell calls the same commands as tools. It holds no rights of its
//! own: every tool becomes a command of this client, and the app checks the
//! agent's rights, asks the owner and writes the journal as for any other call.
//!
//! Two eras of the protocol are served. From 2026-07-28 on there is no handshake:
//! a request names its version in `_meta`, and `server/discover` tells the rest.
//! Earlier clients start with `initialize`; their requests carry no version.

use std::collections::BTreeMap;
use std::io::{BufRead, Write};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};

use serde_json::{Map, Value, json};

use crate::error::CliError;
use crate::mcp_tools::{self, TOOLS};

/// The versions without a handshake.
const MODERN: &[&str] = &["2026-07-28"];
/// The versions that start with `initialize`, newest first.
const LEGACY: &[&str] = &["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const VERSION_KEY: &str = "io.modelcontextprotocol/protocolVersion";
const SERVER_KEY: &str = "io.modelcontextprotocol/serverInfo";

const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const METHOD_NOT_FOUND: i64 = -32601;
const INVALID_PARAMS: i64 = -32602;
const UNSUPPORTED_VERSION: i64 = -32022;

/// Calls at once: one below the app's bound of four connections for all agents.
const MAX_CALLS: usize = 3;
/// The tools change only with the client itself.
const LIST_TTL_MS: u64 = 3_600_000;

const INSTRUCTIONS: &str = include_str!("mcp_instructions.md");

/// Stops a running call from another thread.
pub type Stop = Box<dyn Fn() + Send>;

/// One tool call's way to be stopped: filled in once its connection is open.
#[derive(Clone, Default)]
pub struct Cancel(Arc<Mutex<CancelState>>);

#[derive(Default)]
struct CancelState {
    cancelled: bool,
    stop: Option<Stop>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Cancel {
    pub fn cancel(&self) {
        let mut state = lock(&self.0);
        state.cancelled = true;
        if let Some(stop) = state.stop.take() {
            stop();
        }
    }

    pub fn is_cancelled(&self) -> bool {
        lock(&self.0).cancelled
    }

    /// How to stop the call from now on; a call cancelled already stops at once.
    pub fn on_cancel(&self, stop: Stop) {
        let mut state = lock(&self.0);
        if state.cancelled {
            stop();
        } else {
            state.stop = Some(stop);
        }
    }
}

/// Runs one command of the client for a tool call.
pub trait Runner: Send + Sync + 'static {
    fn run(&self, command: crate::Command, cancel: &Cancel) -> Result<Value, CliError>;
}

struct Shared<Out> {
    out: Mutex<Out>,
    running: Mutex<BTreeMap<String, Cancel>>,
    free: Mutex<usize>,
    freed: Condvar,
}

impl<Out: Write> Shared<Out> {
    fn send(&self, message: &Value) {
        let mut out = lock(&self.out);
        let _ = writeln!(out, "{message}");
        let _ = out.flush();
    }

    fn take_place(&self) {
        let mut free = lock(&self.free);
        while *free == 0 {
            free = self
                .freed
                .wait(free)
                .unwrap_or_else(PoisonError::into_inner);
        }
        *free -= 1;
    }

    fn give_place(&self) {
        *lock(&self.free) += 1;
        self.freed.notify_one();
    }
}

/// Serve until the input ends. Calls still running then are cancelled, which
/// also takes back a question the owner has not answered.
pub fn serve<Out: Write + Send + 'static>(
    input: impl BufRead,
    output: Out,
    server_name: &'static str,
    runner: Arc<dyn Runner>,
) {
    let shared = Arc::new(Shared {
        out: Mutex::new(output),
        running: Mutex::new(BTreeMap::new()),
        free: Mutex::new(MAX_CALLS),
        freed: Condvar::new(),
    });
    for line in input.split(b'\n') {
        let Ok(line) = line else { break };
        if line.iter().all(u8::is_ascii_whitespace) {
            continue;
        }
        match serde_json::from_slice::<Value>(&line) {
            // A 2025-03-26 client may send several messages in one array.
            Ok(Value::Array(messages)) if !messages.is_empty() => {
                for message in messages {
                    receive(&message, server_name, &shared, &runner);
                }
            }
            Ok(message) => receive(&message, server_name, &shared, &runner),
            Err(error) => shared.send(&failure(&Value::Null, PARSE_ERROR, &error.to_string())),
        }
    }
    for cancel in lock(&shared.running).values() {
        cancel.cancel();
    }
}

fn receive<Out: Write + Send + 'static>(
    message: &Value,
    server_name: &'static str,
    shared: &Arc<Shared<Out>>,
    runner: &Arc<dyn Runner>,
) {
    let id = &message["id"];
    let Some(method) = message["method"].as_str() else {
        // An answer to a question this server never asks is dropped.
        if message.get("result").is_none() && message.get("error").is_none() {
            shared.send(&failure(id, INVALID_REQUEST, "a request names its method"));
        }
        return;
    };
    if message.get("id").is_none() {
        if method == "notifications/cancelled"
            && let Some(cancel) =
                lock(&shared.running).get(&id_key(&message["params"]["requestId"]))
        {
            cancel.cancel();
        }
        return;
    }
    if !(id.is_string() || id.is_i64() || id.is_u64()) {
        shared.send(&failure(
            &Value::Null,
            INVALID_REQUEST,
            "an id is a string or an integer",
        ));
        return;
    }
    let params = &message["params"];
    let modern = match requested_version(params) {
        None => false,
        Some(version) if MODERN.contains(&version) => true,
        // `initialize` settles the version itself.
        Some(_) if method == "initialize" => false,
        Some(version) => {
            let mut answer = failure(id, UNSUPPORTED_VERSION, "unsupported protocol version");
            answer["error"]["data"] = json!({ "supported": MODERN, "requested": version });
            shared.send(&answer);
            return;
        }
    };
    let answer = match method {
        "initialize" => Ok(initialize(params, server_name)),
        "server/discover" => Ok(json!({
            "supportedVersions": MODERN,
            "capabilities": { "tools": {} },
            "instructions": INSTRUCTIONS,
            "ttlMs": LIST_TTL_MS,
            "cacheScope": "public",
        })),
        "ping" => Ok(json!({})),
        "tools/list" => Ok(list(modern)),
        "tools/call" => match command_of(params) {
            Ok(Ok(command)) => {
                start(id, command, modern, server_name, shared, runner);
                return;
            }
            // Wrong arguments are the model's to correct, so it reads them as the tool's answer.
            Ok(Err(error)) => Ok(tool_error(&error)),
            Err(message) => Err((INVALID_PARAMS, message)),
        },
        _ => Err((METHOD_NOT_FOUND, format!("no method `{method}`"))),
    };
    shared.send(&match answer {
        Ok(result) => success(
            id,
            result,
            modern || method == "server/discover",
            server_name,
        ),
        Err((code, message)) => failure(id, code, &message),
    });
}

fn requested_version(params: &Value) -> Option<&str> {
    params["_meta"][VERSION_KEY].as_str()
}

fn id_key(id: &Value) -> String {
    id.to_string()
}

fn command_of(params: &Value) -> Result<Result<crate::Command, CliError>, String> {
    let name = params["name"].as_str().unwrap_or_default();
    let tool = TOOLS
        .iter()
        .find(|tool| tool.name == name)
        .ok_or_else(|| format!("no tool `{name}`"))?;
    let empty = Map::new();
    Ok(match &params["arguments"] {
        Value::Null => mcp_tools::command(tool, &empty),
        Value::Object(arguments) => mcp_tools::command(tool, arguments),
        _ => Err(CliError::new("BAD_ARGS", "the arguments are a JSON object")),
    })
}

/// Run a call on its own thread: one may wait two minutes for the owner, and the
/// client may cancel it or ask something else meanwhile.
fn start<Out: Write + Send + 'static>(
    id: &Value,
    command: crate::Command,
    modern: bool,
    server_name: &'static str,
    shared: &Arc<Shared<Out>>,
    runner: &Arc<dyn Runner>,
) {
    let cancel = Cancel::default();
    lock(&shared.running).insert(id_key(id), cancel.clone());
    let (id, shared, runner) = (id.clone(), Arc::clone(shared), Arc::clone(runner));
    std::thread::spawn(move || {
        shared.take_place();
        let outcome = (!cancel.is_cancelled()).then(|| runner.run(command, &cancel));
        shared.give_place();
        lock(&shared.running).remove(&id_key(&id));
        // A cancelled request gets no answer.
        if cancel.is_cancelled() {
            return;
        }
        let result = match outcome {
            Some(Ok(value)) => tool_answer(&value, false),
            Some(Err(error)) => tool_error(&error),
            None => return,
        };
        shared.send(&success(&id, result, modern, server_name));
    });
}

fn initialize(params: &Value, server_name: &str) -> Value {
    let asked = params["protocolVersion"].as_str().unwrap_or_default();
    let version = LEGACY
        .iter()
        .find(|version| **version == asked)
        .unwrap_or(&LEGACY[0]);
    json!({
        "protocolVersion": version,
        "capabilities": { "tools": {} },
        "serverInfo": server_info(server_name),
        "instructions": INSTRUCTIONS,
    })
}

fn server_info(server_name: &str) -> Value {
    json!({ "name": server_name, "title": "Kopek", "version": env!("CARGO_PKG_VERSION") })
}

fn list(modern: bool) -> Value {
    let mut result =
        json!({ "tools": TOOLS.iter().map(mcp_tools::definition).collect::<Vec<_>>() });
    if modern {
        result["ttlMs"] = json!(LIST_TTL_MS);
        result["cacheScope"] = json!("public");
    }
    result
}

fn tool_answer(value: &Value, is_error: bool) -> Value {
    json!({ "content": [{ "type": "text", "text": value.to_string() }], "isError": is_error })
}

fn tool_error(error: &CliError) -> Value {
    tool_answer(&error.to_json(), true)
}

fn success(id: &Value, mut result: Value, modern: bool, server_name: &str) -> Value {
    if modern {
        result["resultType"] = json!("complete");
        result["_meta"] = json!({ SERVER_KEY: server_info(server_name) });
    }
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

fn failure(id: &Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

#[cfg(test)]
#[path = "mcp_tests.rs"]
mod tests;
