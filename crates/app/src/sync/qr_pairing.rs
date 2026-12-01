//! The QR shortcut of a sync pairing (ADR 01 of the qr-pairing task): the
//! device that shows the QR keeps a one-time window, the device that scanned
//! it keeps what it read until the dial. SAS is still compared and trust is
//! still stored only after both accepts (`link::pair`); the proof only saves
//! the shower the "is nearby" banner.

use std::sync::{Arc, Mutex};
use std::time::Instant;

use kopek_sync::pairing_qr::{QrRole, QrSecret, QrWindow, WindowFailure, fingerprint_is, proof};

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
}

/// Which part this connection plays in a QR pairing.
pub(super) enum Side {
    Plain,
    Shower(Arc<Mutex<QrWindow>>),
    Scanner(QrScan),
}

impl QrPairing {
    /// The part of a new connection to the device with key `remote_key`. A
    /// scan is taken only by a dial to the key it names, so the secret
    /// is never used on, nor sent to, any other device.
    pub(super) fn side(&mut self, dialer: bool, remote_key: &str) -> Side {
        if !dialer {
            return self.show.clone().map_or(Side::Plain, Side::Shower);
        }
        let named = self
            .scan
            .as_ref()
            .is_some_and(|scan| fingerprint_is(remote_key, &scan.fingerprint));
        match self.scan.take_if(|_| named) {
            Some(scan) => Side::Scanner(scan),
            None => Side::Plain,
        }
    }
}

impl Side {
    /// The scanner's proof for this handshake, to send after `PairRequest`.
    pub(super) fn scanner_proof(&self, handshake_hash: &[u8]) -> Option<Vec<u8>> {
        match self {
            Self::Scanner(scan) => {
                Some(proof(&scan.secret, handshake_hash, QrRole::Scanner).to_vec())
            }
            Self::Plain | Self::Shower(_) => None,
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
