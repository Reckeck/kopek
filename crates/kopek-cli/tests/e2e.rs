//! The built `kopek-dev-cli` against a stand-in of the app's socket in a temp
//! dir: the challenge, the pair request, the signed hello (checked with the
//! real Ed25519 verification), calls and the `commands` op. The stand-in
//! speaks the wire as `crates/app/src/agent_socket` does; it shares no code
//! with the client. All data is invented.

use std::io::{Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use ring::signature::{ED25519, UnparsedPublicKey};
use serde_json::{Value, json};

const AGENT: &str = "agent-e2e";
const VAULT: &str = "vault-e2e";

#[derive(Default)]
struct AppState {
    public_key: Mutex<Option<String>>,
    confirmed: AtomicBool,
    locked: AtomicBool,
}

fn write_frame(stream: &mut UnixStream, value: &Value) {
    let body = serde_json::to_vec(value).unwrap();
    stream
        .write_all(&u32::try_from(body.len()).unwrap().to_be_bytes())
        .unwrap();
    stream.write_all(&body).unwrap();
}

fn read_frame(stream: &mut UnixStream) -> Option<Value> {
    let mut header = [0u8; 4];
    stream.read_exact(&mut header).ok()?;
    let mut body = vec![0u8; u32::from_be_bytes(header) as usize];
    stream.read_exact(&mut body).ok()?;
    serde_json::from_slice(&body).ok()
}

fn unhex(text: &str) -> Vec<u8> {
    (0..text.len())
        .step_by(2)
        .map(|index| u8::from_str_radix(&text[index..index + 2], 16).unwrap())
        .collect()
}

fn signed_message(nonce: &[u8], socket: &str) -> Vec<u8> {
    let mut message = b"kopek-agent-auth-v1\0".to_vec();
    message.extend_from_slice(nonce);
    for part in [VAULT, socket] {
        message.extend_from_slice(&u32::try_from(part.len()).unwrap().to_be_bytes());
        message.extend_from_slice(part.as_bytes());
    }
    message
}

fn error(code: &str, message: &str) -> Value {
    json!({ "id": null, "error": { "code": code, "message": message } })
}

fn serve(mut stream: UnixStream, state: &AppState, socket: &str, nonce: [u8; 32]) {
    if state.locked.load(Ordering::SeqCst) {
        write_frame(
            &mut stream,
            &error("REQUIRES_UNLOCK", "the vault is locked"),
        );
        return;
    }
    let challenge: String = nonce.iter().map(|byte| format!("{byte:02x}")).collect();
    write_frame(
        &mut stream,
        &json!({ "id": null, "ok": { "protocol": 1, "challenge": challenge, "vault": VAULT, "socket": socket } }),
    );
    let Some(hello) = read_frame(&mut stream) else {
        return;
    };
    if hello["op"] == "pair" {
        *state.public_key.lock().unwrap() = hello["public_key"].as_str().map(str::to_owned);
        write_frame(
            &mut stream,
            &json!({ "id": null, "ok": { "pairing": { "code": "123456", "expires_in": 5 } } }),
        );
        return;
    }
    let stored = state.public_key.lock().unwrap().clone().unwrap_or_default();
    let named = hello["agent"] == AGENT || hello["public_key"] == stored.as_str();
    let signature = unhex(hello["signature"].as_str().unwrap_or_default());
    let good = UnparsedPublicKey::new(&ED25519, unhex(&stored))
        .verify(&signed_message(&nonce, socket), &signature)
        .is_ok();
    if !state.confirmed.load(Ordering::SeqCst) {
        // The owner types the code while the client polls.
        state.confirmed.store(true, Ordering::SeqCst);
        write_frame(
            &mut stream,
            &error("AGENT_UNKNOWN", "this agent is not paired"),
        );
        return;
    }
    if !(named && good) {
        write_frame(
            &mut stream,
            &error("AGENT_UNKNOWN", "this agent is not paired"),
        );
        return;
    }
    write_frame(
        &mut stream,
        &json!({ "id": null, "ok": { "agent": AGENT, "vault": VAULT } }),
    );
    while let Some(request) = read_frame(&mut stream) {
        let id = request["id"].clone();
        let answer = if request["op"] == "commands" {
            json!({ "id": id, "ok": {
                "commands": [
                    { "name": "create_contact", "area": "contacts", "access": "write", "flags": [], "asks_owner": null, "also_reads": [] },
                    { "name": "list_contacts", "area": "contacts", "access": "read", "flags": [], "asks_owner": null, "also_reads": [] },
                ],
                "areas": { "read": ["contacts"], "write": ["contacts"] },
            } })
        } else {
            match request["command"].as_str().unwrap_or_default() {
                "list_contacts" => json!({ "id": id, "ok": [{ "id": "c-1", "name": "Shop" }] }),
                "create_contact" => {
                    json!({ "id": id, "ok": { "id": "c-2", "name": request["args"]["input"]["name"] } })
                }
                "delete_contact" => {
                    json!({ "id": id, "error": { "code": "AGENT_REFUSED", "message": "the owner refused" } })
                }
                name => {
                    json!({ "id": id, "error": { "code": "UNKNOWN_COMMAND", "message": format!("no command `{name}`") } })
                }
            }
        };
        write_frame(&mut stream, &answer);
    }
}

struct Stand {
    root: tempfile::TempDir,
    state: Arc<AppState>,
    socket_dir: PathBuf,
}

impl Stand {
    fn start() -> Self {
        let root = tempfile::tempdir().unwrap();
        let socket_dir = root.path().join("run/kopek-dev");
        std::fs::create_dir_all(&socket_dir).unwrap();
        let socket = socket_dir.join(format!("agent-{}.sock", std::process::id()));
        let listener = UnixListener::bind(&socket).unwrap();
        let state = Arc::new(AppState::default());
        let shared = Arc::clone(&state);
        let path = socket.to_string_lossy().into_owned();
        std::thread::spawn(move || {
            for (count, stream) in listener.incoming().enumerate() {
                let Ok(stream) = stream else { continue };
                let state = Arc::clone(&shared);
                let path = path.clone();
                let nonce = [u8::try_from(count % 251).unwrap(); 32];
                std::thread::spawn(move || serve(stream, &state, &path, nonce));
            }
        });
        Self {
            root,
            state,
            socket_dir,
        }
    }

    fn command(&self, args: &[&str]) -> Command {
        let home = self.root.path();
        let mut command = Command::new(env!("CARGO_BIN_EXE_kopek-dev-cli"));
        command
            .args(args)
            .env_clear()
            .env("XDG_RUNTIME_DIR", home.join("run"))
            .env("XDG_CONFIG_HOME", home.join("config"))
            .env("XDG_CACHE_HOME", home.join("cache"))
            .env("HOME", home)
            .env("LANG", "en_US.UTF-8");
        command
    }

    fn run(&self, args: &[&str]) -> Output {
        self.command(args).output().unwrap()
    }

    fn key_file(&self) -> PathBuf {
        self.root.path().join("config/kopek-cli/agents/helper.key")
    }
}

fn stdout(output: &Output) -> Value {
    serde_json::from_slice(&output.stdout).unwrap_or_else(|_| {
        panic!(
            "stdout is JSON: {}",
            String::from_utf8_lossy(&output.stdout)
        )
    })
}

fn stderr_code(output: &Output) -> String {
    let text = String::from_utf8_lossy(&output.stderr);
    let last = text.lines().last().unwrap_or_default();
    let error: Value = serde_json::from_str(last).unwrap_or_else(|_| panic!("stderr: {text}"));
    error["code"].as_str().unwrap().to_owned()
}

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o777
}

