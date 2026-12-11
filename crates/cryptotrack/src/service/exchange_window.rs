//! Which window of an exchange account's history to read, and when (card-fx spec, "Sync and the
//! balance"). The device remembers where its last complete pass ended in a cursor record of the
//! account, as local as every cursor (it names this device's own reading, never syncs).
//!
//! Rules:
//!
//! 1. The first pass goes back to the import setting `since`, else [`FIRST_LOOKBACK_SECS`] (365
//!    days). Later ones start [`OVERLAP_SECS`] (3 days) before the end of the last complete pass,
//!    so a row that appeared late is still caught.
//! 2. A `since` earlier than the start the memory holds reads the whole history back again.
//! 3. A card that was not readable in the last complete pass (no access, or the pass before access)
//!    is not "known": the whole history is read once it can be, because the purchases claim the
//!    Funding rows older than the overlap too.
//! 4. A manual sync always reads. The background one reads at most once in [`BACKGROUND_EVERY_SECS`]
//!    per wallet, counted from the last attempt, so a failing pass does not hammer the exchange.
//!
//! Nothing here reads a clock or writes to disk: the scenario hands over `now`, and the record is
//! changed in memory like a quiet sync's run, reaching the file with the next real change.

use kopek_base::time::unix_secs;
use kopek_model::{CryptoCursor, VaultDoc};

/// How far back the first pass goes without a `since`.
pub const FIRST_LOOKBACK_SECS: i64 = 365 * 24 * 60 * 60;
/// How much of the last complete pass a later one reads again.
pub const OVERLAP_SECS: i64 = 3 * 24 * 60 * 60;
/// The background pass of one wallet waits this long after the last attempt.
pub const BACKGROUND_EVERY_SECS: i64 = 60 * 60;

const SOURCE: &str = "bybit-history";

/// What this device remembers of its reading of an exchange account's history.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HistoryMemory {
    /// The last attempt, complete or not (the background throttle).
    pub tried_secs: i64,
    /// The end of the last complete pass; `None` before one.
    pub end_secs: Option<i64>,
    /// The earliest moment the complete passes together reach back to.
    pub start_secs: i64,
    /// The card was read in the last complete pass.
    pub card_read: bool,
}

/// The numbers of one pass, before the exchange is asked.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WindowPlan {
    /// Where the window starts when the card is known.
    pub from_secs: i64,
    /// Where it starts when the card is not: the whole history.
    pub full_from_secs: i64,
    pub card_known: bool,
    pub to_secs: i64,
}

/// The start the settings ask for: `since`, else a year back; never after `now`.
pub fn wanted_start(since: Option<&str>, now: i64) -> i64 {
    since
        .and_then(unix_secs)
        .unwrap_or(now - FIRST_LOOKBACK_SECS)
        .min(now - 1)
}

/// The window of this pass, from what is remembered and the import setting `since`.
pub fn plan(memory: Option<&HistoryMemory>, since: Option<&str>, now: i64) -> WindowPlan {
    let wanted = wanted_start(since, now);
    let incremental = memory
        .filter(|kept| wanted >= kept.start_secs)
        .and_then(|kept| kept.end_secs.map(|end| (end, kept.card_read)));
    match incremental {
        Some((end, card_read)) => WindowPlan {
            from_secs: (end - OVERLAP_SECS).max(wanted),
            full_from_secs: wanted,
            card_known: card_read,
            to_secs: now,
        },
        None => WindowPlan {
            from_secs: wanted,
            full_from_secs: wanted,
            card_known: false,
            to_secs: now,
        },
    }
}

/// Whether a pass is due: a manual one always, a background one once an hour per wallet.
pub fn due(memory: Option<&HistoryMemory>, manual: bool, now: i64) -> bool {
    manual || memory.is_none_or(|kept| now - kept.tried_secs >= BACKGROUND_EVERY_SECS)
}

/// The memory after a complete pass that read `[from_secs, to_secs]`.
pub fn after_complete_pass(
    before: Option<&HistoryMemory>,
    from_secs: i64,
    to_secs: i64,
    card_read: bool,
    now: i64,
) -> HistoryMemory {
    let reach = before.map_or(from_secs, |kept| kept.start_secs.min(from_secs));
    HistoryMemory {
        tried_secs: now,
        end_secs: Some(to_secs),
        start_secs: reach,
        card_read,
    }
}

/// The memory after an attempt that did not complete: only the attempt is noted.
pub fn after_attempt(before: Option<&HistoryMemory>, wanted: i64, now: i64) -> HistoryMemory {
    HistoryMemory {
        tried_secs: now,
        end_secs: before.and_then(|kept| kept.end_secs),
        start_secs: before.map_or(wanted, |kept| kept.start_secs),
        card_read: before.is_some_and(|kept| kept.card_read),
    }
}

/// What the device remembers of the account's history reading.
pub fn memory_of(doc: &VaultDoc, account_id: &str) -> Option<HistoryMemory> {
    let id = cursor_id(account_id);
    let record = doc.crypto_cursors.iter().find(|record| record.id == id)?;
    decode(record.cursor.as_deref()?)
}

/// Keep `memory` for the account; reports whether the record differs. Not saved by itself.
pub fn remember(doc: &mut VaultDoc, account_id: &str, memory: &HistoryMemory, now: &str) -> bool {
    let id = cursor_id(account_id);
    let text = encode(memory);
    match doc.crypto_cursors.iter_mut().find(|record| record.id == id) {
        Some(record) if record.cursor.as_deref() == Some(text.as_str()) => false,
        Some(record) => {
            record.cursor = Some(text);
            record.updated_at = now.to_owned();
            true
        }
        None => {
            doc.crypto_cursors.push(CryptoCursor {
                id,
                source: SOURCE.to_owned(),
                account_id: account_id.to_owned(),
                cursor: Some(text),
                updated_at: now.to_owned(),
            });
            true
        }
    }
}

fn cursor_id(account_id: &str) -> String {
    format!("{SOURCE}|{account_id}")
}

fn encode(memory: &HistoryMemory) -> String {
    format!(
        "tried={};end={};start={};card={}",
        memory.tried_secs,
        memory.end_secs.map_or(String::new(), |end| end.to_string()),
        memory.start_secs,
        u8::from(memory.card_read)
    )
}

/// A record that cannot be read is no memory: the next pass reads from the start.
fn decode(text: &str) -> Option<HistoryMemory> {
    let field = |name: &str| {
        text.split(';')
            .find_map(|part| part.strip_prefix(name)?.strip_prefix('='))
    };
    Some(HistoryMemory {
        tried_secs: field("tried")?.parse().ok()?,
        end_secs: match field("end")? {
            "" => None,
            end => Some(end.parse().ok()?),
        },
        start_secs: field("start")?.parse().ok()?,
        card_read: field("card")? == "1",
    })
}

#[cfg(test)]
mod tests;
