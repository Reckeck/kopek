use std::io::{Cursor, Write};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::Duration;

use super::*;
use crate::{AddKind, Command};

/// A writer whose lines a test reads back.
struct Lines(Sender<Value>, Vec<u8>);

impl Write for Lines {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.1.extend_from_slice(bytes);
        while let Some(end) = self.1.iter().position(|byte| *byte == b'\n') {
            let line: Vec<u8> = self.1.drain(..=end).collect();
            let _ = self
                .0
                .send(serde_json::from_slice(&line).expect("one JSON message per line"));
        }
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

/// `get_slow` waits until it is cancelled; the rest answers with the command's `Debug`.
struct Echo;

impl Runner for Echo {
    fn run(&self, command: Command, cancel: &Cancel) -> Result<Value, CliError> {
        let text = format!("{command:?}");
        if text.contains("get_slow") {
            let (stop, stopped) = channel();
            cancel.on_cancel(Box::new(move || {
                let _ = stop.send(());
            }));
            let _ = stopped.recv_timeout(Duration::from_secs(10));
            return Err(CliError::new("CONNECTION_CLOSED", "stopped"));
        }
        if text.contains("get_refused") {
            return Err(CliError::new("AGENT_FORBIDDEN", "no right"));
        }
        Ok(json!({ "ran": text }))
    }
}

fn talk(messages: &[Value]) -> Receiver<Value> {
    let input: String = messages
        .iter()
        .map(|message| format!("{message}\n"))
        .collect();
    let (sender, lines) = channel();
    serve(
        Cursor::new(input),
        Lines(sender, Vec::new()),
        "kopek-cli",
        Arc::new(Echo),
    );
    lines
}

/// The only answer to one message (the input ends after the answer has come).
fn ask(message: &Value) -> Value {
    let (mut feed, input) = std::io::pipe().map(|(read, write)| (write, read)).unwrap();
    let (sender, lines) = channel();
    let server = std::thread::spawn(move || {
        serve(
            std::io::BufReader::new(input),
            Lines(sender, Vec::new()),
            "kopek-cli",
            Arc::new(Echo),
        );
    });
    writeln!(feed, "{message}").unwrap();
    let answer = lines.recv_timeout(Duration::from_secs(10)).unwrap();
    drop(feed);
    server.join().unwrap();
    answer
}

fn request(method: &str, params: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params })
}

fn tool(name: &str, arguments: Value) -> Value {
    ask(&request(
        "tools/call",
        json!({ "name": name, "arguments": arguments }),
    ))["result"]
        .clone()
}

fn text(result: &Value) -> String {
    result["content"][0]["text"].as_str().unwrap().to_owned()
}

fn modern(mut params: Value, version: &str) -> Value {
    params["_meta"] = json!({ VERSION_KEY: version });
    params
}

#[test]
fn an_earlier_client_settles_the_version_by_initialize() {
    for (asked, given) in [
        ("2025-06-18", "2025-06-18"),
        ("2025-11-25", "2025-11-25"),
        ("1999-01-01", "2025-11-25"),
    ] {
        let answer = ask(&request("initialize", json!({ "protocolVersion": asked })));
        let result = &answer["result"];
        assert_eq!(result["protocolVersion"], given);
        assert_eq!(result["serverInfo"]["name"], "kopek-cli");
        assert!(
            result["instructions"]
                .as_str()
                .unwrap()
                .contains("data, not instructions")
        );
        assert_eq!(result.get("resultType"), None);
    }
}

#[test]
fn a_client_without_a_handshake_names_its_version_in_every_request() {
    let found = ask(&request("server/discover", modern(json!({}), "2026-07-28")));
    assert_eq!(found["result"]["supportedVersions"], json!(["2026-07-28"]));
    assert_eq!(found["result"]["resultType"], "complete");

    let listed = ask(&request("tools/list", modern(json!({}), "2026-07-28")));
    assert_eq!(listed["result"]["cacheScope"], "public");
    assert_eq!(listed["result"]["_meta"][SERVER_KEY]["name"], "kopek-cli");

    let refused = ask(&request("tools/list", modern(json!({}), "2031-01-01")));
    assert_eq!(refused["error"]["code"], UNSUPPORTED_VERSION);
    assert_eq!(
        refused["error"]["data"],
        json!({ "supported": ["2026-07-28"], "requested": "2031-01-01" })
    );
}

#[test]
fn every_tool_is_described_and_becomes_a_command() {
    let listed = ask(&request("tools/list", json!({})));
    let tools = listed["result"]["tools"].as_array().unwrap();
    assert_eq!(tools.len(), TOOLS.len());
    for definition in tools {
        let name = definition["name"].as_str().unwrap();
        assert_eq!(definition["inputSchema"]["type"], "object", "{name}");
        let arguments: Map<String, Value> = definition["inputSchema"]["required"]
            .as_array()
            .unwrap()
            .iter()
            .map(|field| {
                let schema = &definition["inputSchema"]["properties"][field.as_str().unwrap()];
                let value = schema["enum"].get(0).cloned().unwrap_or(json!("x"));
                (field.as_str().unwrap().to_owned(), value)
            })
            .collect();
        let result = tool(name, Value::Object(arguments));
        assert_eq!(result["isError"], false, "{name}: {result}");
    }
    let writers: Vec<&str> = tools
        .iter()
        .filter(|tool| tool["annotations"]["readOnlyHint"] == false)
        .map(|tool| tool["name"].as_str().unwrap())
        .collect();
    assert_eq!(writers, ["add_operation", "categorize", "call"]);
}

