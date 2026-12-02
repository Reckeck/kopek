//! One vault transfer over one TCP connection, from the Noise handshake to
//! the last byte (docs/sync.md, "Vault transfer"). The rules and the
//! crypto are in `kopek_sync::transfer`; the app side (discovery, the
//! screens, saving the file) is in `handover`.
//!
//! Both sessions take the user's answers through channels and report what
//! happens through a callback, so the tests drive them over a real socket
//! without an app.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use kopek_base::error::{Error, PeerSyncFailure, Result};
use kopek_sync::pairing_qr::{
    QrSecret, QrWindow, WindowClosed, fingerprint_is, fingerprint_matches, fingerprint16,
};
use kopek_sync::session::{Channel, DeviceKey, Handshake};
use kopek_sync::transfer::{
    Assembler, CodeAttempt, Offer, TransferMessage, chunks, confirmation, decode, encode,
    verify_confirmation,
};
use tokio::net::TcpStream;
use tokio::net::tcp::{OwnedReadHalf, OwnedWriteHalf};
use tokio::sync::mpsc;

use super::link::{read_frame, write_frame};

const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(10);
/// A step the other device takes by itself (no person in between).
const STEP_TIMEOUT: Duration = Duration::from_secs(60);
/// A step a person takes (accept the request, type the code): bounded like the
/// receive window, so a stalled sender cannot hold the receiver for ever.
const PERSON_TIMEOUT: Duration = Duration::from_secs(300);

/// What an ended window is told as: a scanned code has its own words.
fn expired(scanned: bool) -> PeerSyncFailure {
    if scanned {
        PeerSyncFailure::QrExpired
    } else {
        PeerSyncFailure::TransferExpired
    }
}

fn failure(kind: PeerSyncFailure) -> Error {
    Error::PeerSync(kind)
}

/// The encrypted connection, one message at a time.
struct Pipe {
    channel: Channel,
    reader: OwnedReadHalf,
    writer: OwnedWriteHalf,
}

impl Pipe {
    async fn open(stream: TcpStream, key: &DeviceKey, initiator: bool) -> Result<Self> {
        stream.set_nodelay(true).ok();
        let (mut reader, mut writer) = stream.into_split();
        let channel = tokio::time::timeout(HANDSHAKE_TIMEOUT, async {
            let mut handshake = if initiator {
                Handshake::initiator(key)?
            } else {
                Handshake::responder(key)?
            };
            while !handshake.is_finished() {
                if handshake.my_turn() {
                    write_frame(&mut writer, &handshake.write()?).await?;
                } else {
                    handshake.read(&read_frame(&mut reader).await?)?;
                }
            }
            handshake.finish()
        })
        .await
        .map_err(|_| failure(PeerSyncFailure::Channel))??;
        Ok(Self {
            channel,
            reader,
            writer,
        })
    }

    async fn send(&mut self, message: &TransferMessage) -> Result<()> {
        for frame in self.channel.seal(&encode(message)?)? {
            write_frame(&mut self.writer, &frame).await?;
        }
        Ok(())
    }

    async fn next(&mut self) -> Result<TransferMessage> {
        loop {
            let frame = read_frame(&mut self.reader).await?;
            if let Some(bytes) = self.channel.open(&frame)? {
                return decode(&bytes);
            }
        }
    }

    async fn next_within(&mut self, limit: Duration) -> Result<TransferMessage> {
        tokio::time::timeout(limit, self.next())
            .await
            .map_err(|_| failure(PeerSyncFailure::Channel))?
    }
}

/// Who this device is, as the other one will see it.
#[derive(Debug, Clone)]
pub(crate) struct Me {
    pub device_id: String,
    pub device_name: String,
}

// -- receiving -----------------------------------------------------------------

/// What the receiving session reports as it goes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Incoming {
    /// A device asks to hand its vault over: accept or decline.
    Request {
        sender_name: String,
    },
    /// Accepted: show this code.
    Code(String),
    /// The code typed there was wrong; a new try may come.
    WrongCode {
        attempts_left: u32,
    },
    Progress {
        done: u64,
        total: u64,
    },
}

