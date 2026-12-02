//! The pairing QR code (ADR 01 of the qr-pairing task): what the screen of the
//! device that shows it carries, how a scanned string is read, and the proof
//! and one-time window that make it a short-lived credential.
//!
//! The payload is `kopek-pair:1:<purpose>:<fingerprint>:<secret>[:<hint>[:<hint>]]`.
//! A scanned string is untrusted: the length cap comes first, every field has
//! a strict alphabet, there is no DNS and nothing is echoed in an error.
//! Everything here is pure: no network, no clock of its own (callers pass
//! `Instant`s), no logging; the secret never reaches `Debug`.

use std::net::SocketAddr;
use std::time::{Duration, Instant};

use hmac::{Hmac, KeyInit, Mac};
use rand::Rng;
use rand::rand_core::UnwrapErr;
use rand::rngs::SysRng;
use sha2::Sha256;
use zeroize::{Zeroize, ZeroizeOnDrop, Zeroizing};

use crate::session::hex;
use crate::transfer::{CODE_ATTEMPTS, RECEIVE_WINDOW_SECS, sha256};

type HmacSha256 = Hmac<Sha256>;

const SCHEME: &str = "kopek-pair";
const VERSION: &str = "1";
/// Longest payload read or written, in bytes.
pub const MAX_PAYLOAD_BYTES: usize = 160;
/// Address hints in one payload.
pub const MAX_HINTS: usize = 2;
/// Bytes of the key fingerprint in the QR (the mDNS announcement keeps the first 8).
pub const FINGERPRINT_BYTES: usize = 16;
/// Bytes of the one-time secret.
pub const SECRET_BYTES: usize = 16;
const SECRET_CHARS: usize = 26;
const BASE32: &[u8; 32] = b"abcdefghijklmnopqrstuvwxyz234567";

/// What the QR is for; a scanner in the other flow refuses it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QrPurpose {
    Transfer,
    Sync,
}

impl QrPurpose {
    fn tag(self) -> &'static str {
        match self {
            Self::Transfer => "t",
            Self::Sync => "s",
        }
    }

    fn from_tag(tag: &str) -> Option<Self> {
        match tag {
            "t" => Some(Self::Transfer),
            "s" => Some(Self::Sync),
            _ => None,
        }
    }
}

/// Why a scanned string was refused. Carries nothing of the input.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QrError {
    /// `SYNC_QR_INVALID`: not our code, malformed, too long, wrong flow.
    Invalid,
    /// `SYNC_QR_VERSION`: a format version this build does not know.
    Version,
}

/// The one-time 128-bit secret. Never `Debug`-printed, wiped on drop.
#[derive(Zeroize, ZeroizeOnDrop)]
pub struct QrSecret([u8; SECRET_BYTES]);

impl std::fmt::Debug for QrSecret {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("QrSecret(<redacted>)")
    }
}

impl QrSecret {
    /// A fresh secret from the OS random source.
    pub fn generate() -> Self {
        let mut bytes = [0u8; SECRET_BYTES];
        UnwrapErr(SysRng).fill_bytes(&mut bytes);
        Self(bytes)
    }

    pub fn from_bytes(bytes: [u8; SECRET_BYTES]) -> Self {
        Self(bytes)
    }

    pub fn as_bytes(&self) -> &[u8; SECRET_BYTES] {
        &self.0
    }

    /// The 26-character base32 form shown in the QR; also the SPAKE2
    /// password of a transfer started by scanning.
    pub fn encode(&self) -> Zeroizing<String> {
        let mut text = Zeroizing::new(String::with_capacity(SECRET_CHARS));
        let mut buffer = 0u32;
        let mut bits = 0u32;
        for byte in self.0 {
            buffer = (buffer << 8) | u32::from(byte);
            bits += 8;
            while bits >= 5 {
                bits -= 5;
                text.push(char::from(BASE32[((buffer >> bits) & 31) as usize]));
            }
        }
        if bits > 0 {
            text.push(char::from(BASE32[((buffer << (5 - bits)) & 31) as usize]));
        }
        buffer.zeroize();
        text
    }

