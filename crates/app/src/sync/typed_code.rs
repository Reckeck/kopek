//! Pairing by a typed code: the device that shows a pairing window shows six
//! digits too, the joining device types them. The digits are a SPAKE2
//! password inside the Noise channel (the same path as a vault transfer's
//! code), bound to this connection's handshake hash: a device in the middle
//! gets one guess per connection and learns nothing to test offline, and the
//! window counts every wrong confirmation (three close it).

use std::sync::{Arc, Mutex};
use std::time::Instant;

use kopek_base::error::{Error, PeerSyncFailure, Result};
use kopek_sync::pairing_qr::{QrWindow, WindowClosed};
use kopek_sync::protocol::{CODE_BYE_CLOSED, CODE_BYE_WRONG, Message};
use kopek_sync::transfer::{
    CodeAttempt, CodeContext, confirmation_in, is_code, verify_confirmation_in,
};
use tokio::sync::mpsc;
use zeroize::Zeroizing;

use super::qr_pairing::{Gate, Side};

/// What the joining device reports to the command waiting for the pairing.
pub(crate) type Verdict = std::result::Result<(), PeerSyncFailure>;

/// The code the user typed and where the outcome goes.
#[derive(Clone)]
pub(crate) struct TypedJoin {
    pub code: Zeroizing<String>,
    pub verdict: mpsc::UnboundedSender<Verdict>,
}

impl std::fmt::Debug for TypedJoin {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("TypedJoin(<redacted>)")
    }
}

impl TypedJoin {
    /// `None` unless `code` is six digits (nothing is sent for anything else).
    pub(crate) fn new(code: &str, verdict: mpsc::UnboundedSender<Verdict>) -> Option<Self> {
        let code = code.trim();
        is_code(code).then(|| Self {
            code: Zeroizing::new(code.to_string()),
            verdict,
        })
    }

    pub(super) fn report(&self, verdict: Verdict) {
        let _ = self.verdict.send(verdict);
    }
}

/// The key both sides of one attempt derived (wrong code: different keys).
pub(super) struct Keyed(Zeroizing<[u8; 32]>);

/// The joining side's first step: its SPAKE2 message and the state to finish it.
const CONTEXT: CodeContext = CodeContext::SyncPairing;

pub(super) fn start(code: &str) -> CodeAttempt {
    CodeAttempt::start_in(code, CONTEXT)
}

/// The joining side read the shower's message: the key and the confirmation to send.
pub(super) fn joiner_keyed(
    attempt: CodeAttempt,
    theirs: &[u8],
    handshake_hash: &[u8],
) -> Result<(Keyed, Vec<u8>)> {
    let key = attempt.finish(theirs, handshake_hash)?;
    let confirm = confirmation_in(CONTEXT, &key, true);
    Ok((Keyed(Zeroizing::new(key)), confirm))
}

impl Keyed {
    /// The shower's confirmation, checked in constant time.
    pub(super) fn shower_confirmed(&self, mac: &[u8]) -> bool {
        verify_confirmation_in(CONTEXT, &self.0, false, mac)
    }

    /// The shower's own confirmation, sent once the joiner's held.
    pub(super) fn shower_confirmation(&self) -> Vec<u8> {
        confirmation_in(CONTEXT, &self.0, false)
    }
}

/// The shower read the joiner's message: its own message and the key, or why
/// the window takes no attempt. An attempt is not counted before its
/// confirmation fails.
pub(super) fn shower_keyed(
    window: &Arc<Mutex<QrWindow>>,
    theirs: &[u8],
    handshake_hash: &[u8],
) -> std::result::Result<(Vec<u8>, Keyed), WindowClosed> {
    let code = {
        let mut window = window.lock().map_err(|_| WindowClosed::Cancelled)?;
        window.admit(Instant::now())?;
        window
            .code()
            .map(str::to_string)
            .ok_or(WindowClosed::Cancelled)?
    };
    let code = Zeroizing::new(code);
    let attempt = start(&code);
    let reply = attempt.message().to_vec();
    let key = attempt
        .finish(theirs, handshake_hash)
        .map_err(|_: Error| WindowClosed::Cancelled)?;
    Ok((reply, Keyed(Zeroizing::new(key))))
}

/// What the joiner's confirmation did to the window.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum Confirmed {
    Held,
    Wrong,
    Closed(WindowClosed),
}

/// Check the joiner's confirmation (constant time); success spends the
/// window, a wrong one counts an attempt.
pub(super) fn shower_checks(window: &Arc<Mutex<QrWindow>>, key: &Keyed, mac: &[u8]) -> Confirmed {
    let Ok(mut window) = window.lock() else {
        return Confirmed::Closed(WindowClosed::Cancelled);
    };
    if let Err(closed) = window.admit(Instant::now()) {
        return Confirmed::Closed(closed);
    }
    if verify_confirmation_in(CONTEXT, &key.0, true, mac) {
        return match window.spend(Instant::now()) {
            Ok(()) => Confirmed::Held,
            Err(closed) => Confirmed::Closed(closed),
        };
    }
    window.fail();
    Confirmed::Wrong
}

