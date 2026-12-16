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
    /// The app's own zone, from the welcome frame; an older app tells none.
    pub zone: Option<String>,
    /// A call ended without its answer: the connection may hold a late one, so no call is made on it.
    broken: bool,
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
    /// The IANA zone the app cuts days in, when it says.
    pub zone: Option<String>,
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
            zone: None,
            broken: false,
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

    /// Closes this connection from another thread: a waiting call ends, and the
    /// app takes back the question it was asking the owner.
    pub fn stopper(&self) -> Option<Box<dyn Fn() + Send>> {
        let stream = self.stream.try_clone().ok()?;
        Some(Box::new(move || {
            let _ = stream.shutdown(std::net::Shutdown::Both);
        }))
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
        self.zone = welcome["zone"].as_str().map(str::to_owned);
        Ok(Welcome {
            agent: welcome["agent"].as_str().unwrap_or_default().to_owned(),
            vault: welcome["vault"].as_str().unwrap_or_default().to_owned(),
            zone: welcome["zone"].as_str().map(str::to_owned),
        })
    }

    fn take_id(&mut self) -> u64 {
        let id = self.next_id;
        self.next_id += 1;
        id
    }

    /// One request of the calling loop: its answer must carry the same id, and a call
    /// that ends without its answer (time-out, a closed or garbled connection) breaks
    /// the connection, since a late answer would be read as the next one's.
    fn request(&mut self, request: &Value) -> Result<Value, CliError> {
        if self.broken {
            return Err(CliError::new(
                "CONNECTION_BROKEN",
                "an earlier call on this connection ended without an answer; no more calls are made on it",
            ));
        }
        let id = request["id"].clone();
        let outcome = frame::send(&mut self.stream, request)
            .and_then(|()| frame::receive(&mut self.stream))
            .and_then(|answer| {
                if answer["id"] == id {
                    Ok(answer)
                } else {
                    Err(CliError::new(
                        "BAD_ANSWER",
                        format!("the answer is for request {}, not {id}", answer["id"]),
                    ))
                }
            });
        let answer = match outcome {
            Ok(answer) => answer,
            Err(error) => {
                self.broken = true;
                return Err(error);
            }
        };
        let result = frame::result(&answer);
        if let Err(error) = &result
            && error.code == "AGENT_TIMEOUT"
        {
            self.broken = true;
        }
        result
    }

    /// Call `command`; the value it answered.
    pub fn call(&mut self, command: &str, args: &Value) -> Result<Value, CliError> {
        let id = self.take_id();
        self.request(&frame::call_request(id, command, args))
    }

    /// `{"op":"commands"}`: what this agent may call now and its areas.
    pub fn commands(&mut self) -> Result<Value, CliError> {
        let id = self.take_id();
        self.request(&frame::op_request(id, "commands"))
    }

    /// A connection over an open stream, for tests.
    #[cfg(test)]
    pub fn over(stream: UnixStream) -> Self {
        Self {
            stream,
            challenge: Challenge {
                nonce: [0; 32],
                vault: String::new(),
                socket: String::new(),
            },
            next_id: 1,
            zone: None,
            broken: false,
        }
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

    #[test]
    fn after_a_time_out_no_later_call_reads_the_late_answer() {
        let (client, server) = UnixStream::pair().unwrap();
        client
            .set_read_timeout(Some(Duration::from_millis(150)))
            .unwrap();
        let late = std::thread::spawn(move || {
            let mut server = server;
            let first = frame::receive(&mut server).unwrap();
            std::thread::sleep(Duration::from_millis(400));
            let _ = frame::send(&mut server, &json!({ "id": first["id"], "ok": "late" }));
            server
        });
        let mut connection = Connection::over(client);
        let first = connection
            .call("get_month_balance", &json!({}))
            .unwrap_err();
        assert_eq!(first.code, "CLIENT_TIMEOUT");
        let second = connection.call("get_report", &json!({})).unwrap_err();
        assert_eq!(second.code, "CONNECTION_BROKEN", "no call after a time-out");
        let _server = late.join().unwrap();
    }

    #[test]
    fn an_answer_for_another_request_is_refused() {
        let (client, server) = UnixStream::pair().unwrap();
        client
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        let wrong = std::thread::spawn(move || {
            let mut server = server;
            frame::receive(&mut server).unwrap();
            frame::send(&mut server, &json!({ "id": 99, "ok": "other" })).unwrap();
            server
        });
        let mut connection = Connection::over(client);
        let refused = connection.call("get_report", &json!({})).unwrap_err();
        assert_eq!(refused.code, "BAD_ANSWER");
        assert_eq!(
            connection.call("get_report", &json!({})).unwrap_err().code,
            "CONNECTION_BROKEN"
        );
        let _server = wrong.join().unwrap();
    }
}
