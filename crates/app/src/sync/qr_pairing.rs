//! The QR shortcut of a sync pairing (ADR 01 of the qr-pairing task): the
//! device that shows the QR keeps a one-time window, the device that scanned
//! it keeps what it read until the dial. SAS is still compared and trust is
//! still stored only after both accepts (`link::pair`); the proof only saves
//! the shower the "is nearby" banner.

use std::sync::{Arc, Mutex};
use std::time::Instant;

use kopek_base::error::PeerSyncFailure;
use kopek_sync::pairing_qr::{
    QrPurpose, QrRole, QrSecret, QrWindow, WindowFailure, fingerprint_is, proof,
};
use kopek_usecases::ipc_contract::{PairQrPurpose, PairQrState, PairQrStateEvent, SyncRole};

use super::host::Host;
use super::typed_code::TypedJoin;
use crate::ipc::events::PairQrStateChanged;

/// What the scanning device read: used once, against the key it names.
pub(crate) struct QrScan {
    pub fingerprint: [u8; 16],
    pub secret: QrSecret,
}

impl std::fmt::Debug for QrScan {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("QrScan(<redacted>)")
    }
}

/// The QR state of this device, in the hub.
#[derive(Default)]
pub(crate) struct QrPairing {
    /// The pairing window this device shows.
    pub show: Option<Arc<Mutex<QrWindow>>>,
    /// A scanned code waiting for the dial.
    pub scan: Option<QrScan>,
    /// A code read by the scan command, waiting for "Continue".
    pub pending: Option<Pending>,
    /// The dial of a scanned code has been told why it failed by the session
    /// itself (key mismatch, roles): nothing more to add.
    pub reported: bool,
}

/// What `pair_qr_scan` read: kept in Rust until `pair_qr_connect` names it by `token`.
pub(crate) struct Pending {
    pub token: String,
    pub purpose: QrPurpose,
    pub scan: QrScan,
    pub hints: Vec<std::net::SocketAddr>,
}

/// Which part this connection plays in a QR pairing.
pub(super) enum Side {
    Plain,
    Shower(Arc<Mutex<QrWindow>>),
    Scanner(QrScan),
    Typed(TypedJoin),
}

impl QrPairing {
    /// The part of a new connection to the device with key `remote_key`. A
    /// scan is taken only by a dial to the key it names, so the secret
    /// is never used on, nor sent to, any other device.
    pub(super) fn side(
        &mut self,
        dialer: bool,
        remote_key: &str,
        typed: Option<TypedJoin>,
    ) -> Side {
        if !dialer {
            return self.show.clone().map_or(Side::Plain, Side::Shower);
        }
        let named = self.names(remote_key);
        match self.scan.take_if(|_| named) {
            Some(scan) => Side::Scanner(scan),
            None => typed.map_or(Side::Plain, Side::Typed),
        }
    }

    /// Whether a window of this device still takes a pairing.
    pub(super) fn shows(&self) -> bool {
        self.show.as_ref().is_some_and(|window| {
            window
                .lock()
                .is_ok_and(|mut window| window.admit(Instant::now()).is_ok())
        })
    }

    fn names(&self, remote_key: &str) -> bool {
        self.scan
            .as_ref()
            .is_some_and(|scan| fingerprint_is(remote_key, &scan.fingerprint))
    }