/// The vault that arrived, checked as a whole.
#[derive(Debug)]
pub(crate) struct Received {
    pub offer: Offer,
    pub bytes: Vec<u8>,
    /// The sending device's static key, hex (to trust it for sync).
    pub sender_key: String,
}

/// Why a window takes no more attempts, as the failure the screens know.
fn closed_failure(closed: WindowClosed, scanned: bool) -> Error {
    failure(match closed {
        WindowClosed::TooManyAttempts => PeerSyncFailure::BadCode,
        WindowClosed::Expired | WindowClosed::Spent | WindowClosed::Cancelled => expired(scanned),
    })
}

/// The failure the window closed with, if it is closed: what the receive
/// screen shows and what ends the receive session.
pub(crate) fn window_failure(window: &Mutex<QrWindow>) -> Option<Error> {
    admit(window)
        .err()
        .map(|closed| closed_failure(closed, false))
}

/// Whether a failed session counts against its address (ADR D9): a broken
/// channel and a wrong code both do.
pub(crate) fn counts_against_address(err: &Error) -> bool {
    matches!(
        err,
        Error::PeerSync(PeerSyncFailure::Channel | PeerSyncFailure::BadCode)
    )
}

/// What a sender is told when the window takes no more attempts.
fn bye_for(closed: WindowClosed) -> TransferMessage {
    TransferMessage::Bye {
        reason: match closed {
            WindowClosed::TooManyAttempts => BYE_LOCKED,
            WindowClosed::Expired | WindowClosed::Spent | WindowClosed::Cancelled => BYE_EXPIRED,
        }
        .into(),
    }
}

/// The failure a sender maps a closed window's `Bye` to.
fn bye_failure(reason: &str, scanned: bool) -> Error {
    failure(if reason == BYE_LOCKED {
        PeerSyncFailure::BadCode
    } else {
        expired(scanned)
    })
}

const BYE_EXPIRED: &str = "window_closed";
const BYE_LOCKED: &str = "window_locked";

/// Start an attempt in the shared window (one lock, never held across an await).
fn admit(window: &Mutex<QrWindow>) -> std::result::Result<(), WindowClosed> {
    match window.lock() {
        Ok(mut window) => window.admit(Instant::now()),
        Err(_) => Err(WindowClosed::Cancelled),
    }
}

/// What the attempt at the secret did to the shared window.
enum Verdict {
    Spent,
    Failed { attempts_left: u32 },
    Closed(WindowClosed),
}

fn settle(window: &Mutex<QrWindow>, matched: bool) -> Verdict {
    let Ok(mut window) = window.lock() else {
        return Verdict::Closed(WindowClosed::Cancelled);
    };
    if matched {
        return match window.spend(Instant::now()) {
            Ok(()) => Verdict::Spent,
            Err(closed) => Verdict::Closed(closed),
        };
    }
    Verdict::Failed {
        attempts_left: window.fail(),
    }
}

