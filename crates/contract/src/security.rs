//! IPC types of the vault protection: levels, autolock, biometrics, the move
//! to the crypto level. Inputs holding a password have no `Debug`, so that one
//! cannot reach a log by accident.

use serde::{Deserialize, Serialize};

pub use kopek_crypto::level::{
    ExchangeKeyState, PasswordStrength, PasswordStrengthReport, RaiseStage, SecurityLevel,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum BiometricState {
    Unavailable,
    Available,
    Enabled,
    PasswordRequired,
}

/// Sleep and the lock screen always close the vault, so there is no field for them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AutolockSettings {
    pub enabled: bool,
    /// Idle minutes: 1 or 5-60; `0` = at once when the window is minimised or
    /// hidden (on Android, when the app leaves the screen), with no idle timer.
    pub minutes: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SecurityState {
    pub level: SecurityLevel,
    pub min_allowed_level: SecurityLevel,
    pub has_device_keys: bool,
    pub autolock: AutolockSettings,
    pub biometric: BiometricState,
    pub pin_retry_after_secs: Option<u32>,
}

#[derive(Default, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RaiseToCryptoInput {
    pub current_password: String,
    pub new_password: String,
    pub backup_path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RaiseToCryptoReport {
    pub level: SecurityLevel,
    pub backup_path: String,
}

/// Payload of the `security-raise-progress` event.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RaiseProgress {
    pub stage: RaiseStage,
}

#[derive(Default, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ValidatePasswordStrengthInput {
    pub password: String,
}

#[derive(Default, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BiometricEnableInput {
    pub password: String,
}

#[derive(Default, Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BiometricUnlockInput {
    pub path: String,
}

/// What a biometric confirmation lets through (one action, never a password).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum BiometricPurpose {
    /// Sending the open vault to another device.
    VaultTransfer,
}

/// The proof of a fingerprint check: a one-shot token the next command takes
/// instead of the typed password. It carries nothing of the password.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BiometricConfirmation {
    pub token: String,
    /// Seconds the token stays valid.
    pub expires_in_secs: u32,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn security_state_has_the_shape_the_frontend_reads() {
        let state = SecurityState {
            level: SecurityLevel::Crypto,
            min_allowed_level: SecurityLevel::Pin,
            has_device_keys: true,
            autolock: AutolockSettings {
                enabled: true,
                minutes: 15,
            },
            biometric: BiometricState::PasswordRequired,
            pin_retry_after_secs: None,
        };
        let json = serde_json::to_value(&state).expect("serialize");
        assert_eq!(
            json,
            serde_json::json!({
                "level": "crypto",
                "min_allowed_level": "pin",
                "has_device_keys": true,
                "autolock": { "enabled": true, "minutes": 15 },
                "biometric": "password_required",
                "pin_retry_after_secs": null,
            })
        );
        let back: SecurityState = serde_json::from_value(json).expect("deserialize");
        assert_eq!(back, state);
    }

    #[test]
    fn raise_progress_names_the_stage() {
        let progress = RaiseProgress {
            stage: RaiseStage::Reencrypt,
        };
        assert_eq!(
            serde_json::to_value(progress).expect("serialize"),
            serde_json::json!({ "stage": "reencrypt" })
        );
    }
}
