//! A fingerprint as proof of presence for an open vault. The OS releases the
//! sealed password, it is compared with the open vault's inside Rust and
//! dropped; what leaves is a one-shot token bound to a purpose and a vault.
//! The 7-day window is not touched: only a typed password extends it.

use kopek_usecases::ipc_contract::security::{
    BiometricConfirmation, BiometricPurpose, BiometricState,
};
use zeroize::Zeroizing;

use super::{BioError, BiometricVault, Clock, Gate};

/// How long a confirmation may wait for the action it is meant for.
pub const CONFIRMATION_SECS: u64 = 60;

/// What the open vault says about the released password.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecretCheck {
    Matched,
    /// The vault is open and the password is not its own.
    Mismatched,
    /// The vault asked about is no longer the open one (locked, switched).
    NotOpen,
}

/// Judge a released password against what is open: only the vault at `expected`
/// may answer, and only it can say the password is wrong.
pub fn judge_open(
    open: Option<&std::path::Path>,
    expected: &std::path::Path,
    password_fits: impl FnOnce() -> bool,
) -> SecretCheck {
    match open {
        Some(path) if path == expected => {
            if password_fits() {
                SecretCheck::Matched
            } else {
                SecretCheck::Mismatched
            }
        }
        _ => SecretCheck::NotOpen,
    }
}

/// Release the sealed password after the OS gesture and let `check` judge it.
/// Only a password the open vault refuses means the binding is stale: it goes.
/// A vault that closed or changed meanwhile fails without touching the binding.
pub fn release_and_check<B: BiometricVault, C: Clock>(
    gate: &Gate<B, C>,
    vault_id: &str,
    check: impl FnOnce(&str) -> SecretCheck,
) -> Result<(), BioError> {
    match gate.state(vault_id) {
        BiometricState::Enabled => {}
        BiometricState::Unavailable => return Err(BioError::Unavailable),
        BiometricState::Available => return Err(BioError::NotEnabled),
        BiometricState::PasswordRequired => return Err(BioError::PasswordRequired),
    }
    let secret = gate.unlock(vault_id)?;
    let text = std::str::from_utf8(&secret).map_err(|_| BioError::Failed)?;
    match check(text) {
        SecretCheck::Matched => Ok(()),
        SecretCheck::NotOpen => Err(BioError::Failed),
        SecretCheck::Mismatched => {
            gate.disable(vault_id);
            Err(BioError::Invalidated)
        }
    }
}

/// Proof that a fingerprint confirmation was spent for one vault. It exists
/// only as the result of [`Confirmations::consume`].
#[derive(Debug)]
pub struct Spent {
    vault_id: String,
}

impl Spent {
    /// The vault the confirmation was given for (its path).
    pub fn vault_id(&self) -> &str {
        &self.vault_id
    }
}

struct Entry {
    token: Zeroizing<String>,
    purpose: BiometricPurpose,
    vault_id: String,
    expires_at: u64,
}

/// The one pending confirmation (a new one replaces it).
#[derive(Default)]
pub struct Confirmations {
    pending: Option<Entry>,
}

impl Confirmations {
    pub fn issue(
        &mut self,
        purpose: BiometricPurpose,
        vault_id: &str,
        now: u64,
    ) -> BiometricConfirmation {
        let bytes: [u8; 16] = rand::random();
        let token: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
        self.pending = Some(Entry {
            token: Zeroizing::new(token.clone()),
            purpose,
            vault_id: vault_id.to_owned(),
            expires_at: now + CONFIRMATION_SECS,
        });
        BiometricConfirmation {
            token,
            expires_in_secs: CONFIRMATION_SECS as u32,
        }
    }

    /// Spend the confirmation: valid once, for its purpose and vault, until it expires.
    /// A wrong token leaves the pending one alone.
    pub fn consume(
        &mut self,
        token: &str,
        purpose: BiometricPurpose,
        vault_id: &str,
        now: u64,
    ) -> Result<Spent, BioError> {
        let entry = self.pending.as_ref().ok_or(BioError::ConfirmationInvalid)?;
        if !same_bytes(entry.token.as_bytes(), token.as_bytes()) {
            return Err(BioError::ConfirmationInvalid);
        }
        let usable =
            entry.purpose == purpose && entry.vault_id == vault_id && now <= entry.expires_at;
        let vault_id = entry.vault_id.clone();
        self.pending = None;
        usable
            .then_some(Spent { vault_id })
            .ok_or(BioError::ConfirmationInvalid)
    }

    /// The vault closed: nothing may outlive it.
    pub fn clear(&mut self) {
        self.pending = None;
    }
}

/// Equal without stopping at the first difference.
fn same_bytes(left: &[u8], right: &[u8]) -> bool {
    left.len() == right.len()
        && left
            .iter()
            .zip(right)
            .fold(0u8, |diff, (one, other)| diff | (one ^ other))
            == 0
}

#[cfg(test)]
mod tests {
    use super::super::tests::gate;
    use super::*;

    const VAULT: &str = "vault-a";
    const NOW: u64 = 5_000;

    fn check(matched: bool) -> SecretCheck {
        if matched {
            SecretCheck::Matched
        } else {
            SecretCheck::Mismatched
        }
    }