// -- the two sides of one pairing connection -------------------------------------

/// How far the joining device is.
enum Joining {
    Asked(CodeAttempt),
    Keyed(Keyed),
}

/// What a message of the typed-code exchange asks `pair` to do.
pub(super) enum Reaction {
    Nothing,
    /// Send these.
    Reply(Vec<Message>),
    /// Send these; this side has accepted the pairing.
    Agree(Vec<Message>),
    /// End the connection after saying `say`.
    Refuse {
        say: Option<Message>,
        failure: PeerSyncFailure,
        counted: bool,
    },
}

fn bye(reason: &str) -> Option<Message> {
    Some(Message::Bye {
        reason: reason.into(),
    })
}

/// The window takes no attempt: the joiner is told and the connection ends.
pub(super) fn closed(window: WindowClosed) -> Reaction {
    let (say, failure) = match window {
        WindowClosed::TooManyAttempts => (CODE_BYE_WRONG, PeerSyncFailure::BadCode),
        _ => (CODE_BYE_CLOSED, PeerSyncFailure::QrExpired),
    };
    Reaction::Refuse {
        say: bye(say),
        failure,
        counted: false,
    }
}

/// A wrong secret or code: the joiner is told, the address is counted.
pub(super) fn wrong() -> Reaction {
    Reaction::Refuse {
        say: bye(CODE_BYE_WRONG),
        failure: PeerSyncFailure::BadCode,
        counted: true,
    }
}

/// What the shower's goodbye of a code or QR pairing tells the joining side.
pub(super) fn bye_failure(reason: &str) -> Option<PeerSyncFailure> {
    match reason {
        CODE_BYE_WRONG => Some(PeerSyncFailure::BadCode),
        CODE_BYE_CLOSED => Some(PeerSyncFailure::QrExpired),
        _ => None,
    }
}

/// The typed-code state of one connection: the joining side, or the side
/// whose window is open.
#[derive(Default)]
pub(super) struct Typing {
    join: Option<TypedJoin>,
    joining: Option<Joining>,
    shower: Option<Keyed>,
}

impl Typing {
    pub(super) fn new(side: &Side) -> Self {
        match side {
            Side::Typed(join) => Self {
                join: Some(join.clone()),
                joining: Some(Joining::Asked(start(&join.code))),
                shower: None,
            },
            _ => Self::default(),
        }
    }

    pub(super) fn is_joining(&self) -> bool {
        self.join.is_some()
    }

    /// A window's key is derived and its confirmation not yet seen.
    pub(super) fn is_proving(&self) -> bool {
        self.shower.is_some()
    }

    /// The joining side speaks first.
    pub(super) fn first(&self) -> Option<Message> {
        match &self.joining {
            Some(Joining::Asked(attempt)) => Some(Message::CodePake(attempt.message().to_vec())),
            _ => None,
        }
    }

    pub(super) fn on_pake(
        &mut self,
        gate: Option<&mut Gate>,
        handshake_hash: &[u8],
        received: &[u8],
    ) -> Reaction {
        if let Some(Joining::Asked(attempt)) = self
            .joining
            .take_if(|joining| matches!(joining, Joining::Asked(_)))
        {
            return match joiner_keyed(attempt, received, handshake_hash) {
                Ok((key, confirm)) => {
                    self.joining = Some(Joining::Keyed(key));
                    Reaction::Reply(vec![Message::CodeConfirm(confirm)])
                }
                Err(_) => Reaction::Refuse {
                    say: None,
                    failure: PeerSyncFailure::Channel,
                    counted: false,
                },
            };
        }
        let Some(held) = gate else {
            return closed(WindowClosed::Cancelled);
        };
        held.hold_typed();
        match shower_keyed(held.window(), received, handshake_hash) {
            Ok((reply, key)) => {
                self.shower = Some(key);
                Reaction::Reply(vec![Message::CodePake(reply)])
            }
            Err(window) => closed(window),
        }
    }

    pub(super) fn on_confirm(&mut self, gate: Option<&Gate>, mac: &[u8]) -> Reaction {
        if let Some(Joining::Keyed(key)) = self
            .joining
            .take_if(|joining| matches!(joining, Joining::Keyed(_)))
        {
            return if key.shower_confirmed(mac) {
                Reaction::Agree(vec![Message::Pairing { accept: true }])
            } else {
                Reaction::Refuse {
                    say: None,
                    failure: PeerSyncFailure::BadCode,
                    counted: false,
                }
            };
        }
        let (Some(key), Some(held)) = (self.shower.take(), gate) else {
            return Reaction::Nothing;
        };
        match shower_checks(held.window(), &key, mac) {
            Confirmed::Held => Reaction::Agree(vec![
                Message::CodeConfirm(key.shower_confirmation()),
                Message::Pairing { accept: true },
            ]),
            Confirmed::Wrong => wrong(),
            Confirmed::Closed(window) => closed(window),
        }
    }

