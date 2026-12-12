//! The wire, as the app's `agent_socket/protocol.rs` speaks it: a big-endian
//! `u32` length and that many bytes of JSON. Requests are
//! `{"id", "command", "args"}` or `{"id", "op"}`; answers are
//! `{"id", "ok": value}` or `{"id", "error": {"code", "message"}}`.

use std::io::{self, Read, Write};

use serde_json::{Value, json};

use crate::error::CliError;

/// The largest request the app reads.
pub const MAX_REQUEST: usize = 1024 * 1024;
/// The largest answer the app writes.
pub const MAX_RESPONSE: u32 = 16 * 1024 * 1024;

/// One frame around `body`.
pub fn encode(body: &[u8]) -> Result<Vec<u8>, CliError> {
    if body.len() > MAX_REQUEST {
        return Err(CliError::new(
            "BAD_ARGS",
            format!("a request of {} bytes is over {MAX_REQUEST}", body.len()),
        ));
    }
    let length = u32::try_from(body.len()).unwrap_or(u32::MAX);
    let mut frame = Vec::with_capacity(4 + body.len());
    frame.extend_from_slice(&length.to_be_bytes());
    frame.extend_from_slice(body);
    Ok(frame)
}

/// Write `value` as one frame.
pub fn send(writer: &mut impl Write, value: &Value) -> Result<(), CliError> {
    let body =
        serde_json::to_vec(value).map_err(|error| CliError::new("UNKNOWN", error.to_string()))?;
    let frame = encode(&body)?;
    writer
        .write_all(&frame)
        .and_then(|()| writer.flush())
        .map_err(|error| io_error(&error))
}

/// Read one frame and parse it as JSON.
pub fn receive(reader: &mut impl Read) -> Result<Value, CliError> {
    let mut header = [0u8; 4];
    reader
        .read_exact(&mut header)
        .map_err(|error| io_error(&error))?;
    let length = u32::from_be_bytes(header);
    if length > MAX_RESPONSE {
        return Err(CliError::new(
            "BAD_ANSWER",
            format!("an answer of {length} bytes is over {MAX_RESPONSE}"),
        ));
    }
    let mut body = vec![0u8; length as usize];
    reader
        .read_exact(&mut body)
        .map_err(|error| io_error(&error))?;
    serde_json::from_slice(&body)
        .map_err(|error| CliError::new("BAD_ANSWER", format!("the answer is not JSON: {error}")))
}

/// The answer's value, or its error.
pub fn result(answer: &Value) -> Result<Value, CliError> {
    if let Some(error) = answer.get("error") {
        return Err(CliError::from_answer(error));
    }
    answer
        .get("ok")
        .cloned()
        .ok_or_else(|| CliError::new("BAD_ANSWER", "the answer has neither `ok` nor `error`"))
}

/// A call of `command`.
pub fn call_request(id: u64, command: &str, args: &Value) -> Value {
    json!({ "id": id, "command": command, "args": args })
}

/// An op (`commands`).
pub fn op_request(id: u64, op: &str) -> Value {
    json!({ "id": id, "op": op })
}

fn io_error(error: &io::Error) -> CliError {
    match error.kind() {
        io::ErrorKind::WouldBlock | io::ErrorKind::TimedOut => CliError::new(
            "CLIENT_TIMEOUT",
            "the app did not answer in time (raise --timeout)",
        ),
        io::ErrorKind::UnexpectedEof
        | io::ErrorKind::BrokenPipe
        | io::ErrorKind::ConnectionReset => {
            CliError::new("CONNECTION_CLOSED", "the app closed the connection")
        }
        _ => CliError::new("IO", error.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use super::*;

    /// The app's test `a_frame_round_trips` sends this body; the bytes are the vector.
    const REQUEST_VECTOR: &[u8] =
        b"\x00\x00\x00\x2c{\"id\":1,\"command\":\"list_contacts\",\"args\":{}}";

    #[test]
    fn a_request_encodes_to_the_shared_vector() {
        let body = &REQUEST_VECTOR[4..];
        assert_eq!(encode(body).unwrap(), REQUEST_VECTOR);
        let parsed: Value = serde_json::from_slice(body).unwrap();
        assert_eq!(parsed, call_request(1, "list_contacts", &json!({})));
        assert_eq!(
            serde_json::to_string(&op_request(2, "commands")).unwrap(),
            r#"{"id":2,"op":"commands"}"#
        );
    }

    #[test]
    fn answers_decode_to_values_or_errors() {
        let ok = b"\x00\x00\x00\x13{\"id\":1,\"ok\":[1,2]}";
        assert_eq!(
            result(&receive(&mut Cursor::new(ok.to_vec())).unwrap()).unwrap(),
            json!([1, 2])
        );
        let refused =
            br#"{"id":null,"error":{"code":"AGENT_UNKNOWN","message":"this agent is not paired"}}"#;
        let framed = encode(refused).unwrap();
        let error = result(&receive(&mut Cursor::new(framed)).unwrap()).unwrap_err();
        assert_eq!(error.code, "AGENT_UNKNOWN");
        assert_eq!(error.message, "this agent is not paired");
        assert_eq!(result(&json!({ "id": 1 })).unwrap_err().code, "BAD_ANSWER");
    }

    #[test]
    fn cut_or_oversized_frames_are_errors() {
        assert_eq!(
            receive(&mut Cursor::new(vec![0, 0])).unwrap_err().code,
            "CONNECTION_CLOSED"
        );
        let mut cut = encode(b"{\"id\":1}").unwrap();
        cut.truncate(cut.len() - 2);
        assert_eq!(
            receive(&mut Cursor::new(cut)).unwrap_err().code,
            "CONNECTION_CLOSED"
        );
        let huge = (MAX_RESPONSE + 1).to_be_bytes().to_vec();
        assert_eq!(
            receive(&mut Cursor::new(huge)).unwrap_err().code,
            "BAD_ANSWER"
        );
        let not_json = encode(b"\xff\xfe").unwrap();
        assert_eq!(
            receive(&mut Cursor::new(not_json)).unwrap_err().code,
            "BAD_ANSWER"
        );
        assert_eq!(
            encode(&vec![b' '; MAX_REQUEST + 1]).unwrap_err().code,
            "BAD_ARGS"
        );
    }
}
