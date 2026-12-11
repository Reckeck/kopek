//! One page of the Funding account history (`GET /v5/asset/fundinghistory`): the coins behind a
//! card purchase.
//!
//! A row is reduced to what puts a purchase together ([`FundingRow`]). The member id, the balance
//! after the move and the descriptions are never read, so they cannot be kept, shown or logged.
//! The `Debug` of a row shows no amount, and no error here carries a response body.

use serde_json::{Map, Value};

use kopek_base::error::Error;
use kopek_model::{FundingDirection, FundingRow};

use super::BybitClient;
use super::card::{CardReadError, amount, card_result, integer, text};

const PATH: &str = "/v5/asset/fundinghistory";
/// Rows per page; Bybit's own maximum for this endpoint.
const PAGE_SIZE: u32 = 100;
/// The history refuses a window of a week or more.
const MAX_WINDOW_SECS: i64 = 7 * 24 * 60 * 60;
/// A cursor longer than this is not one Bybit gave.
const MAX_CURSOR_LEN: usize = 512;
/// A type name longer than this is cut.
const MAX_KIND_NAME_CHARS: usize = 64;

/// One page of Funding rows.
#[derive(Debug, Clone, PartialEq)]
pub struct FundingPage {
    pub rows: Vec<FundingRow>,
    /// Rows of this page that could not be read and were left out.
    pub skipped: usize,
    /// The cursor of the next page of the same window; `None` when it is read out.
    pub next_cursor: Option<String>,
}

impl BybitClient {
    /// One page of Funding rows created in `[from_secs, to_secs]` (seconds). The window must be
    /// strictly under 7 days; `cursor` continues a window.
    pub async fn funding_rows(
        &self,
        api_key: &str,
        api_secret: &str,
        from_secs: i64,
        to_secs: i64,
        cursor: Option<&str>,
    ) -> Result<FundingPage, CardReadError> {
        let query = funding_query(from_secs, to_secs, cursor).map_err(CardReadError::Failed)?;
        let envelope = self
            .signed_envelope(api_key, api_secret, PATH, &query)
            .await
            .map_err(CardReadError::Failed)?;
        read_funding_page(&card_result(envelope)?)
    }
}

/// The query string: the window in seconds, the page size and the encoded cursor.
fn funding_query(from_secs: i64, to_secs: i64, cursor: Option<&str>) -> Result<String, Error> {
    if from_secs < 0 || to_secs <= from_secs || to_secs - from_secs >= MAX_WINDOW_SECS {
        return Err(Error::InvalidInput(
            "bybit: a funding window must be under 7 days".into(),
        ));
    }
    let mut query = format!("createTimeFrom={from_secs}&createTimeTo={to_secs}&limit={PAGE_SIZE}");
    if let Some(cursor) = cursor.filter(|cursor| !cursor.is_empty()) {
        if cursor.len() > MAX_CURSOR_LEN {
            return Err(Error::InvalidInput(
                "bybit: the funding cursor is too long".into(),
            ));
        }
        query.push_str("&cursor=");
        query.push_str(&percent_encode(cursor));
    }
    Ok(query)
}

/// RFC 3986 unreserved characters stay, every other byte becomes `%XX`.
pub(super) fn percent_encode(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for byte in raw.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            out.push(char::from(byte));
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

/// The rows of a `result`, each read on its own. A missing `list` is an error (read as "no rows"
/// it would hide the whole window); `null` is an empty list.
fn read_funding_page(result: &Value) -> Result<FundingPage, CardReadError> {
    let rows = match result.get("list") {
        Some(Value::Array(rows)) => rows.as_slice(),
        Some(Value::Null) => &[],
        _ => {
            return Err(CardReadError::Failed(Error::Network(
                "bybit: funding answer without a list".into(),
            )));
        }
    };
    let items: Vec<FundingRow> = rows
        .iter()
        .filter_map(|row| row.as_object().and_then(parse_row))
        .collect();
    let next_cursor = result
        .get("nextPageCursor")
        .and_then(Value::as_str)
        .filter(|cursor| !cursor.is_empty())
        .map(str::to_owned);
    Ok(FundingPage {
        skipped: rows.len() - items.len(),
        rows: items,
        next_cursor,
    })
}

fn parse_row(row: &Map<String, Value>) -> Option<FundingRow> {
    let direction = match text(row, "ioDirection")?.as_str() {
        "I" => FundingDirection::In,
        "O" => FundingDirection::Out,
        _ => return None,
    };
    Some(FundingRow {
        currency: text(row, "currency")?,
        direction,
        amount: amount(row, "txnAmt")??.abs(),
        time_secs: row.get("createTime").and_then(integer)?,
        kind: text(row, "showBusiType")?,
        kind_name: text(row, "showBusiTypeEn")
            .map(|name| name.chars().take(MAX_KIND_NAME_CHARS).collect()),
        cursor_id: text(row, "currcCursor")?,
    })
}

#[cfg(test)]
mod tests;