    fn decode(text: &str) -> Option<Self> {
        if text.len() != SECRET_CHARS {
            return None;
        }
        let mut bytes = [0u8; SECRET_BYTES];
        let mut buffer = 0u32;
        let mut bits = 0u32;
        let mut out = 0usize;
        let mut valid = true;
        for symbol in text.bytes() {
            let Some(value) = BASE32.iter().position(|known| *known == symbol) else {
                valid = false;
                break;
            };
            buffer = (buffer << 5) | value as u32;
            bits += 5;
            if bits >= 8 {
                bits -= 8;
                let Some(slot) = bytes.get_mut(out) else {
                    valid = false;
                    break;
                };
                *slot = ((buffer >> bits) & 0xff) as u8;
                out += 1;
            }
        }
        let canonical = valid && out == SECRET_BYTES && buffer & ((1 << bits) - 1) == 0;
        buffer.zeroize();
        if canonical {
            Some(Self(bytes))
        } else {
            bytes.zeroize();
            None
        }
    }
}

/// The first 16 bytes of `sha256(public_hex)`: the key fingerprint of the QR.
pub fn fingerprint16(public_hex: &str) -> [u8; FINGERPRINT_BYTES] {
    let digest = sha256(public_hex.as_bytes());
    let mut out = [0u8; FINGERPRINT_BYTES];
    out.copy_from_slice(&digest[..FINGERPRINT_BYTES]);
    out
}

/// Whether the key `public_hex` is the one `announced` names: the lowercase
/// hex of the first 8 bytes (mDNS) or 16 bytes (QR) of its fingerprint.
pub fn fingerprint_matches(public_hex: &str, announced: &str) -> bool {
    let full = hex(&fingerprint16(public_hex));
    matches!(announced.len(), 16 | 32) && full.starts_with(announced)
}

/// Whether the key `public_hex` is the one a QR names, all 16 bytes of it.
pub fn fingerprint_is(public_hex: &str, expected: &[u8; FINGERPRINT_BYTES]) -> bool {
    fingerprint16(public_hex) == *expected
}

/// A scanned or to-be-shown pairing code.
#[derive(Debug)]
pub struct QrPayload {
    pub purpose: QrPurpose,
    pub fingerprint: [u8; FINGERPRINT_BYTES],
    pub secret: QrSecret,
    pub hints: Vec<SocketAddr>,
}

impl QrPayload {
    /// Read a scanned string.
    pub fn parse(text: &str) -> Result<Self, QrError> {
        if text.len() > MAX_PAYLOAD_BYTES || !text.bytes().all(|byte| (0x21..=0x7e).contains(&byte))
        {
            return Err(QrError::Invalid);
        }
        let rest = text
            .strip_prefix(SCHEME)
            .and_then(|rest| rest.strip_prefix(':'))
            .ok_or(QrError::Invalid)?;
        let (version, rest) = rest.split_once(':').ok_or(QrError::Invalid)?;
        if version != VERSION {
            let numeric = !version.is_empty()
                && version.len() <= 3
                && version.bytes().all(|byte| byte.is_ascii_digit());
            let leading_zero = version.len() > 1 && version.starts_with('0');
            return Err(if numeric && !leading_zero {
                QrError::Version
            } else {
                QrError::Invalid
            });
        }
        let mut fields = rest.splitn(4, ':');
        let purpose = fields
            .next()
            .and_then(QrPurpose::from_tag)
            .ok_or(QrError::Invalid)?;
        let fingerprint = fields
            .next()
            .and_then(decode_fingerprint)
            .ok_or(QrError::Invalid)?;
        let secret = fields
            .next()
            .and_then(QrSecret::decode)
            .ok_or(QrError::Invalid)?;
        let hints = fields.next().map_or(Ok(Vec::new()), parse_hints)?;
        Ok(Self {
            purpose,
            fingerprint,
            secret,
            hints,
        })
    }