/// Serve one request. `decisions` carries "Accept" (`true`) or "Decline";
/// `window` is the shown QR with the attempts left, shared by every
/// connection of this receive session and by both ways of proving the code;
/// `code` is the six digits of this window, shown next to the QR.
pub(crate) async fn receive(
    stream: TcpStream,
    key: &DeviceKey,
    me: &Me,
    decisions: &mut mpsc::UnboundedReceiver<bool>,
    window: &Mutex<QrWindow>,
    code: &str,
    report: impl Fn(Incoming),
) -> Result<Received> {
    let mut pipe = Pipe::open(stream, key, false).await?;
    let (offer, scanned) = match pipe.next_within(STEP_TIMEOUT).await? {
        TransferMessage::Offer(offer) => (offer, false),
        TransferMessage::OfferQr(offer) => (offer, true),
        _ => return Err(failure(PeerSyncFailure::Channel)),
    };
    if let Err(closed) = admit(window) {
        let _ = pipe.send(&bye_for(closed)).await;
        return Err(closed_failure(closed, scanned));
    }
    let mut assembler = Assembler::new(offer.clone())?;
    report(Incoming::Request {
        sender_name: offer.device_name.clone(),
    });
    let decision = tokio::time::timeout(PERSON_TIMEOUT, decisions.recv())
        .await
        .ok()
        .flatten();
    if decision != Some(true) {
        let _ = pipe.send(&TransferMessage::Declined).await;
        return Err(failure(PeerSyncFailure::TransferDeclined));
    }
    let typed = (!scanned).then(|| code.to_string());
    pipe.send(&TransferMessage::Accepted {
        device_id: me.device_id.clone(),
        device_name: me.device_name.clone(),
    })
    .await?;
    if let Some(code) = &typed {
        report(Incoming::Code(code.clone()));
    }

    loop {
        let password = match &typed {
            Some(code) => zeroize::Zeroizing::new(code.clone()),
            None => match window.lock() {
                Ok(window) => window.secret().encode(),
                Err(_) => return Err(failure(PeerSyncFailure::Channel)),
            },
        };
        let attempt = CodeAttempt::start(&password);
        drop(password);
        pipe.send(&TransferMessage::Pake {
            message: attempt.message().to_vec(),
        })
        .await?;
        // A person types the code there: a longer limit than a step.
        let TransferMessage::Pake { message } = pipe.next_within(PERSON_TIMEOUT).await? else {
            return Err(failure(PeerSyncFailure::Channel));
        };
        let shared = attempt.finish(&message, pipe.channel.handshake_hash())?;
        let TransferMessage::Confirm { mac } = pipe.next_within(STEP_TIMEOUT).await? else {
            return Err(failure(PeerSyncFailure::Channel));
        };
        match settle(window, verify_confirmation(&shared, true, &mac)) {
            Verdict::Spent => {
                pipe.send(&TransferMessage::Confirm {
                    mac: confirmation(&shared, false),
                })
                .await?;
                break;
            }
            Verdict::Closed(closed) => {
                let _ = pipe.send(&bye_for(closed)).await;
                return Err(closed_failure(closed, scanned));
            }
            Verdict::Failed { attempts_left } => {
                if attempts_left == 0 || scanned {
                    let _ = pipe.send(&TransferMessage::Declined).await;
                    return Err(failure(PeerSyncFailure::BadCode));
                }
                if let Err(closed) = admit(window) {
                    let _ = pipe.send(&bye_for(closed)).await;
                    return Err(closed_failure(closed, scanned));
                }
                pipe.send(&TransferMessage::CodeWrong { attempts_left })
                    .await?;
                report(Incoming::WrongCode { attempts_left });
            }
        }
    }

    loop {
        match pipe.next_within(STEP_TIMEOUT).await? {
            TransferMessage::Chunk { index, bytes } => {
                assembler.push(index, &bytes)?;
                let (done, total) = assembler.progress();
                report(Incoming::Progress { done, total });
            }
            TransferMessage::Done => break,
            _ => return Err(failure(PeerSyncFailure::Channel)),
        }
    }
    let bytes = assembler.finish()?;
    pipe.send(&TransferMessage::Received).await?;
    Ok(Received {
        offer,
        bytes,
        sender_key: pipe.channel.remote_hex(),
    })
}

// -- sending -------------------------------------------------------------------

/// What the sending session reports as it goes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Outgoing {
    /// The other device accepted: ask for its code.
    Accepted,
    WrongCode {
        attempts_left: u32,
    },
    Progress {
        done: u64,
        total: u64,
    },
}

/// The device the vault went to.
#[derive(Debug, Clone)]
pub(crate) struct Delivered {
    pub device_id: String,
    pub device_name: String,
    pub device_key: String,
}

/// What the sending device proves the code with, and the key it must find.
pub(crate) enum Credential<'a> {
    /// The six digits the user types, one string per attempt. `fingerprint`
    /// is what the device announced (8 bytes, mDNS), hex; empty = not pinned.
    Typed {
        codes: &'a mut mpsc::UnboundedReceiver<String>,
        fingerprint: &'a str,
    },
    /// The secret of a scanned QR: one attempt, no typing. Only used against
    /// the key whose full 16-byte fingerprint the QR carried.
    Scanned {
        secret: &'a QrSecret,
        fingerprint: [u8; 16],
    },
}

