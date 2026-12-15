//! The built `kopek-dev-cli` against this crate's real agent socket server
//! (spec `vault-cli`, T8): the real pairing with the owner's code, the real
//! rights and the real «Разрешить» question, on a temp vault on the mock
//! runtime. The client finds the socket the way it finds a running app, in a
//! temp `XDG_RUNTIME_DIR`; its environment is cleared, so it never sees a real
//! instance or a real key. Invented data only.
//!
//! The client is another crate's binary (`CARGO_BIN_EXE_*` exists only for a
//! crate's own binaries), so the test builds it with cargo into its own target
//! directory, or takes `KOPEK_DEV_CLI=<path>`. That build is why it is ignored:
//!
//! ```text
//! cargo test -p trade-app --lib cli_e2e -- --ignored
//! ```

use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Output, Stdio};
use std::sync::Arc;
use std::time::{Duration, Instant};

use kopek_model::{AccessLevel, AgentRights as StoredRights};
use kopek_usecases::usecases::agent::pairing;
use serde_json::{Value, json};
use tauri::Manager;

use super::super::auth::VaultAuth;
use super::super::dispatch::Dispatcher;
use super::super::rights::VaultRights;
use super::{config, fixture};
use crate::commands::AppState;

pub(super) const DEVICE: &str = "device-e2e";

/// `kopek-dev-cli`: `KOPEK_DEV_CLI`, else built from `crates/kopek-cli` into
/// `<target>/kopek-cli-e2e` (a target directory of its own: the outer cargo
/// may still hold the main one).
pub(super) fn cli_binary() -> PathBuf {
    if let Some(path) = std::env::var_os("KOPEK_DEV_CLI") {
        return PathBuf::from(path);
    }
    let exe = std::env::current_exe().expect("test binary");
    // <target>/debug/deps/<test binary>
    let target = exe
        .ancestors()
        .nth(3)
        .expect("the target directory")
        .to_path_buf();
    let out = target.join("kopek-cli-e2e");
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR")).join("../kopek-cli/Cargo.toml");
    let status = Command::new(option_env!("CARGO").unwrap_or("cargo"))
        .args([
            "build",
            "--quiet",
            "--bin",
            "kopek-dev-cli",
            "--manifest-path",
        ])
        .arg(&manifest)
        .arg("--target-dir")
        .arg(&out)
        .status()
        .expect("cargo build of kopek-cli");
    assert!(status.success(), "cargo build of kopek-dev-cli failed");
    out.join("debug/kopek-dev-cli")
}

/// The client with a cleared environment: only the temp runtime, config and home.
pub(super) struct Cli {
    pub(super) binary: PathBuf,
    pub(super) root: PathBuf,
}

impl Cli {
    pub(super) fn command(&self, args: &[&str]) -> Command {
        let mut command = Command::new(&self.binary);
        command
            .env_clear()
            .env("XDG_RUNTIME_DIR", &self.root)
            .env("XDG_CONFIG_HOME", self.root.join("config"))
            .env("XDG_CACHE_HOME", self.root.join("cache"))
            .env("HOME", self.root.join("home"))
            .env("LANG", "en_US.UTF-8")
            .args(["--timeout", "20"])
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        command
    }

    pub(super) fn spawn(&self, args: &[&str]) -> Child {
        self.command(args).spawn().expect("kopek-dev-cli runs")
    }

    pub(super) fn run(&self, args: &[&str]) -> Output {
        finished(self.spawn(args), args)
    }

    /// stdout as JSON, the call having succeeded.
    pub(super) fn ok(&self, args: &[&str]) -> Value {
        json_of(&self.run(args), args)
    }
}