    /// Read a scanned string and refuse it in the wrong flow.
    pub fn parse_for(text: &str, purpose: QrPurpose) -> Result<Self, QrError> {
        let payload = Self::parse(text)?;
        if payload.purpose == purpose {
            Ok(payload)
        } else {
            Err(QrError::Invalid)
        }
    }

    /// The string to draw. Hints that would pass the length cap are left out.
    pub fn render(&self) -> Zeroizing<String> {
        let mut text = Zeroizing::new(String::with_capacity(MAX_PAYLOAD_BYTES));
        for part in [
            SCHEME,
            ":",
            VERSION,
            ":",
            self.purpose.tag(),
            ":",
            &hex(&self.fingerprint),
            ":",
            self.secret.encode().as_str(),
        ] {
            text.push_str(part);
        }
        for hint in self.hints.iter().take(MAX_HINTS) {
            let hint = hint.to_string();
            if text.len() + 1 + hint.len() > MAX_PAYLOAD_BYTES {
                break;
            }
            text.push(':');
            text.push_str(&hint);
        }
        text
    }
}

fn decode_fingerprint(text: &str) -> Option<[u8; FINGERPRINT_BYTES]> {
    if text.len() != FINGERPRINT_BYTES * 2 {
        return None;
    }
    let mut out = [0u8; FINGERPRINT_BYTES];
    for (slot, pair) in out.iter_mut().zip(text.as_bytes().chunks(2)) {
        *slot = (lower_hex(pair[0])? << 4) | lower_hex(pair[1])?;
    }
    Some(out)
}

fn lower_hex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        _ => None,
    }
}

fn parse_hints(mut rest: &str) -> Result<Vec<SocketAddr>, QrError> {
    let mut hints = Vec::new();
    loop {
        let end = hint_end(rest).ok_or(QrError::Invalid)?;
        let (token, after) = rest.split_at(end);
        hints.push(parse_hint(token)?);
        if hints.len() > MAX_HINTS {
            return Err(QrError::Invalid);
        }
        if after.is_empty() {
            return Ok(hints);
        }
        rest = after.strip_prefix(':').ok_or(QrError::Invalid)?;
    }
}

fn hint_end(rest: &str) -> Option<usize> {
    let host_end = if rest.starts_with('[') {
        rest.find(']')? + 1
    } else {
        rest.find(':')?
    };
    let port = rest[host_end..].strip_prefix(':')?;
    let port_len = port.find(':').unwrap_or(port.len());
    Some(host_end + 1 + port_len)
}

fn parse_hint(token: &str) -> Result<SocketAddr, QrError> {
    let addr: SocketAddr = token.parse().map_err(|_| QrError::Invalid)?;
    let scoped = matches!(addr, SocketAddr::V6(v6) if v6.scope_id() != 0);
    let ip = addr.ip();
    let lan = !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_multicast()
        || matches!(ip, std::net::IpAddr::V4(v4) if v4.is_broadcast()));
    let canonical = addr.port() != 0 && lan && !scoped && addr.to_string() == token;
    if canonical {
        Ok(addr)
    } else {
        Err(QrError::Invalid)
    }
}

// -- proof -------------------------------------------------------------------

/// Who produces a proof.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QrRole {
    Scanner,
    Shower,
}

fn proof_mac(secret: &QrSecret, handshake_hash: &[u8], role: QrRole) -> HmacSha256 {
    let mut mac = <HmacSha256 as KeyInit>::new_from_slice(secret.as_bytes())
        .expect("hmac takes keys of any length");
    mac.update(b"kopek-qr-proof");
    mac.update(handshake_hash);
    mac.update(&[u8::from(role == QrRole::Shower)]);
    mac
}

