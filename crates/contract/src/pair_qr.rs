//! IPC types of pairing by QR (`pair_qr_*`). The payload string of the code
//! never appears here: the screen gets the picture and the typed code, and
//! the secret read from a scan stays in Rust until the user confirms.

use std::fmt;

use serde::{Deserialize, Serialize};

use kopek_base::secret::Hidden;

/// Which flow a code belongs to.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum PairQrPurpose {
    /// Handing a vault to a new device.
    Transfer,
    /// Pairing two devices that hold the same vault.
    Sync,
}

/// What the screen of the showing device draws.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PairQrView {
    /// The QR as an SVG picture.
    pub payload_svg: String,
    /// The name other devices see this one by.
    pub name: String,
    /// The first bytes of this device's key as `ab12 cd34`.
    pub short_key: String,
    /// When the code stops working (ms since the epoch).
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub expires_at_ms: i64,
    /// The six digits to type on the other device instead of scanning.
    pub code: Option<String>,
}

impl fmt::Debug for PairQrView {
    fn fmt(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result {
        out.debug_struct("PairQrView")
            .field("payload_svg", &Hidden)
            .field("name", &self.name)
            .field("short_key", &self.short_key)
            .field("expires_at_ms", &self.expires_at_ms)
            .field("code", &Hidden)
            .finish()
    }
}

/// Where a pairing opened by a shown code stands, for the show screen.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "kebab-case")]
pub enum PairQrState {
    /// A device reached this one and is proving the code.
    PeerConnected,
    /// The devices trust each other now.
    Done,
    /// The attempt ended without pairing (`error_code` says why).
    Failed,
}

/// Event `pair-qr-state`: carries no code, secret or key.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PairQrStateEvent {
    pub purpose: PairQrPurpose,
    pub state: PairQrState,
    /// The stable error code (`SYNC_BAD_CODE`, `SYNC_QR_EXPIRED`, ...) of a failure.
    pub error_code: Option<String>,
}

/// The device a scanned code names, to confirm before anything connects.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PairTarget {
    /// Names this scan in `pair_qr_connect`; carries nothing of the code.
    pub token: String,
    /// What discovery heard the device called, if it was found.
    pub name: Option<String>,
    pub short_key: String,
    pub purpose: PairQrPurpose,
}

/// "Continue" on the confirmation: connect to the scanned device.
#[derive(Default, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PairQrConnectInput {
    pub token: String,
    /// The vault password typed again (vault transfer only).
    #[serde(default)]
    pub password: Option<String>,
    /// A fingerprint confirmation (`biometric_confirm`) instead of the password.
    #[serde(default)]
    pub confirmation: Option<String>,
}

impl fmt::Debug for PairQrConnectInput {
    fn fmt(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result {
        out.debug_struct("PairQrConnectInput")
            .field("token", &self.token)
            .field("password", &Hidden)
            .field("confirmation", &Hidden)
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_shown_view_hides_the_picture_and_the_code_in_debug() {
        let view = PairQrView {
            payload_svg: "<svg>drawn secret</svg>".into(),
            name: "Laptop".into(),
            short_key: "ab12 cd34".into(),
            expires_at_ms: 5,
            code: Some("123456".into()),
        };
        let printed = format!("{view:?}");
        assert!(!printed.contains("drawn secret"));
        assert!(!printed.contains("123456"));
        assert!(printed.contains("Laptop"));
    }

    #[test]
    fn the_connect_input_hides_the_password_in_debug() {
        let input = PairQrConnectInput {
            token: "t".into(),
            password: Some("hunter2".into()),
            confirmation: Some("tok-9f2".into()),
        };
        let printed = format!("{input:?}");
        assert!(!printed.contains("hunter2"));
        assert!(!printed.contains("tok-9f2"));
    }

    #[test]
    fn a_connect_input_without_a_password_is_read() {
        let input: PairQrConnectInput = serde_json::from_str(r#"{"token":"t"}"#).unwrap();
        assert_eq!(input.password, None);
        assert_eq!(input.confirmation, None);
    }
}
