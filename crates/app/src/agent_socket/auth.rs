//! Who is on the other end (spec `vault-cli`, E4): a pair request while the
//! owner holds «Подключить агента» open, or a paired agent proving its key.
//!
//! The server's first frame carries a fresh 32-byte challenge, the vault id
//! and the socket path. A paired agent answers with an Ed25519 signature of
//! [`signed_message`] by the key the vault stores for it, so a signature
//! is good for one connection to one vault on one socket. Ed25519 is
//! `ring`'s, already in the tree through rustls; the QR pairing has no
//! signature to reuse (it proves keys inside a Noise handshake).

use chrono::Utc;
use kopek_usecases::model::vault::VaultDoc;
use kopek_usecases::usecases::agent::pairing::{self, PUBLIC_KEY_BYTES};
use ring::signature::{ED25519, UnparsedPublicKey};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, Runtime};

use super::protocol::CallError;
use super::seams::{Admission, AgentAuth, AgentId, Challenge};

/// Bytes of an Ed25519 signature.
pub const SIGNATURE_BYTES: usize = 64;
/// Separates these signatures from any other use of the agent's key.
const DOMAIN: &[u8] = b"kopek-agent-auth-v1\0";

/// A fresh challenge for one connection.
pub fn new_challenge(vault_id: &str, socket_path: &str) -> Challenge {
    use rand::Rng;
    use rand::rand_core::UnwrapErr;
    use rand::rngs::SysRng;
    let mut nonce = [0u8; 32];
    UnwrapErr(SysRng).fill_bytes(&mut nonce);
    Challenge {
        nonce,
        vault_id: vault_id.into(),
        socket_path: socket_path.into(),
    }
}

/// The server's first frame: what the agent signs, in the clear.
pub fn challenge_frame(challenge: &Challenge) -> Value {
    json!({
        "protocol": 1,
        "challenge": hex(&challenge.nonce),
        "vault": challenge.vault_id,
        "socket": challenge.socket_path,
    })
}

/// `DOMAIN || challenge || len(vault id) || vault id || len(path) || path`,
/// lengths as 4-byte big endian.
pub fn signed_message(challenge: &Challenge) -> Vec<u8> {
    let mut message = Vec::with_capacity(
        DOMAIN.len() + 32 + 8 + challenge.vault_id.len() + challenge.socket_path.len(),
    );
    message.extend_from_slice(DOMAIN);
    message.extend_from_slice(&challenge.nonce);
    for part in [&challenge.vault_id, &challenge.socket_path] {
        let length = u32::try_from(part.len()).unwrap_or(u32::MAX);
        message.extend_from_slice(&length.to_be_bytes());
        message.extend_from_slice(part.as_bytes());
    }
    message
}

/// Whether `signature_hex` is the stored key's signature of `message`.
pub fn verify(public_key_hex: &str, message: &[u8], signature_hex: &str) -> bool {
    let (Some(key), Some(signature)) = (unhex(public_key_hex), unhex(signature_hex)) else {
        return false;
    };
    key.len() == PUBLIC_KEY_BYTES
        && signature.len() == SIGNATURE_BYTES
        && UnparsedPublicKey::new(&ED25519, &key)
            .verify(message, &signature)
            .is_ok()
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    bytes.iter().fold(String::new(), |mut text, byte| {
        let _ = write!(text, "{byte:02x}");
        text
    })
}

fn unhex(text: &str) -> Option<Vec<u8>> {
    if !text.len().is_multiple_of(2) || text.len() > 256 {
        return None;
    }
    (0..text.len())
        .step_by(2)
        .map(|index| u8::from_str_radix(text.get(index..index + 2)?, 16).ok())
        .collect()
}

fn unknown() -> CallError {
    CallError::new("AGENT_UNKNOWN", "this agent is not paired")
}

/// The `hello` of a paired agent against the vault: the agent, or
/// `AGENT_UNKNOWN` for an unknown, revoked or other-device agent and for a
/// signature that does not match (one code: the reason is not told).
pub fn check_hello(
    doc: &VaultDoc,
    device_id: &str,
    hello: &Value,
    challenge: &Challenge,
) -> Result<AgentId, CallError> {
    let id = hello["agent"].as_str().ok_or_else(unknown)?;
    let signature = hello["signature"].as_str().ok_or_else(unknown)?;
    let agent = pairing::active_agent(doc, device_id, id).ok_or_else(unknown)?;
    if !verify(&agent.public_key, &signed_message(challenge), signature) {
        return Err(unknown());
    }
    Ok(AgentId(agent.id.clone()))
}

/// The real check: the vault open now, this device's id, the pairing window.
pub struct VaultAuth<R: Runtime> {
    pub app: AppHandle<R>,
    pub device_id: String,
}

