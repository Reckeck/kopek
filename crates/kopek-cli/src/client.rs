//! One connection to the app: the challenge, then a pair request (the app
//! answers the code and closes) or the signed hello and calls.

use std::os::unix::net::UnixStream;
use std::path::Path;
use std::time::Duration;

use serde_json::{Value, json};

use crate::auth::Challenge;
use crate::error::CliError;
use crate::frame;
use crate::key::AgentKey;

pub struct Connection {
    stream: UnixStream,
    pub challenge: Challenge,
    next_id: u64,
}

/// What the app answered a pair request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Offer {
    pub code: String,
    pub expires_in: u64,
}

/// What the app answered a good hello.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Welcome {
    pub agent: String,
    pub vault: String,
}

impl Connection {
    /// Connect and read the challenge. A locked vault is refused here.
    pub fn open(path: &Path, timeout: Duration) -> Result<Self, CliError> {
        let stream = UnixStream::connect(path).map_err(|error| {
            CliError::new(
                "APP_NOT_FOUND",
                format!("cannot connect to {}: {error}", path.display()),
            )
        })?;
        stream
            .set_read_timeout(Some(timeout))
            .and_then(|()| stream.set_write_timeout(Some(timeout)))
            .map_err(|error| CliError::new("IO", error.to_string()))?;
        let mut connection = Self {
            stream,
            challenge: Challenge {
                nonce: [0; 32],
                vault: String::new(),
                socket: String::new(),
            },
            next_id: 1,
        };
        let first = frame::result(&frame::receive(&mut connection.stream)?)?;
        connection.challenge = Challenge::parse(&first)?;
        Ok(connection)
    }

    fn exchange(&mut self, request: &Value) -> Result<Value, CliError> {
        frame::send(&mut self.stream, request)?;
        frame::result(&frame::receive(&mut self.stream)?)
    }

    /// Ask to be paired as `name`; the app shows the request and the code.
    pub fn pair(mut self, name: &str, key: &AgentKey) -> Result<Offer, CliError> {
        let answer = self.exchange(&json!({
            "op": "pair",
            "name": name,
            "public_key": key.public_key(),
        }))?;
        let offer = &answer["pairing"];
        Ok(Offer {
            code: offer["code"]
                .as_str()
                .ok_or_else(|| CliError::new("BAD_ANSWER", "the pairing answer has no code"))?
                .to_owned(),
            expires_in: offer["expires_in"].as_u64().unwrap_or(120),
        })
    }

    /// Prove the key. Named by the agent id when known, else by the public key.
    pub fn hello(&mut self, key: &AgentKey) -> Result<Welcome, CliError> {
        let signature = key.sign(&self.challenge.signed_message());
        let hello = match &key.agent {
            Some(agent) => json!({ "op": "hello", "agent": agent, "signature": signature }),
            None => {
                json!({ "op": "hello", "public_key": key.public_key(), "signature": signature })
            }
        };
        let welcome = self.exchange(&hello)?;
        Ok(Welcome {
            agent: welcome["agent"].as_str().unwrap_or_default().to_owned(),
            vault: welcome["vault"].as_str().unwrap_or_default().to_owned(),
        })
    }

    fn take_id(&mut self) -> u64 {
        let id = self.next_id;
        self.next_id += 1;
        id
    }

    /// Call `command`; the value it answered.
    pub fn call(&mut self, command: &str, args: &Value) -> Result<Value, CliError> {
        let id = self.take_id();
        self.exchange(&frame::call_request(id, command, args))
    }

    /// `{"op":"commands"}`: what this agent may call now and its areas.
    pub fn commands(&mut self) -> Result<Value, CliError> {
        let id = self.take_id();
        self.exchange(&frame::op_request(id, "commands"))
    }
}