impl Credential<'_> {
    fn names(&self, public_hex: &str) -> bool {
        match self {
            Self::Typed { fingerprint, .. } => {
                fingerprint.is_empty() || fingerprint_matches(public_hex, fingerprint)
            }
            Self::Scanned { fingerprint, .. } => fingerprint_is(public_hex, fingerprint),
        }
    }
}

/// Hand `vault` (the sealed file) to the device behind `stream`.
pub(crate) async fn send(
    stream: TcpStream,
    key: &DeviceKey,
    offer: Offer,
    vault: &[u8],
    mut credential: Credential<'_>,
    report: impl Fn(Outgoing),
) -> Result<Delivered> {
    let mut pipe = Pipe::open(stream, key, true).await?;
    let scanned = matches!(credential, Credential::Scanned { .. });
    // The key behind the address must be the one the device announced.
    if !credential.names(&pipe.channel.remote_hex()) {
        return Err(failure(match credential {
            Credential::Typed { .. } => PeerSyncFailure::Channel,
            Credential::Scanned { .. } => PeerSyncFailure::QrKeyMismatch,
        }));
    }
    pipe.send(&match credential {
        Credential::Typed { .. } => TransferMessage::Offer(offer),
        Credential::Scanned { .. } => TransferMessage::OfferQr(offer),
    })
    .await?;
    // A person decides there, but not for ever: the receive window closes it,
    // so a peer that goes silent ends the send too.
    let (device_id, device_name) = match pipe.next_within(PERSON_TIMEOUT + STEP_TIMEOUT).await? {
        TransferMessage::Accepted {
            device_id,
            device_name,
        } => (device_id, device_name),
        TransferMessage::Declined => return Err(failure(PeerSyncFailure::TransferDeclined)),
        TransferMessage::Bye { reason } => return Err(bye_failure(&reason, scanned)),
        _ => return Err(failure(PeerSyncFailure::Channel)),
    };
    report(Outgoing::Accepted);

    loop {
        let TransferMessage::Pake { message: theirs } = pipe.next_within(STEP_TIMEOUT).await?
        else {
            return Err(failure(PeerSyncFailure::Channel));
        };
        let password = match &mut credential {
            Credential::Typed { codes, .. } => match codes.recv().await {
                Some(code) => zeroize::Zeroizing::new(code),
                None => return Err(failure(PeerSyncFailure::TransferDeclined)),
            },
            Credential::Scanned { secret, .. } => secret.encode(),
        };
        let attempt = CodeAttempt::start(&password);
        drop(password);
        pipe.send(&TransferMessage::Pake {
            message: attempt.message().to_vec(),
        })
        .await?;
        let shared = attempt.finish(&theirs, pipe.channel.handshake_hash())?;
        pipe.send(&TransferMessage::Confirm {
            mac: confirmation(&shared, true),
        })
        .await?;
        match pipe.next_within(STEP_TIMEOUT).await? {
            TransferMessage::Confirm { mac } if verify_confirmation(&shared, false, &mac) => break,
            TransferMessage::CodeWrong { attempts_left } => {
                report(Outgoing::WrongCode { attempts_left });
            }
            TransferMessage::Declined => return Err(failure(PeerSyncFailure::BadCode)),
            TransferMessage::Bye { reason } => return Err(bye_failure(&reason, scanned)),
            _ => return Err(failure(PeerSyncFailure::Channel)),
        }
    }

    let total = vault.len() as u64;
    let mut done = 0u64;
    for message in chunks(vault) {
        if let TransferMessage::Chunk { bytes, .. } = &message {
            done += bytes.len() as u64;
        }
        pipe.send(&message).await?;
        report(Outgoing::Progress { done, total });
    }
    pipe.send(&TransferMessage::Done).await?;
    match pipe.next_within(STEP_TIMEOUT).await? {
        TransferMessage::Received => Ok(Delivered {
            device_id,
            device_name,
            device_key: pipe.channel.remote_hex(),
        }),
        _ => Err(failure(PeerSyncFailure::Channel)),
    }
}

/// What a receiving device announces of its key: the first 8 bytes of its
/// SHA-256, hex (the QR carries 16, see `kopek_sync::pairing_qr`).
pub(crate) fn fingerprint_of(public_hex: &str) -> String {
    kopek_sync::session::hex(&fingerprint16(public_hex)[..8])
}
