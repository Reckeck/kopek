//! The wire: frames of a big-endian `u32` length and that many bytes of JSON.
//!
//! Request `{"id", "command", "args"}`; answer `{"id", "ok": value}` or
//! `{"id", "error": {"code", "message"}}`. Nothing here panics on any input:
//! a frame over the limit, a cut frame, bytes that are not UTF-8 or JSON
//! nested too deep end in an error (the connection is closed after a frame
//! error, since the stream cannot be resynchronised).

use std::io::{self, Read, Write};

use serde::Serialize;
use serde_json::{Value, json};

/// The largest request frame.
pub const MAX_REQUEST: u32 = 1024 * 1024;
/// The largest answer frame.
pub const MAX_RESPONSE: usize = 16 * 1024 * 1024;

/// An error answered to the agent: `code` is the app's (`"CODE: message"`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CallError {
    pub code: String,
    pub message: String,
}

impl CallError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
}

/// Why a frame could not be read.
#[derive(Debug)]
pub enum FrameError {
    /// The peer closed the connection between frames.
    Closed,
    /// The announced length is over the limit.
    TooLarge(u32),
    /// Cut short, timed out or another read error.
    Io,
}

/// Read one frame of at most `max` bytes.
pub fn read_frame(reader: &mut impl Read, max: u32) -> Result<Vec<u8>, FrameError> {
    let mut header = [0u8; 4];
    let mut filled = 0;
    while filled < header.len() {
        match reader.read(&mut header[filled..]) {
            Ok(0) if filled == 0 => return Err(FrameError::Closed),
            Ok(0) => return Err(FrameError::Io),
            Ok(count) => filled += count,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => {}
            Err(_) => return Err(FrameError::Io),
        }
    }
    let length = u32::from_be_bytes(header);
    if length > max {
        return Err(FrameError::TooLarge(length));
    }
    let mut body = vec![0u8; length as usize];
    reader.read_exact(&mut body).map_err(|_| FrameError::Io)?;
    Ok(body)
}

/// Write one frame.
pub fn write_frame(writer: &mut impl Write, body: &[u8]) -> io::Result<()> {
    let length = u32::try_from(body.len())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "frame too large"))?;
    writer.write_all(&length.to_be_bytes())?;
    writer.write_all(body)?;
    writer.flush()
}

/// One call of an agent.
#[derive(Debug, Clone, PartialEq)]
pub struct Request {
    pub id: Value,
    pub command: String,
    pub args: Value,
}

/// The longest command name taken (the longest in the table is far shorter).
const MAX_COMMAND_NAME: usize = 128;

/// Parse a request frame. `Err` carries the id when one could be read.
pub fn parse_request(body: &[u8]) -> Result<Request, (Value, CallError)> {
    let bad = |id: Value, message: &str| (id, CallError::new("BAD_REQUEST", message));
    let value: Value = serde_json::from_slice(body)
        .map_err(|error| bad(Value::Null, &format!("not JSON: {error}")))?;
    let Value::Object(mut object) = value else {
        return Err(bad(Value::Null, "a request is a JSON object"));
    };
    let id = match object.remove("id") {
        Some(id @ (Value::Number(_) | Value::String(_))) => id,
        _ => return Err(bad(Value::Null, "`id` is a number or a string")),
    };
    if id
        .as_str()
        .is_some_and(|text| text.len() > MAX_COMMAND_NAME)
    {
        return Err(bad(Value::Null, "`id` is too long"));
    }
    let command = match object.remove("command") {
        Some(Value::String(name)) if !name.is_empty() && name.len() <= MAX_COMMAND_NAME => name,
        _ => return Err(bad(id, "`command` is a command name")),
    };
    let args = match object.remove("args") {
        None | Some(Value::Null) => json!({}),
        Some(args @ Value::Object(_)) => args,
        Some(_) => return Err(bad(id, "`args` is an object")),
    };
    Ok(Request { id, command, args })
}

/// A frame `{"id", "op"}` instead of a call: the op's name and the id, or
/// `None` when the frame has no `op` (then it is a call).
pub fn parse_op(body: &[u8]) -> Option<(Value, String)> {
    let value: Value = serde_json::from_slice(body).ok()?;
    let op = value.get("op")?.as_str()?.to_owned();
    let id = match value.get("id") {
        Some(id @ (Value::Number(_) | Value::String(_))) => id.clone(),
        _ => Value::Null,
    };
    Some((id, op))
}