    #[test]
    fn only_the_expected_open_vault_can_call_a_password_wrong() {
        use std::path::Path;
        let expected = Path::new("/v/a.wallet");
        let fits = |answer: bool| move || answer;
        assert_eq!(
            judge_open(None, expected, fits(false)),
            SecretCheck::NotOpen
        );
        let other = Some(Path::new("/v/b.wallet"));
        assert_eq!(
            judge_open(other, expected, fits(false)),
            SecretCheck::NotOpen
        );
        assert_eq!(
            judge_open(Some(expected), expected, fits(true)),
            SecretCheck::Matched
        );
        assert_eq!(
            judge_open(Some(expected), expected, fits(false)),
            SecretCheck::Mismatched
        );
    }

    #[test]
    fn a_closed_or_switched_vault_fails_without_wiping_the_binding() {
        let (gate, backend, _clock, _dir) = gate(true);
        gate.enable(VAULT, b"pw").expect("enable");
        let result = release_and_check(&gate, VAULT, |_| SecretCheck::NotOpen);
        assert_eq!(result, Err(BioError::Failed));
        assert_eq!(gate.state(VAULT), BiometricState::Enabled);
        assert_eq!(backend.secrets.borrow().len(), 1);
    }

    fn confirmed(token: &BiometricConfirmation) -> String {
        token.token.clone()
    }

    #[test]
    fn the_right_secret_passes_and_the_window_is_left_alone() {
        let (gate, _backend, clock, _dir) = gate(true);
        gate.enable(VAULT, b"pw").expect("enable");
        let start = clock.0.get();
        clock.0.set(start + 6 * 24 * 60 * 60);
        assert_eq!(
            release_and_check(&gate, VAULT, |text| check(text == "pw")),
            Ok(())
        );
        clock.0.set(start + 7 * 24 * 60 * 60 + 1);
        assert_eq!(gate.state(VAULT), BiometricState::PasswordRequired);
    }

    #[test]
    fn a_wrong_secret_is_refused_and_the_stale_binding_goes() {
        let (gate, backend, _clock, _dir) = gate(true);
        gate.enable(VAULT, b"old").expect("enable");
        let result = release_and_check(&gate, VAULT, |text| check(text == "new"));
        assert_eq!(result, Err(BioError::Invalidated));
        assert_eq!(gate.state(VAULT), BiometricState::Available);
        assert!(backend.secrets.borrow().is_empty());
    }

    #[test]
    fn a_closed_window_or_a_missing_backend_is_unavailable_without_a_prompt() {
        let (gate, _backend, clock, _dir) = gate(true);
        assert_eq!(
            release_and_check(&gate, VAULT, |_| panic!("no secret without a binding")),
            Err(BioError::NotEnabled)
        );
        gate.enable(VAULT, b"pw").expect("enable");
        clock.0.set(clock.0.get() + 7 * 24 * 60 * 60 + 1);
        assert_eq!(
            release_and_check(&gate, VAULT, |_| panic!("window closed")),
            Err(BioError::PasswordRequired)
        );
        let (bare, _backend, _clock, _dir) = super::super::tests::gate(false);
        assert_eq!(
            release_and_check(&bare, VAULT, |_| panic!("no backend")),
            Err(BioError::Unavailable)
        );
    }

    #[test]
    fn a_confirmation_works_once() {
        let mut store = Confirmations::default();
        let token = confirmed(&store.issue(BiometricPurpose::VaultTransfer, VAULT, NOW));
        let purpose = BiometricPurpose::VaultTransfer;
        assert!(store.consume(&token, purpose, VAULT, NOW + 1).is_ok());
        assert_eq!(
            store.consume(&token, purpose, VAULT, NOW + 2).unwrap_err(),
            BioError::ConfirmationInvalid
        );
    }

    #[test]
    fn an_expired_or_foreign_confirmation_is_refused() {
        let purpose = BiometricPurpose::VaultTransfer;
        let mut store = Confirmations::default();
        let token = confirmed(&store.issue(purpose, VAULT, NOW));
        assert!(
            store
                .consume(&token, purpose, VAULT, NOW + CONFIRMATION_SECS + 1)
                .is_err()
        );
        let token = confirmed(&store.issue(purpose, VAULT, NOW));
        assert!(
            store.consume(&token, purpose, "vault-b", NOW).is_err(),
            "another vault"
        );
        let token = confirmed(&store.issue(purpose, VAULT, NOW));
        assert!(
            store.consume("00", purpose, VAULT, NOW).is_err(),
            "a guessed token"
        );
        let spent = store
            .consume(&token, purpose, VAULT, NOW)
            .expect("a guess does not spend it");
        assert_eq!(spent.vault_id(), VAULT);
    }

    #[test]
    fn the_confirmation_carries_no_password() {
        let mut store = Confirmations::default();
        let issued = store.issue(BiometricPurpose::VaultTransfer, VAULT, NOW);
        let wire = serde_json::to_string(&issued).expect("serialize");
        assert!(!wire.contains("hunter2"));
        let value: serde_json::Value = serde_json::from_str(&wire).expect("json");
        let mut keys: Vec<_> = value.as_object().expect("object").keys().cloned().collect();
        keys.sort();
        assert_eq!(keys, ["expires_in_secs", "token"]);
        assert_eq!(issued.token.len(), 32);
    }

    #[test]
    fn a_cleared_store_refuses() {
        let purpose = BiometricPurpose::VaultTransfer;
        let mut store = Confirmations::default();
        let token = confirmed(&store.issue(purpose, VAULT, NOW));
        store.clear();
        assert!(store.consume(&token, purpose, VAULT, NOW).is_err());
    }
}