impl<R: Runtime> AgentAuth for VaultAuth<R> {
    fn authenticate(&self, hello: &Value, challenge: &Challenge) -> Result<Admission, CallError> {
        match hello["op"].as_str() {
            Some("pair") => {
                let name = hello["name"].as_str().unwrap_or_default();
                let public_key = hello["public_key"].as_str().unwrap_or_default();
                let (code, expires_in) =
                    crate::commands::agents::offer_pairing(&self.app, name, public_key)
                        .map_err(|refusal| CallError::new(refusal.code(), refusal.message()))?;
                Ok(Admission::Reply(json!({
                    "pairing": { "code": code, "expires_in": expires_in }
                })))
            }
            Some("hello") => {
                let state = self.app.state::<crate::commands::AppState>();
                let mut guard = state
                    .vault
                    .lock()
                    .map_err(|_| CallError::new("UNKNOWN", "vault lock poisoned"))?;
                let vault = guard
                    .as_mut()
                    .ok_or_else(|| CallError::new("REQUIRES_UNLOCK", "the vault is locked"))?;
                if vault.doc.id != challenge.vault_id {
                    return Err(CallError::new(
                        "AGENT_VAULT_CHANGED",
                        "another vault is open now",
                    ));
                }
                let agent = check_hello(&vault.doc, &self.device_id, hello, challenge)?;
                pairing::note_seen(vault, &self.device_id, &agent.0, Utc::now());
                Ok(Admission::Agent(agent))
            }
            _ => Err(CallError::new(
                "BAD_REQUEST",
                "the hello is {op: \"hello\" | \"pair\", …}",
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use kopek_model::{AgentRights, PairedAgent};
    use ring::signature::{Ed25519KeyPair, KeyPair};

    use super::*;

    const DEVICE: &str = "device-a";

    fn key_pair(seed: u8) -> Ed25519KeyPair {
        Ed25519KeyPair::from_seed_unchecked(&[seed; 32]).expect("key")
    }

    fn doc_with(pair: &Ed25519KeyPair, device: &str, revoked: bool) -> VaultDoc {
        VaultDoc {
            id: "vault-1".into(),
            agents: vec![PairedAgent {
                id: "agent-1".into(),
                name: "helper".into(),
                public_key: hex(pair.public_key().as_ref()),
                device_id: device.into(),
                created_at: "2026-12-12T10:00:00Z".into(),
                last_seen: None,
                rights: AgentRights::default(),
                ask_every_change: false,
                revoked_at: revoked.then(|| "2026-12-12T11:00:00Z".into()),
            }],
            ..VaultDoc::default()
        }
    }

    fn challenge() -> Challenge {
        new_challenge("vault-1", "/run/user/1000/kopek-dev/42.sock")
    }

    fn hello(pair: &Ed25519KeyPair, challenge: &Challenge) -> Value {
        let signature = pair.sign(&signed_message(challenge));
        json!({ "op": "hello", "agent": "agent-1", "signature": hex(signature.as_ref()) })
    }

    #[test]
    fn agent_signature_of_the_challenge_lets_the_agent_in() {
        let pair = key_pair(7);
        let challenge = challenge();
        let doc = doc_with(&pair, DEVICE, false);
        let agent = check_hello(&doc, DEVICE, &hello(&pair, &challenge), &challenge).unwrap();
        assert_eq!(agent.0, "agent-1");
    }

    #[test]
    fn agent_signature_replayed_on_a_new_connection_fails() {
        let pair = key_pair(7);
        let old = challenge();
        let doc = doc_with(&pair, DEVICE, false);
        let fresh = challenge();
        assert_ne!(old.nonce, fresh.nonce);
        let refused = check_hello(&doc, DEVICE, &hello(&pair, &old), &fresh).unwrap_err();
        assert_eq!(refused.code, "AGENT_UNKNOWN");
    }

    #[test]
    fn agent_signature_bound_to_the_vault_and_the_socket() {
        let pair = key_pair(7);
        let doc = doc_with(&pair, DEVICE, false);
        let challenge = challenge();
        let signed = hello(&pair, &challenge);
        let other_vault = Challenge {
            vault_id: "vault-2".into(),
            ..challenge.clone()
        };
        let other_socket = Challenge {
            socket_path: "/tmp/elsewhere.sock".into(),
            ..challenge.clone()
        };
        assert!(check_hello(&doc, DEVICE, &signed, &other_vault).is_err());
        assert!(check_hello(&doc, DEVICE, &signed, &other_socket).is_err());
    }

    #[test]
    fn agent_signed_by_a_wrong_key_fails() {
        let stored = key_pair(7);
        let thief = key_pair(8);
        let challenge = challenge();
        let doc = doc_with(&stored, DEVICE, false);
        let refused =
            check_hello(&doc, DEVICE, &hello(&thief, &challenge), &challenge).unwrap_err();
        assert_eq!(refused.code, "AGENT_UNKNOWN");
    }

    #[test]
    fn agent_revoked_or_of_another_device_fails() {
        let pair = key_pair(7);
        let challenge = challenge();
        let signed = hello(&pair, &challenge);
        let revoked = doc_with(&pair, DEVICE, true);
        assert_eq!(
            check_hello(&revoked, DEVICE, &signed, &challenge)
                .unwrap_err()
                .code,
            "AGENT_UNKNOWN"
        );
        let copied = doc_with(&pair, "device-b", false);
        assert_eq!(
            check_hello(&copied, DEVICE, &signed, &challenge)
                .unwrap_err()
                .code,
            "AGENT_UNKNOWN"
        );
    }

    #[test]
    fn agent_hello_with_garbage_never_panics() {
        let pair = key_pair(7);
        let challenge = challenge();
        let doc = doc_with(&pair, DEVICE, false);
        for hello in [
            json!({}),
            json!({ "op": "hello", "agent": "agent-1" }),
            json!({ "op": "hello", "agent": "agent-1", "signature": "zz" }),
            json!({ "op": "hello", "agent": "agent-1", "signature": "é".repeat(64) }),
            json!({ "op": "hello", "agent": "agent-1", "signature": "ab".repeat(64) }),
            json!({ "op": "hello", "agent": 5, "signature": [] }),
        ] {
            assert!(check_hello(&doc, DEVICE, &hello, &challenge).is_err());
        }
        assert!(!verify("ab", b"message", &"00".repeat(64)));
    }
}