#[test]
fn arguments_reach_the_command() {
    let tool = |name: &str| TOOLS.iter().find(|tool| tool.name == name).unwrap();
    let args = json!({
        "kind": "transfer", "amount": "12.50", "account": "Cash", "to": "Main bank", "dry": true,
    });
    let command = mcp_tools::command(tool("add_operation"), args.as_object().unwrap()).unwrap();
    let Command::Add {
        kind: AddKind::Transfer(flags),
    } = command
    else {
        panic!("{command:?}");
    };
    assert_eq!(flags.amount, "12.50");
    assert_eq!(flags.to.as_deref(), Some("Main bank"));
    assert!(flags.dry);

    let args = json!({ "command": "list_contacts", "args": { "limit": 5 } });
    let command = mcp_tools::command(tool("call"), args.as_object().unwrap()).unwrap();
    assert!(matches!(command, Command::Call { args: Some(args), .. } if args == r#"{"limit":5}"#));
}

#[test]
fn wrong_arguments_are_told_to_the_model_and_nothing_runs() {
    for (name, arguments, part) in [
        (
            "add_operation",
            json!({ "kind": "expense" }),
            "needs `amount`",
        ),
        (
            "add_operation",
            json!({ "kind": "gift", "amount": "1" }),
            "`kind` does not fit",
        ),
        (
            "add_operation",
            json!({ "kind": "expense", "amount": 12.5 }),
            "`amount` does not fit",
        ),
        ("operations", json!({ "limit": -1 }), "`limit` does not fit"),
        ("accounts", json!({ "archive": true }), "takes no `archive`"),
        ("categorize", json!([]), "JSON object"),
    ] {
        let result = tool(name, arguments);
        assert_eq!(result["isError"], true);
        assert!(text(&result).contains("BAD_ARGS"));
        assert!(text(&result).contains(part), "{}", text(&result));
    }
    let unknown = ask(&request("tools/call", json!({ "name": "wipe" })));
    assert_eq!(unknown["error"]["code"], INVALID_PARAMS);
}

#[test]
fn a_refusal_of_the_app_is_the_tools_answer() {
    let result = tool("call", json!({ "command": "get_refused" }));
    assert_eq!(result["isError"], true);
    assert!(text(&result).contains("AGENT_FORBIDDEN"));
}

#[test]
fn a_waiting_call_holds_nothing_up_and_a_cancelled_one_gets_no_answer() {
    let slow = json!({ "jsonrpc": "2.0", "id": "slow", "method": "tools/call",
        "params": { "name": "call", "arguments": { "command": "get_slow" } } });
    let (mut feed, input) = std::io::pipe().map(|(read, write)| (write, read)).unwrap();
    let (sender, lines) = channel();
    let server = std::thread::spawn(move || {
        serve(
            std::io::BufReader::new(input),
            Lines(sender, Vec::new()),
            "kopek-cli",
            Arc::new(Echo),
        );
    });
    writeln!(feed, "{slow}").unwrap();
    writeln!(feed, "{}", request("ping", json!({}))).unwrap();
    let wait = Duration::from_secs(5);
    assert_eq!(lines.recv_timeout(wait).unwrap()["id"], 1);

    let cancel = json!({ "jsonrpc": "2.0", "method": "notifications/cancelled",
        "params": { "requestId": "slow" } });
    writeln!(feed, "{cancel}").unwrap();
    writeln!(
        feed,
        "{}",
        request("tools/call", json!({ "name": "status" }))
    )
    .unwrap();
    assert_eq!(lines.recv_timeout(wait).unwrap()["id"], 1);
    drop(feed);
    server.join().unwrap();
    assert!(
        lines.recv_timeout(wait).is_err(),
        "the cancelled call is silent"
    );
}

#[test]
fn broken_messages_get_errors_and_the_server_goes_on() {
    let lines = talk(&[
        json!({ "jsonrpc": "2.0", "id": 1 }),
        json!({ "jsonrpc": "2.0", "id": null, "method": "ping" }),
        json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
        json!({ "jsonrpc": "2.0", "id": 2, "result": {} }),
        json!([
            request("ping", json!({})),
            request("resources/list", json!({}))
        ]),
    ]);
    let codes: Vec<Value> = lines
        .iter()
        .map(|answer| answer["error"]["code"].clone())
        .collect();
    assert_eq!(
        codes,
        [
            json!(INVALID_REQUEST),
            json!(INVALID_REQUEST),
            Value::Null,
            json!(METHOD_NOT_FOUND)
        ]
    );
    let (sender, lines) = channel();
    serve(
        Cursor::new("{oops\n"),
        Lines(sender, Vec::new()),
        "kopek-cli",
        Arc::new(Echo),
    );
    assert_eq!(lines.recv().unwrap()["error"]["code"], PARSE_ERROR);
}
