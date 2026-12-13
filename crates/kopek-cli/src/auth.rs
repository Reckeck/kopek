//! The app's challenge and what the agent signs, as the app's
//! `agent_socket/auth.rs` checks it:
//! `"kopek-agent-auth-v1\0" || challenge || len(vault) || vault || len(socket) || socket`,
//! lengths as 4-byte big endian. The shared test vector below is also in the app's tests.

use serde_json::Value;

use crate::error::CliError;

const DOMAIN: &[u8] = b"kopek-agent-auth-v1\0";

/// The server's first frame.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Challenge {
    pub nonce: [u8; 32],
    pub vault: String,
    pub socket: String,
}

impl Challenge {
    /// From the first frame's `ok` value.
    pub fn parse(value: &Value) -> Result<Self, CliError> {
        let bad = || CliError::new("BAD_ANSWER", "the app's first frame is not a challenge");
        if value["protocol"].as_u64() != Some(1) {
            return Err(CliError::new(
                "PROTOCOL",
                format!(
                    "the app speaks agent protocol {}, this client 1: update one of them",
                    value["protocol"]
                ),
            ));
        }
        let nonce: [u8; 32] = value["challenge"]
            .as_str()
            .and_then(unhex)
            .and_then(|bytes| bytes.try_into().ok())
            .ok_or_else(bad)?;
        Ok(Self {
            nonce,
            vault: value["vault"].as_str().ok_or_else(bad)?.to_owned(),
            socket: value["socket"].as_str().ok_or_else(bad)?.to_owned(),
        })
    }

    pub fn signed_message(&self) -> Vec<u8> {
        let mut message =
            Vec::with_capacity(DOMAIN.len() + 40 + self.vault.len() + self.socket.len());
        message.extend_from_slice(DOMAIN);
        message.extend_from_slice(&self.nonce);
        for part in [&self.vault, &self.socket] {
            let length = u32::try_from(part.len()).unwrap_or(u32::MAX);
            message.extend_from_slice(&length.to_be_bytes());
            message.extend_from_slice(part.as_bytes());
        }
        message
    }
}

pub fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    bytes.iter().fold(String::new(), |mut text, byte| {
        let _ = write!(text, "{byte:02x}");
        text
    })
}

pub fn unhex(text: &str) -> Option<Vec<u8>> {
    if !text.len().is_multiple_of(2) {
        return None;
    }
    (0..text.len())
        .step_by(2)
        .map(|index| u8::from_str_radix(text.get(index..index + 2)?, 16).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use ring::signature::{Ed25519KeyPair, KeyPair};
    use serde_json::json;

    use super::*;

    /// The same three strings are in the app's `agent_socket/auth.rs` tests.
    const SIGNED_MESSAGE_VECTOR: &str = "6b6f70656b2d6167656e742d617574682d7631000101010101010101010101010101010101010101010101010101010101010101000000077661756c742d31000000262f72756e2f757365722f313030302f6b6f70656b2d6465762f6167656e742d34322e736f636b";
    const PUBLIC_KEY_VECTOR: &str =
        "ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c";
    const SIGNATURE_VECTOR: &str = "0974f6945f2e33217e888fb29e3c4b661e197ba66f025468d135282596eecdccedd0e48a4d3db26290518ea12bf50cf93a6a7c4457c31c5bfb6a54678ae62202";

    fn vector_challenge() -> Challenge {
        Challenge {
            nonce: [1; 32],
            vault: "vault-1".into(),
            socket: "/run/user/1000/kopek-dev/agent-42.sock".into(),
        }
    }

    #[test]
    fn the_signed_message_and_signature_match_the_shared_vector() {
        let pair = Ed25519KeyPair::from_seed_unchecked(&[7; 32]).unwrap();
        let message = vector_challenge().signed_message();
        assert_eq!(hex(&message), SIGNED_MESSAGE_VECTOR);
        assert_eq!(hex(pair.public_key().as_ref()), PUBLIC_KEY_VECTOR);
        assert_eq!(hex(pair.sign(&message).as_ref()), SIGNATURE_VECTOR);
    }

    #[test]
    fn a_challenge_frame_parses_or_is_refused() {
        let frame = json!({
            "protocol": 1,
            "challenge": "01".repeat(32),
            "vault": "vault-1",
            "socket": "/run/user/1000/kopek-dev/agent-42.sock",
        });
        assert_eq!(Challenge::parse(&frame).unwrap(), vector_challenge());
        let mut newer = frame.clone();
        newer["protocol"] = json!(2);
        assert_eq!(Challenge::parse(&newer).unwrap_err().code, "PROTOCOL");
        let mut short = frame;
        short["challenge"] = json!("0101");
        assert_eq!(Challenge::parse(&short).unwrap_err().code, "BAD_ANSWER");
        assert_eq!(unhex("abc"), None);
        assert_eq!(unhex("zz"), None);
        assert_eq!(hex(&unhex("00ff10").unwrap()), "00ff10");
    }
}
