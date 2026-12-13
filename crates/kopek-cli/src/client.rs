//! One connection to the app: the challenge, then a pair request (the app
//! answers the code and closes) or the signed hello and calls.

use std::io;
use std::os::fd::AsRawFd;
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

/// Our own uid.
pub fn own_uid() -> u32 {
    // SAFETY: `getuid` cannot fail and touches no memory.
    unsafe { libc::getuid() }
}

/// The uid of the process that listens at the other end of `stream`.
#[cfg(any(target_os = "linux", target_os = "android"))]
pub fn peer_uid(stream: &UnixStream) -> io::Result<u32> {
    let mut credentials = libc::ucred {
        pid: 0,
        uid: u32::MAX,
        gid: u32::MAX,
    };
    let mut length = libc::socklen_t::try_from(std::mem::size_of::<libc::ucred>())
        .map_err(|_| io::Error::other("ucred size"))?;
    // SAFETY: the buffer and its length describe a valid `ucred`.
    let result = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            (&raw mut credentials).cast(),
            &mut length,
        )
    };
    if result != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(credentials.uid)
}

/// The uid of the process that listens at the other end of `stream`.
#[cfg(not(any(target_os = "linux", target_os = "android")))]
pub fn peer_uid(stream: &UnixStream) -> io::Result<u32> {
    let mut uid: libc::uid_t = libc::uid_t::MAX;
    let mut gid: libc::gid_t = libc::gid_t::MAX;
    // SAFETY: both pointers are valid for writing.
    let result = unsafe { libc::getpeereid(stream.as_raw_fd(), &mut uid, &mut gid) };
    if result != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(uid)
}

/// Whether the server is ours: its uid is known and equals ours.
pub fn server_is_ours(peer: io::Result<u32>, own: u32) -> bool {
    matches!(peer, Ok(uid) if uid == own)
}

fn not_trusted(why: String) -> CliError {
    CliError::new("APP_NOT_TRUSTED", why)
}

impl Connection {
    /// Connect and read the challenge. A locked vault is refused here. The
    /// server must run as our own OS user and name the socket we dialed in
    /// its challenge; anything else is not the app, so no key is used on it.
    pub fn open(path: &Path, timeout: Duration) -> Result<Self, CliError> {
        let stream = UnixStream::connect(path).map_err(|error| {
            CliError::new(
                "APP_NOT_FOUND",
                format!("cannot connect to {}: {error}", path.display()),
            )
        })?;
        if !server_is_ours(peer_uid(&stream), own_uid()) {
            return Err(not_trusted(format!(
                "{} is served by another OS user",
                path.display()
            )));
        }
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
        let dialed = path.to_string_lossy();
        if connection.challenge.socket != dialed {
            return Err(not_trusted(format!(
                "the server at {dialed} names another socket ({})",
                connection.challenge.socket
            )));
        }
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

#[cfg(test)]
mod tests {
    use std::os::unix::net::UnixListener;

    use super::*;

    /// A stand-in server that sends one challenge naming `socket` and closes.
    fn serving(path: &Path, socket: &str) -> std::thread::JoinHandle<()> {
        let listener = UnixListener::bind(path).unwrap();
        let socket = socket.to_owned();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let challenge = json!({ "id": null, "ok": {
                "protocol": 1,
                "challenge": "01".repeat(32),
                "vault": "vault-1",
                "socket": socket,
            }});
            frame::send(&mut stream, &challenge).unwrap();
        })
    }

    #[test]
    fn a_server_that_names_another_socket_is_not_trusted() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("agent-42.sock");
        let server = serving(&path, "/run/user/1000/kopek/agent-7.sock");
        let refused = Connection::open(&path, Duration::from_secs(5))
            .err()
            .expect("refused");
        assert_eq!(refused.code, "APP_NOT_TRUSTED");
        server.join().unwrap();

        let path = root.path().join("agent-43.sock");
        let server = serving(&path, &path.to_string_lossy());
        assert!(Connection::open(&path, Duration::from_secs(5)).is_ok());
        server.join().unwrap();
    }

    #[test]
    fn a_server_of_another_user_is_not_trusted() {
        let own = own_uid();
        assert!(server_is_ours(Ok(own), own));
        assert!(!server_is_ours(Ok(own.wrapping_add(1)), own));
        assert!(!server_is_ours(
            Err(std::io::Error::other("no credentials")),
            own
        ));
        let (left, _right) = UnixStream::pair().unwrap();
        assert_eq!(peer_uid(&left).unwrap(), own);
    }
}
