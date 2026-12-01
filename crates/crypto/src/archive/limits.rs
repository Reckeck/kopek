//! Format limits (D9): what a reader accepts before it allocates.

use kopek_base::error::{Error, Result};

/// Entries one INDEX may hold.
pub const MAX_ENTRIES: usize = 1_000_000;
/// The largest INDEX frame.
pub const MAX_INDEX_LEN: usize = super::frame::MAX_FRAME_LEN;
/// Longest entry id.
pub const MAX_ID_LEN: usize = 128;

/// An entry id: 1..=128 bytes of `[a-z0-9._/-]`, no `..`, no leading `/`.
pub fn check_entry_id(id: &str) -> Result<()> {
    let allowed = |byte: u8| {
        byte.is_ascii_lowercase()
            || byte.is_ascii_digit()
            || matches!(byte, b'.' | b'_' | b'/' | b'-')
    };
    if id.is_empty()
        || id.len() > MAX_ID_LEN
        || id.starts_with('/')
        || id.contains("..")
        || !id.bytes().all(allowed)
    {
        return Err(Error::InvalidInput(format!("bad entry id {id:?}")));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_id_grammar_is_enforced() {
        for good in ["a", "doc/meta", "blob/0a-b_c.d", &"x".repeat(128)] {
            assert!(check_entry_id(good).is_ok(), "{good}");
        }
        for bad in [
            "",
            "/a",
            "a..b",
            "A",
            "a b",
            "a#1",
            "é",
            "a\0",
            &"x".repeat(129),
        ] {
            assert!(check_entry_id(bad).is_err(), "{bad:?}");
        }
    }
}