    /// What the shower's goodbye of a typed pairing tells the joining side.
    pub(super) fn heard_bye(&self, reason: &str) -> Option<PeerSyncFailure> {
        self.join.as_ref()?;
        bye_failure(reason)
    }

    /// Completes when the command waiting for this connection gave up: the
    /// connection ends instead of lingering. Never completes on the shower.
    pub(super) async fn abandoned(&self) {
        match &self.join {
            Some(join) => join.verdict.closed().await,
            None => std::future::pending().await,
        }
    }

    /// The joining side tells the waiting command how it ended.
    pub(super) fn report(&self, verdict: Verdict) {
        if let Some(join) = &self.join {
            join.report(verdict);
        }
    }
}

#[cfg(test)]
mod tests {
    use kopek_sync::pairing_qr::QrSecret;

    use super::*;

    const HASH: &[u8] = b"one connection";

    fn window(code: &str) -> Arc<Mutex<QrWindow>> {
        Arc::new(Mutex::new(
            QrWindow::open(QrSecret::from_bytes([1; 16]), Instant::now()).with_code(code.into()),
        ))
    }

    /// Both sides of one attempt: the joiner types `typed`.
    fn attempt(window: &Arc<Mutex<QrWindow>>, typed: &str, hash: (&[u8], &[u8])) -> Confirmed {
        let joiner = start(typed);
        let (reply, shower_key) = shower_keyed(window, joiner.message(), hash.0).unwrap();
        let (joiner_key, confirm) = joiner_keyed(joiner, &reply, hash.1).unwrap();
        let verdict = shower_checks(window, &shower_key, &confirm);
        if verdict == Confirmed::Held {
            assert!(joiner_key.shower_confirmed(&shower_key.shower_confirmation()));
        }
        verdict
    }

    #[test]
    fn the_right_code_is_confirmed_both_ways_and_spends_the_window() {
        let window = window("123456");
        assert_eq!(attempt(&window, "123456", (HASH, HASH)), Confirmed::Held);
        assert_eq!(
            window.lock().unwrap().admit(Instant::now()),
            Err(WindowClosed::Spent)
        );
    }

    #[test]
    fn a_wrong_code_counts_and_three_close_the_window() {
        let window = window("123456");
        for left in [2, 1] {
            assert_eq!(attempt(&window, "654321", (HASH, HASH)), Confirmed::Wrong);
            assert_eq!(window.lock().unwrap().attempts_left(), left);
        }
        assert_eq!(attempt(&window, "654321", (HASH, HASH)), Confirmed::Wrong);
        assert_eq!(
            window.lock().unwrap().admit(Instant::now()),
            Err(WindowClosed::TooManyAttempts)
        );
        assert!(shower_keyed(&window, start("123456").message(), HASH).is_err());
    }

    #[test]
    fn a_joiner_with_another_password_does_not_accept_the_showers_confirmation() {
        let window = window("123456");
        let joiner = start("000000");
        let (reply, shower_key) = shower_keyed(&window, joiner.message(), HASH).unwrap();
        let (joiner_key, _confirm) = joiner_keyed(joiner, &reply, HASH).unwrap();
        assert!(!joiner_key.shower_confirmed(&shower_key.shower_confirmation()));
    }

    #[test]
    fn the_transfer_context_does_not_interoperate_with_the_pairing_one() {
        let window = window("123456");
        let transfer = CodeAttempt::start("123456");
        let (reply, shower_key) = shower_keyed(&window, transfer.message(), HASH).unwrap();
        let key = transfer.finish(&reply, HASH).unwrap();
        let confirm = kopek_sync::transfer::confirmation(&key, true);
        assert_eq!(
            shower_checks(&window, &shower_key, &confirm),
            Confirmed::Wrong
        );
    }

    #[test]
    fn the_right_code_on_another_connection_is_wrong() {
        let window = window("123456");
        let verdict = attempt(&window, "123456", (b"channel one", b"channel two"));
        assert_eq!(verdict, Confirmed::Wrong);
    }

    #[test]
    fn a_window_without_a_code_takes_no_attempt() {
        let bare = Arc::new(Mutex::new(QrWindow::open(
            QrSecret::from_bytes([1; 16]),
            Instant::now(),
        )));
        assert!(shower_keyed(&bare, start("123456").message(), HASH).is_err());
    }

    #[test]
    fn only_six_digits_are_taken_and_the_debug_hides_them() {
        let (verdict, _rx) = mpsc::unbounded_channel();
        assert!(TypedJoin::new("12345", verdict.clone()).is_none());
        assert!(TypedJoin::new("12a456", verdict.clone()).is_none());
        let joined = TypedJoin::new(" 123456 ", verdict).unwrap();
        assert!(!format!("{joined:?}").contains("123456"));
    }
}