/// `HMAC-SHA256(secret, "kopek-qr-proof" || handshake_hash || role)`.
pub fn proof(secret: &QrSecret, handshake_hash: &[u8], role: QrRole) -> [u8; 32] {
    proof_mac(secret, handshake_hash, role)
        .finalize()
        .into_bytes()
        .into()
}

/// Check a proof (constant time).
pub fn verify_proof(secret: &QrSecret, handshake_hash: &[u8], role: QrRole, proof: &[u8]) -> bool {
    proof_mac(secret, handshake_hash, role)
        .verify_slice(proof)
        .is_ok()
}

// -- window ------------------------------------------------------------------

/// Why a window no longer takes attempts.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowClosed {
    Expired,
    Spent,
    Cancelled,
    TooManyAttempts,
}

/// Why a proof was not accepted.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowFailure {
    Closed(WindowClosed),
    Wrong { attempts_left: u32 },
}

/// The shown QR as a one-time credential: it lives at most the receive
/// window, is spent by the first success (by proof or by the typed code),
/// and three failures of either kind close it.
pub struct QrWindow {
    secret: QrSecret,
    code: Option<Zeroizing<String>>,
    opened: Instant,
    attempts_left: u32,
    closed: Option<WindowClosed>,
}

impl std::fmt::Debug for QrWindow {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("QrWindow")
            .field("attempts_left", &self.attempts_left)
            .field("closed", &self.closed)
            .finish_non_exhaustive()
    }
}

impl QrWindow {
    pub fn open(secret: QrSecret, now: Instant) -> Self {
        Self {
            secret,
            code: None,
            opened: now,
            attempts_left: CODE_ATTEMPTS,
            closed: None,
        }
    }

    /// The six digits this window also takes typed (a sync pairing's; a
    /// vault transfer keeps its code next to the window).
    #[must_use]
    pub fn with_code(mut self, code: String) -> Self {
        self.code = Some(Zeroizing::new(code));
        self
    }

    pub fn code(&self) -> Option<&str> {
        self.code.as_ref().map(|code| code.as_str())
    }

    pub fn secret(&self) -> &QrSecret {
        &self.secret
    }

    pub fn attempts_left(&self) -> u32 {
        self.attempts_left
    }

    /// Whether an attempt (of either kind) may start now.
    pub fn admit(&mut self, now: Instant) -> Result<(), WindowClosed> {
        if self.closed.is_none()
            && now.saturating_duration_since(self.opened)
                >= Duration::from_secs(RECEIVE_WINDOW_SECS)
        {
            self.closed = Some(WindowClosed::Expired);
        }
        self.closed.map_or(Ok(()), Err)
    }

    /// One failed attempt of either kind; the attempts left (0 closes the window).
    pub fn fail(&mut self) -> u32 {
        self.attempts_left = self.attempts_left.saturating_sub(1);
        if self.attempts_left == 0 && self.closed.is_none() {
            self.closed = Some(WindowClosed::TooManyAttempts);
        }
        self.attempts_left
    }

    /// An attempt succeeded: nothing else may use this window. A window that
    /// closed meanwhile (cancelled, expired, locked) is not spent but refused.
    pub fn spend(&mut self, now: Instant) -> Result<(), WindowClosed> {
        self.admit(now)?;
        self.closed = Some(WindowClosed::Spent);
        Ok(())
    }

    pub fn cancel(&mut self) {
        self.closed.get_or_insert(WindowClosed::Cancelled);
    }

    /// Check a scanner's proof for this connection; success spends the window.
    pub fn verify_proof(
        &mut self,
        handshake_hash: &[u8],
        role: QrRole,
        proof: &[u8],
        now: Instant,
    ) -> Result<(), WindowFailure> {
        self.admit(now).map_err(WindowFailure::Closed)?;
        if verify_proof(&self.secret, handshake_hash, role, proof) {
            return self.spend(now).map_err(WindowFailure::Closed);
        }
        Err(WindowFailure::Wrong {
            attempts_left: self.fail(),
        })
    }
}