#[test]
fn an_agent_pairs_reads_writes_and_unpairs() {
    let stand = Stand::start();

    let before = stand.run(&["status"]);
    assert_eq!(before.status.code(), Some(0));
    let report = stdout(&before);
    assert_eq!(report["app_found"], true);
    assert_eq!(report["key"], false);
    assert_eq!(report["paired"], false);

    let paired = stand.run(&["pair", "--name", "helper", "--poll-ms", "50"]);
    let prompt = String::from_utf8_lossy(&paired.stderr);
    assert_eq!(paired.status.code(), Some(0), "{prompt}");
    assert!(prompt.contains("Code: 123456"), "{prompt}");
    assert!(prompt.contains("Settings › Security › Agents"), "{prompt}");
    assert_eq!(stdout(&paired)["agent"], AGENT);
    assert_eq!(mode(&stand.key_file()), 0o600);
    assert_eq!(mode(stand.key_file().parent().unwrap()), 0o700);

    let listed = stand.run(&["call", "list_contacts"]);
    assert_eq!(listed.status.code(), Some(0));
    assert_eq!(stdout(&listed)[0]["name"], "Shop");

    let created = stand.run(&[
        "call",
        "create_contact",
        "--args",
        r#"{"input":{"name":"Bakery","kind":"company"}}"#,
    ]);
    assert_eq!(created.status.code(), Some(0));
    assert_eq!(stdout(&created)["name"], "Bakery");

    let refused = stand.run(&["call", "delete_contact", "--args", r#"{"id":"c-1"}"#]);
    assert_eq!(refused.status.code(), Some(3));
    assert_eq!(stderr_code(&refused), "AGENT_REFUSED");

    let unknown = stand.run(&["call", "no_such_command"]);
    assert_eq!(unknown.status.code(), Some(5));
    assert_eq!(stderr_code(&unknown), "UNKNOWN_COMMAND");
    let bad_args = stand.run(&["call", "list_contacts", "--args", "[1]"]);
    assert_eq!(bad_args.status.code(), Some(5));

    let commands = stand.run(&["commands"]);
    assert_eq!(stdout(&commands)["commands"][1]["name"], "list_contacts");
    let described = stand.run(&["describe", "list_contacts"]);
    assert_eq!(stdout(&described)["access"], "read");
    assert_eq!(
        stand.run(&["describe", "change_password"]).status.code(),
        Some(5)
    );

    let report = stdout(&stand.run(&["status"]));
    assert_eq!(report["paired"], true);
    assert_eq!(report["vault_open"], true);
    assert_eq!(report["areas"]["write"], json!(["contacts"]));

    // A second live instance of our own user (a child that sleeps): choose one.
    // Pid 1 runs too, but as another user: never ours.
    let mut other = std::process::Command::new("sleep")
        .arg("30")
        .spawn()
        .unwrap();
    let other_socket = stand.socket_dir.join(format!("agent-{}.sock", other.id()));
    std::fs::write(&other_socket, b"").unwrap();
    std::fs::write(stand.socket_dir.join("agent-1.sock"), b"").unwrap();
    let several = stand.run(&["call", "list_contacts"]);
    assert_eq!(several.status.code(), Some(5));
    let own = std::process::id().to_string();
    let chosen = stand.run(&["call", "list_contacts", "--instance", &own]);
    assert_eq!(chosen.status.code(), Some(0));
    let not_ours = stand.run(&["call", "list_contacts", "--instance", "1"]);
    assert_eq!(not_ours.status.code(), Some(1), "pid 1 is not our app");
    std::fs::remove_file(stand.socket_dir.join("agent-1.sock")).unwrap();
    std::fs::remove_file(&other_socket).unwrap();
    other.kill().unwrap();
    other.wait().unwrap();

    stand.state.locked.store(true, Ordering::SeqCst);
    let locked = stand.run(&["call", "list_contacts"]);
    assert_eq!(locked.status.code(), Some(4));
    assert_eq!(stderr_code(&locked), "REQUIRES_UNLOCK");
    assert_eq!(stdout(&stand.run(&["status"]))["vault_open"], false);
    stand.state.locked.store(false, Ordering::SeqCst);

    std::fs::set_permissions(stand.key_file(), std::fs::Permissions::from_mode(0o644)).unwrap();
    let loose = stand.run(&["call", "list_contacts"]);
    assert_eq!(stderr_code(&loose), "KEY_MODE");
    std::fs::set_permissions(stand.key_file(), std::fs::Permissions::from_mode(0o600)).unwrap();

    let unpaired = stand.run(&["unpair"]);
    assert_eq!(unpaired.status.code(), Some(0));
    assert!(!stand.key_file().exists());
    let gone = stand.run(&["call", "list_contacts"]);
    assert_eq!(gone.status.code(), Some(2));
    assert_eq!(stderr_code(&gone), "NOT_PAIRED");
}

#[test]
fn no_running_app_is_an_error_with_exit_code_one() {
    let stand = Stand::start();
    std::fs::remove_dir_all(&stand.socket_dir).unwrap();
    let output = stand.run(&["pair", "--name", "helper"]);
    assert_eq!(output.status.code(), Some(1));
    assert_eq!(stderr_code(&output), "APP_NOT_FOUND");
}

#[test]
fn an_assistant_calls_the_app_through_mcp() {
    use std::io::{BufRead, BufReader};
    use std::process::Stdio;

    let stand = Stand::start();
    assert_eq!(
        stand
            .run(&["pair", "--name", "helper", "--poll-ms", "50"])
            .status
            .code(),
        Some(0)
    );
    let mut server = stand
        .command(&["mcp"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = server.stdin.take().unwrap();
    let mut output = BufReader::new(server.stdout.take().unwrap()).lines();
    let mut ask = |id: u64, method: &str, params: Value| -> Value {
        let request = json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params });
        writeln!(input, "{request}").unwrap();
        let answer: Value = serde_json::from_str(&output.next().unwrap().unwrap()).unwrap();
        assert_eq!(answer["id"], id);
        answer["result"].clone()
    };

    let hello = ask(1, "initialize", json!({ "protocolVersion": "2025-11-25" }));
    assert_eq!(hello["serverInfo"]["name"], "kopek-dev-cli");
    let contacts = ask(
        2,
        "tools/call",
        json!({ "name": "call", "arguments": { "command": "list_contacts" } }),
    );
    assert_eq!(contacts["isError"], false);
    assert!(
        contacts["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("Shop")
    );
    let refused = ask(
        3,
        "tools/call",
        json!({ "name": "call", "arguments": { "command": "delete_contact", "args": { "id": "c-1" } } }),
    );
    assert_eq!(refused["isError"], true);
    assert!(
        refused["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("AGENT_REFUSED")
    );
    let found = ask(
        4,
        "tools/call",
        json!({ "name": "commands", "arguments": { "search": "list" } }),
    );
    let found: Value = serde_json::from_str(found["content"][0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(found["commands"].as_array().unwrap().len(), 1);

    // The vault locks and opens again while the server runs: the next call just connects anew.
    stand.state.locked.store(true, Ordering::SeqCst);
    let locked = ask(5, "tools/call", json!({ "name": "accounts" }));
    assert!(
        locked["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("REQUIRES_UNLOCK")
    );
    stand.state.locked.store(false, Ordering::SeqCst);
    let status = ask(6, "tools/call", json!({ "name": "status" }));
    assert!(
        status["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("\"vault_open\":true")
    );

    drop(input);
    assert_eq!(
        server.wait().unwrap().code(),
        Some(0),
        "the server ends with its input"
    );
}
