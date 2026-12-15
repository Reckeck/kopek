//! An error as the agent sees it: the app's `{code, message}` or one of the
//! client's own, and the process exit code it maps to.

use serde_json::{Value, json};

/// The call went through.
pub const EXIT_OK: i32 = 0;
/// Anything else: the app not found, a broken connection, a time-out, a code not listed below.
pub const EXIT_OTHER: i32 = 1;
/// Refused: not paired, no right, a closed command, pairing closed.
pub const EXIT_REFUSED: i32 = 2;
/// The owner was asked and refused, did not answer in time, or the change came out different.
pub const EXIT_OWNER_REFUSED: i32 = 3;
/// The vault is locked (or another vault was opened): unlock and try again.
pub const EXIT_LOCKED: i32 = 4;
/// Bad arguments or an unknown command.
pub const EXIT_BAD_ARGS: i32 = 5;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CliError {
    pub code: String,
    pub message: String,
    /// More the agent can act on (`candidates` of an ambiguous name), printed beside the code.
    pub details: Option<Value>,
}

impl CliError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            details: None,
        }
    }

    pub fn with_details(mut self, details: Value) -> Self {
        self.details = Some(details);
        self
    }

    /// From the app's `{"code", "message"}`.
    pub fn from_answer(error: &Value) -> Self {
        Self::new(
            error["code"].as_str().unwrap_or("UNKNOWN"),
            error["message"].as_str().unwrap_or_default(),
        )
    }

    pub fn to_json(&self) -> Value {
        let mut value = json!({ "code": self.code, "message": self.message });
        if let (Some(Value::Object(extra)), Some(map)) = (&self.details, value.as_object_mut()) {
            map.extend(extra.clone());
        }
        value
    }

    pub fn exit_code(&self) -> i32 {
        exit_code(&self.code)
    }
}

/// The exit code of an error code.
pub fn exit_code(code: &str) -> i32 {
    match code {
        "AGENT_CLOSED"
        | "AGENT_FORBIDDEN"
        | "AGENT_UNKNOWN"
        | "AGENT_PAIRING_CLOSED"
        | "AGENT_PAIRING_BUSY"
        | "NOT_PAIRED" => EXIT_REFUSED,
        "AGENT_REFUSED" | "AGENT_CHANGED_SINCE" | "AGENT_PAIRING_TIMEOUT" => EXIT_OWNER_REFUSED,
        "REQUIRES_UNLOCK" | "AGENT_VAULT_CHANGED" => EXIT_LOCKED,
        "BAD_ARGS" | "BAD_REQUEST" | "INVALID_INPUT" | "UNKNOWN_COMMAND" | "USAGE"
        | "NOT_FOUND" | "AMBIGUOUS" | "CURRENCY_MISMATCH" | "CRYPTO_ACCOUNT"
        | "UNKNOWN_CURRENCY" | "ACCOUNT_NOT_FIAT" => EXIT_BAD_ARGS,
        _ => EXIT_OTHER,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_documented_code_has_its_exit_code() {
        for (code, exit) in [
            ("AGENT_CLOSED", 2),
            ("AGENT_FORBIDDEN", 2),
            ("AGENT_UNKNOWN", 2),
            ("AGENT_PAIRING_CLOSED", 2),
            ("NOT_PAIRED", 2),
            ("AGENT_REFUSED", 3),
            ("AGENT_CHANGED_SINCE", 3),
            ("AGENT_PAIRING_TIMEOUT", 3),
            ("REQUIRES_UNLOCK", 4),
            ("AGENT_VAULT_CHANGED", 4),
            ("BAD_ARGS", 5),
            ("BAD_REQUEST", 5),
            ("INVALID_INPUT", 5),
            ("UNKNOWN_COMMAND", 5),
            ("AGENT_TIMEOUT", 1),
            ("AGENT_BUSY", 1),
            ("UNKNOWN", 1),
            ("APP_NOT_FOUND", 1),
            ("APP_NOT_TRUSTED", 1),
            ("NOT_FOUND", 5),
            ("AMBIGUOUS", 5),
            ("CURRENCY_MISMATCH", 5),
            ("CRYPTO_ACCOUNT", 5),
            ("UNKNOWN_CURRENCY", 5),
            ("ACCOUNT_NOT_FIAT", 5),
            ("CONNECTION_BROKEN", 1),
        ] {
            assert_eq!(exit_code(code), exit, "{code}");
        }
    }

    #[test]
    fn an_answer_without_fields_is_unknown() {
        let error = CliError::from_answer(&json!({}));
        assert_eq!(error.code, "UNKNOWN");
        assert_eq!(error.exit_code(), EXIT_OTHER);
        assert_eq!(
            CliError::new("BAD_ARGS", "x").to_json(),
            json!({ "code": "BAD_ARGS", "message": "x" })
        );
    }
}