/// The answer frame's body. An answer over [`MAX_RESPONSE`] becomes an error.
pub fn encode_response(id: &Value, result: &Result<Value, CallError>) -> Vec<u8> {
    let body = match result {
        Ok(value) => json!({ "id": id, "ok": value }),
        Err(error) => json!({ "id": id, "error": error }),
    };
    let bytes = serde_json::to_vec(&body).unwrap_or_default();
    if bytes.len() <= MAX_RESPONSE {
        return bytes;
    }
    let too_large = CallError::new(
        "RESPONSE_TOO_LARGE",
        format!("the answer is over {MAX_RESPONSE} bytes"),
    );
    serde_json::to_vec(&json!({ "id": id, "error": too_large })).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use proptest::prelude::*;

    use super::*;

    fn framed(body: &[u8]) -> Vec<u8> {
        let mut out = vec![];
        write_frame(&mut out, body).unwrap();
        out
    }

    #[test]
    fn a_frame_round_trips() {
        let body = br#"{"id":1,"command":"list_contacts","args":{}}"#;
        let read = read_frame(&mut Cursor::new(framed(body)), MAX_REQUEST).unwrap();
        assert_eq!(read, body);
        let request = parse_request(&read).unwrap();
        assert_eq!(request.command, "list_contacts");
        assert_eq!(request.id, json!(1));
    }

    #[test]
    fn a_frame_over_the_limit_is_refused_before_it_is_read() {
        let huge = u32::MAX.to_be_bytes();
        assert!(matches!(
            read_frame(&mut Cursor::new(huge.to_vec()), MAX_REQUEST),
            Err(FrameError::TooLarge(u32::MAX))
        ));
        let just_over = (MAX_REQUEST + 1).to_be_bytes();
        assert!(matches!(
            read_frame(&mut Cursor::new(just_over.to_vec()), MAX_REQUEST),
            Err(FrameError::TooLarge(_))
        ));
    }

    #[test]
    fn cut_frames_are_errors() {
        assert!(matches!(
            read_frame(&mut Cursor::new(vec![]), MAX_REQUEST),
            Err(FrameError::Closed)
        ));
        assert!(matches!(
            read_frame(&mut Cursor::new(vec![0, 0]), MAX_REQUEST),
            Err(FrameError::Io)
        ));
        let mut cut = framed(b"{\"id\":1}");
        cut.truncate(cut.len() - 2);
        assert!(matches!(
            read_frame(&mut Cursor::new(cut), MAX_REQUEST),
            Err(FrameError::Io)
        ));
    }

    #[test]
    fn bad_bodies_are_bad_requests() {
        let code = |body: &[u8]| parse_request(body).unwrap_err().1.code;
        assert_eq!(code(&[0xff, 0xfe, 0x00]), "BAD_REQUEST");
        assert_eq!(code(b"[1,2]"), "BAD_REQUEST");
        assert_eq!(code(br#"{"command":"x"}"#), "BAD_REQUEST");
        assert_eq!(code(br#"{"id":{},"command":"x"}"#), "BAD_REQUEST");
        assert_eq!(code(br#"{"id":1,"command":""}"#), "BAD_REQUEST");
        assert_eq!(code(br#"{"id":1,"command":"x","args":[1]}"#), "BAD_REQUEST");
        let (id, _) = parse_request(br#"{"id":"a","command":7}"#).unwrap_err();
        assert_eq!(id, json!("a"), "the id is kept when it could be read");
    }

    #[test]
    fn json_nested_deeper_than_the_parser_allows_is_an_error() {
        let depth = 100_000;
        let mut body = "[".repeat(depth);
        body.push_str(&"]".repeat(depth));
        assert!(parse_request(body.as_bytes()).is_err());
        let nested_args = format!(
            r#"{{"id":1,"command":"x","args":{{"a":{}{}}}}}"#,
            "[".repeat(depth),
            "]".repeat(depth)
        );
        assert!(parse_request(nested_args.as_bytes()).is_err());
    }

    #[test]
    fn an_answer_over_the_limit_becomes_an_error() {
        let big = Value::String("x".repeat(MAX_RESPONSE));
        let body = encode_response(&json!(1), &Ok(big));
        let answer: Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(answer["error"]["code"], "RESPONSE_TOO_LARGE");
    }

    #[test]
    fn an_op_frame_is_told_from_a_call() {
        assert_eq!(
            parse_op(br#"{"id":3,"op":"commands"}"#),
            Some((json!(3), "commands".to_owned()))
        );
        assert_eq!(parse_op(br#"{"id":3,"command":"list_contacts"}"#), None);
        assert_eq!(parse_op(b"not json"), None);
    }

    proptest! {
        #[test]
        fn any_bytes_never_panic(bytes in proptest::collection::vec(any::<u8>(), 0..512)) {
            if let Ok(body) = read_frame(&mut Cursor::new(&bytes), MAX_REQUEST) {
                let _ = parse_request(&body);
            }
            let _ = parse_request(&bytes);
        }

        #[test]
        fn any_framed_bytes_parse_or_fail_cleanly(bytes in proptest::collection::vec(any::<u8>(), 0..512)) {
            let body = read_frame(&mut Cursor::new(framed(&bytes)), MAX_REQUEST).unwrap();
            prop_assert_eq!(&body, &bytes);
            let _ = parse_request(&body);
        }
    }
}