    /// Who is the main device on this connection, given what each announced
    /// and what this device is (`own`, `leads`: it is main with clients).
    /// Two devices that agree on nothing (both main, or neither yet) cannot
    /// link, so the QR settles it: the device that shows is the main one, the
    /// one that scans is its client. A device that already follows or leads
    /// others is never moved by a QR: a scanner in that state is refused
    /// (`QrRole`), a shower in that state stays as it is and the link ends.
    /// When the announced roles already differ the QR changes nothing.
    pub(super) fn roles(
        &self,
        announced: (bool, bool),
        dialer: bool,
        remote_key: &str,
        (own, leads): (SyncRole, bool),
        typed: bool,
    ) -> Result<Roles, PeerSyncFailure> {
        let (main_here, theirs_main) = announced;
        let announced = Roles {
            main_here,
            theirs_main,
            provisional: false,
            deferred: false,
        };
        if main_here != theirs_main {
            return Ok(announced);
        }
        if dialer && (self.names(remote_key) || typed) {
            return match (own, leads) {
                (SyncRole::Searching, _) | (SyncRole::Main, false) => Ok(Roles {
                    main_here: false,
                    theirs_main: true,
                    provisional: false,
                    deferred: !self.names(remote_key),
                }),
                _ => Err(PeerSyncFailure::QrRole),
            };
        }
        if !dialer && self.shows() {
            return Ok(match own {
                SyncRole::Main => Roles {
                    main_here: true,
                    theirs_main: false,
                    provisional: false,
                    deferred: false,
                },
                SyncRole::Searching => Roles {
                    main_here: true,
                    theirs_main: false,
                    provisional: true,
                    deferred: false,
                },
                _ => announced,
            });
        }
        Ok(announced)
    }
}

/// Who leads on a connection.
pub(super) struct Roles {
    pub main_here: bool,
    pub theirs_main: bool,
    /// This device leads only if the scanner's proof holds: until then its
    /// own role is not changed.
    pub provisional: bool,
    /// This device follows the other only once a typed code was accepted:
    /// its own role is not changed before.
    pub deferred: bool,
}

impl Side {
    /// The scanner's proof for this handshake, to send after `PairRequest`.
    pub(super) fn scanner_proof(&self, handshake_hash: &[u8]) -> Option<Vec<u8>> {
        match self {
            Self::Scanner(scan) => {
                Some(proof(&scan.secret, handshake_hash, QrRole::Scanner).to_vec())
            }
            Self::Plain | Self::Shower(_) | Self::Typed(_) => None,
        }
    }
}

/// The shower's banner, held back while the proof may still come.
pub(super) struct Gate {
    window: Arc<Mutex<QrWindow>>,
    pub(super) pending: bool,
    pub(super) requested: bool,
}

/// What the proof did to the window.
pub(super) enum ProofResult {
    Accepted,
    Wrong,
    Closed,
}

impl Gate {
    /// `ask_now`: this side asked for the pairing itself, so there is no
    /// proof to wait for. `asked`: the scanner's request was already read
    /// (a forgotten key must ask first), its proof is next.
    pub(super) fn new(side: &Side, ask_now: bool, asked: bool) -> Option<Self> {
        match side {
            Side::Shower(window) if !ask_now => Some(Self {
                window: window.clone(),
                pending: true,
                requested: asked,
            }),
            _ => None,
        }
    }

    pub(super) fn window(&self) -> &Arc<Mutex<QrWindow>> {
        &self.window
    }

    /// A typed code is being proved: no banner, the window decides.
    pub(super) fn hold_typed(&mut self) {
        self.pending = false;
    }

    pub(super) fn check(&self, handshake_hash: &[u8], received: &[u8]) -> ProofResult {
        let Ok(mut window) = self.window.lock() else {
            return ProofResult::Closed;
        };
        match window.verify_proof(handshake_hash, QrRole::Scanner, received, Instant::now()) {
            Ok(()) => ProofResult::Accepted,
            Err(WindowFailure::Wrong { .. }) => ProofResult::Wrong,
            Err(WindowFailure::Closed(_)) => ProofResult::Closed,
        }
    }
}

/// Tell the show screen where a pairing of its window stands (no secrets).
pub(super) fn announce<H: Host>(app: &H, state: PairQrState, failure: Option<PeerSyncFailure>) {
    app.emit_event::<PairQrStateChanged>(&PairQrStateEvent {
        purpose: PairQrPurpose::Sync,
        state,
        error_code: failure.map(|kind| kind.code().to_string()),
    });
}