/// Waits for the client with a deadline: a hung client fails the test instead of hanging it.
pub(super) fn finished(mut child: Child, what: &[&str]) -> Output {
    let deadline = Instant::now() + Duration::from_secs(40);
    while child.try_wait().expect("wait").is_none() {
        if Instant::now() > deadline {
            let _ = child.kill();
            let _ = child.wait();
            panic!("kopek-dev-cli {what:?} did not finish");
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    child.wait_with_output().expect("output")
}

pub(super) fn json_of(output: &Output, what: &[&str]) -> Value {
    assert!(
        output.status.success(),
        "kopek-dev-cli {what:?}: {:?}\n{}",
        output.status.code(),
        String::from_utf8_lossy(&output.stderr)
    );
    serde_json::from_slice(&output.stdout).expect("JSON on stdout")
}

/// The pairing code the client prints on stderr (`Code: 123456`), then the rest of stderr.
pub(super) fn pairing_code(child: &mut Child) -> String {
    let stderr = child.stderr.take().expect("stderr");
    let mut lines = BufReader::new(stderr).lines();
    let code = loop {
        let line = lines
            .next()
            .expect("the client printed no code")
            .expect("stderr");
        if let Some(code) = line.strip_prefix("Code: ") {
            break code.trim().to_owned();
        }
    };
    // Drain the rest so the client never blocks on a full pipe.
    std::thread::spawn(move || lines.for_each(drop));
    code
}

#[test]
#[ignore = "builds crates/kopek-cli with cargo; run with --ignored"]
fn the_built_client_pairs_reads_writes_and_deletes_through_the_real_server() {
    let fixture = fixture();
    let handle = fixture.app.handle().clone();
    {
        let state = fixture.app.state::<AppState>();
        let mut guard = state.vault.lock().unwrap();
        pairing::set_access_enabled(guard.as_mut().unwrap(), true).unwrap();
    }
    let dispatcher = Arc::new(Dispatcher {
        webview: fixture.dispatcher.webview.clone(),
        invoke_key: fixture.dispatcher.invoke_key.clone(),
        gate: Arc::clone(&fixture.dispatcher.gate),
        rights: Arc::new(VaultRights {
            app: handle.clone(),
            device_id: DEVICE.into(),
        }),
        batch: Arc::clone(&fixture.dispatcher.batch),
        call_timeout: Duration::from_secs(10),
        approvals: Arc::clone(&fixture.dispatcher.approvals),
        ask_timeout: Duration::from_secs(20),
    });
    let _server = super::AgentServer::start(
        &fixture.socket,
        dispatcher,
        Arc::new(VaultAuth {
            app: handle.clone(),
            device_id: DEVICE.into(),
        }),
        config(),
    )
    .expect("server");
    let cli = Cli {
        binary: cli_binary(),
        root: fixture.dir.path().to_path_buf(),
    };

    // Found, not paired.
    let before = cli.ok(&["status"]);
    assert_eq!(before["app_found"], true, "{before}");
    assert_eq!(before["instance"], std::process::id(), "{before}");
    assert_eq!(before["key"], false, "{before}");
    assert_eq!(before["paired"], false, "{before}");

    // The owner opens «Подключить агента»; the agent asks; the owner confirms the code.
    crate::commands::agents::open_window(&handle, Instant::now());
    let mut pairing = cli.spawn(&["pair", "--name", "claude", "--poll-ms", "50"]);
    let code = pairing_code(&mut pairing);
    assert_eq!(code.len(), 6, "{code}");
    let request = crate::commands::agents::take_confirmed(&handle, &code).expect("confirm");
    let agent = {
        let state = fixture.app.state::<AppState>();
        let mut guard = state.vault.lock().unwrap();
        pairing::add_agent(
            guard.as_mut().unwrap(),
            DEVICE,
            &request,
            chrono::Utc::now(),
        )
        .unwrap()
    };
    let paired = json_of(&finished(pairing, &["pair"]), &["pair"]);
    assert_eq!(paired["paired"], true, "{paired}");
    assert_eq!(paired["agent"], json!(agent.id), "{paired}");
    let key_file = fixture
        .dir
        .path()
        .join("config/kopek-cli/agents/claude.key");
    assert!(key_file.is_file());

    // Paired without rights: nothing is callable, a read is refused.
    let refused = cli.run(&["call", "list_contacts"]);
    assert_eq!(refused.status.code(), Some(2), "{refused:?}");
    assert!(
        String::from_utf8_lossy(&refused.stderr).contains("AGENT_FORBIDDEN"),
        "{refused:?}"
    );

    // The owner switches contacts on.
    {
        let state = fixture.app.state::<AppState>();
        let mut guard = state.vault.lock().unwrap();
        let rights = StoredRights {
            contacts: AccessLevel::ReadWrite,
            ..StoredRights::default()
        };
        pairing::set_rights(guard.as_mut().unwrap(), DEVICE, &agent.id, rights).unwrap();
    }
    let status = cli.ok(&["status"]);
    assert_eq!(status["paired"], true, "{status}");
    assert_eq!(status["vault_open"], true, "{status}");
    assert_eq!(status["agent"], json!(agent.id), "{status}");
    assert!(status["areas"].to_string().contains("contacts"), "{status}");
    let commands = cli.ok(&["commands"]);
    let names: Vec<&str> = commands["commands"]
        .as_array()
        .expect("commands")
        .iter()
        .filter_map(|row| row["command"].as_str().or_else(|| row["name"].as_str()))
        .collect();
    for wanted in ["list_contacts", "create_contact", "delete_contact"] {
        assert!(names.contains(&wanted), "{wanted} in {names:?}");
    }
    let described = cli.ok(&["describe", "delete_contact"]);
    assert!(described.to_string().contains("contacts"), "{described}");

    // A small write, then a read sees it.
    let created = cli.ok(&[
        "call",
        "create_contact",
        "--args",
        r#"{"input":{"name":"Corner Bakery","kind":"company","note":"","accounts":[]}}"#,
    ]);
    let id = created["id"].as_str().expect("contact id").to_owned();
    let listed = cli.ok(&["call", "list_contacts"]);
    assert!(
        listed
            .as_array()
            .expect("contacts")
            .iter()
            .any(|contact| contact["id"] == json!(id) && contact["name"] == "Corner Bakery"),
        "{listed}"
    );

    // A deletion asks the owner; the owner allows it.
    let args = json!({ "id": id }).to_string();
    let deleting = cli.spawn(&["call", "delete_contact", "--args", &args]);
    let approvals = Arc::clone(&fixture.app.state::<AppState>().agent_approvals);
    let deadline = Instant::now() + Duration::from_secs(20);
    let question = loop {
        if let Some(question) = approvals.list().into_iter().next() {
            break question;
        }
        assert!(Instant::now() < deadline, "the owner was never asked");
        std::thread::sleep(Duration::from_millis(20));
    };
    assert_eq!(question.command, "delete_contact");
    assert_eq!(question.agent_id, agent.id);
    assert_eq!(question.reason, "delete");
    assert!(approvals.answer(&question.id, true));
    let deleted = finished(deleting, &["call", "delete_contact"]);
    assert!(
        deleted.status.success(),
        "{:?}\n{}",
        deleted.status,
        String::from_utf8_lossy(&deleted.stderr)
    );
    let after = cli.ok(&["call", "list_contacts"]);
    assert!(
        !after.to_string().contains("Corner Bakery"),
        "the allowed deletion ran: {after}"
    );

    // Unpair deletes the local key; the client is no longer paired.
    let unpaired = cli.ok(&["unpair"]);
    assert!(unpaired.is_object(), "{unpaired}");
    assert!(!key_file.exists());
    let gone = cli.ok(&["status"]);
    assert_eq!(gone["key"], false, "{gone}");
    assert_eq!(gone["paired"], false, "{gone}");
}
