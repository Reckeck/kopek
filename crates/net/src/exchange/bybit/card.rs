//! Bybit card reads: purchase records and reward points.
//!
//! These two endpoints are `POST`, and they are the only `POST`s the module
//! makes. [`CardReadPath`] lists them, so a path that is not on the list
//! cannot be built, let alone sent: the module still cannot trade.
//!
//! The owner's purchases are personal data. A [`CardRecord`] never keeps the
//! card digits or the user id, its `Debug` shows no shop, id or amount, and
//! no error here carries a response body.

use rust_decimal::Decimal;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use kopek_base::amount::Amount;
use kopek_base::error::Error;

use super::{ApiEnvelope, BybitClient, RECV_WINDOW_MS};

/// Records per page. Bybit allows up to 500 purchases; a smaller page keeps one answer small.
const PAGE_SIZE: u32 = 100;

/// Bybit's rate-limit code: slow down and ask again.
const RATE_LIMIT: i64 = 10006;
/// Bybit's "no permission" code; on these paths it means the key has no card access.
const NO_PERMISSION: i64 = 10005;

/// The only paths the module may `POST` to; both read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CardReadPath {
    AssetRecords,
    PointsRecords,
}

impl CardReadPath {
    /// Every path that may be posted.
    pub const ALL: [CardReadPath; 2] = [CardReadPath::AssetRecords, CardReadPath::PointsRecords];

    pub fn as_str(self) -> &'static str {
        match self {
            CardReadPath::AssetRecords => "/v5/card/transaction/query-asset-records",
            CardReadPath::PointsRecords => "/v5/card/reward/points/records",
        }
    }
}

/// Which list of card records to read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CardRecordKind {
    /// Cleared purchases and refunds (`SIDE_QUERY_FINANCIAL_ALL`).
    Cleared,
    /// Authorisations, the purchase day's own record (`SIDE_QUERY_AUTH_ALL`).
    Authorised,
}

impl CardRecordKind {
    fn query_type(self) -> &'static str {
        match self {
            CardRecordKind::Cleared => "SIDE_QUERY_FINANCIAL_ALL",
            CardRecordKind::Authorised => "SIDE_QUERY_AUTH_ALL",
        }
    }
}

/// Why a card read failed. The source needs the rate limit and the missing
/// card access apart from the rest: the first is waited out, the second is
/// told to the owner.
#[derive(Debug)]
pub enum CardReadError {
    /// 10006: too many calls. Retryable after a pause.
    RateLimited,
    /// 10005: the key has no card permission.
    NoCardAccess,
    /// Bybit refused the key itself (invalid, wrong secret, IP not allowed).
    KeyRejected(String),
    /// The network, a bad answer or another Bybit error.
    Failed(Error),
}

impl CardReadError {
    /// Waiting and asking again can help: the rate limit and the network.
    pub fn retryable(&self) -> bool {
        matches!(
            self,
            CardReadError::RateLimited | CardReadError::Failed(Error::Network(_))
        )
    }

    /// The general error, for a caller that does not tell the cases apart:
    /// the rate limit stays network-class (retried like one), a refusal stays
    /// a key refusal.
    pub fn into_error(self) -> Error {
        match self {
            CardReadError::RateLimited => Error::Network("bybit error 10006: rate limit".into()),
            CardReadError::NoCardAccess => {
                Error::ExchangeKeyRejected("bybit retCode 10005: no card access".into())
            }
            CardReadError::KeyRejected(message) => Error::ExchangeKeyRejected(message),
            CardReadError::Failed(err) => err,
        }
    }
}

/// How a card purchase moved: Bybit's `side`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CardSide {
    Authorisation,
    AuthorisationReversal,
    Cleared,
    Refund,
    /// A side Kopek has not seen in a real answer (chargebacks, cash
    /// withdrawals, requests): the caller shows it, it does not guess.
    Other(i64),
}

impl CardSide {
    fn from_code(code: i64) -> Self {
        match code {
            1 => CardSide::Authorisation,
            2 => CardSide::AuthorisationReversal,
            3 => CardSide::Cleared,
            5 => CardSide::Refund,
            other => CardSide::Other(other),
        }
    }
}

/// Bybit's `tradeStatus`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CardTradeStatus {
    Pending,
    Completed,
    /// Moves no money.
    Declined,
    Reversed,
    Other(i64),
}

impl CardTradeStatus {
    fn from_code(code: i64) -> Self {
        match code {
            0 => CardTradeStatus::Pending,
            1 => CardTradeStatus::Completed,
            2 => CardTradeStatus::Declined,
            3 => CardTradeStatus::Reversed,
            other => CardTradeStatus::Other(other),
        }
    }
}

/// One card record, as Bybit states it. Amounts are positive for every side.
#[derive(Clone, PartialEq)]
pub struct CardRecord {
    pub txn_id: String,
    pub order_no: String,
    pub side: CardSide,
    pub trade_status: CardTradeStatus,
    /// `status`: -1 init, 0 pending, 1 success, 2 fail.
    pub status: Option<i64>,
    /// `txnCreate`, milliseconds.
    pub time_ms: i64,
    /// `paidAmount`: the shop's price, in `price_currency`.
    pub price: Option<Amount>,
    pub price_currency: Option<String>,
    /// `billAmount`: the price at the card network's rate.
    pub network_amount: Option<Amount>,
    /// `foreignTransactionFee`.
    pub fee: Option<Amount>,
    /// `basicAmount`: the total charged, in `charged_currency`.
    pub charged: Option<Amount>,
    pub charged_currency: Option<String>,
    pub shop: Option<String>,
    pub country: Option<String>,
    pub mcc: Option<String>,
    /// `consumeIdLifecycle`: the same on a purchase's authorisation and its
    /// cleared record, whose `txn_id`s differ. Not in Bybit's docs.
    pub lifecycle_id: Option<String>,
    /// `cryptoSold`: coins were sold to pay. Which ones is not said. Not in Bybit's docs.
    pub crypto_sold: Option<bool>,
    /// `cryptoBuyAmount` and `cryptoBuyCurrency`: the coins a refund gave back. Not in Bybit's docs.
    pub coins_back: Option<Amount>,
    pub coins_back_currency: Option<String>,
}

impl std::fmt::Debug for CardRecord {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("CardRecord")
            .field("side", &self.side)
            .field("trade_status", &self.trade_status)
            .finish_non_exhaustive()
    }
}

/// One reward-points record, as a real answer shows it.
#[derive(Clone, PartialEq)]
pub struct CardPoint {
    /// `bizTxnId`: the record's own transaction.
    pub id: String,
    /// `transactionId`, the cleared record's `txn_id`; `None` when the points
    /// do not come from a purchase (spent points).
    pub purchase_txn_id: Option<String>,
    /// `createTime`, milliseconds.
    pub time_ms: i64,
    /// `type`; 5 is points spent.
    pub kind: Option<i64>,
    /// `subType`; with `side` 2 and 2 it takes points back for a refund.
    pub sub_type: Option<i64>,
    /// `side`: 1 gives points, 2 takes them. `points` is positive for both.
    pub side: Option<i64>,
    /// `point`.
    pub points: Amount,
}

impl std::fmt::Debug for CardPoint {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("CardPoint")
            .field("kind", &self.kind)
            .finish_non_exhaustive()
    }
}

/// One page of a card list.
#[derive(Debug, Clone, PartialEq)]
pub struct CardPage<T> {
    pub items: Vec<T>,
    /// Records of this page that could not be read and were left out.
    pub skipped: usize,
    pub has_next: bool,
}

impl BybitClient {
    /// One page (from 1) of card purchase records, newest first.
    pub async fn card_records(
        &self,
        api_key: &str,
        api_secret: &str,
        kind: CardRecordKind,
        page: u32,
    ) -> Result<CardPage<CardRecord>, CardReadError> {
        let body = records_body(kind, page);
        let result = self
            .card_page(api_key, api_secret, CardReadPath::AssetRecords, &body)
            .await?;
        read_page(&result, page, parse_record)
    }

    /// One page (from 1) of reward-points records.
    pub async fn card_points(
        &self,
        api_key: &str,
        api_secret: &str,
        page: u32,
    ) -> Result<CardPage<CardPoint>, CardReadError> {
        let body = json!({"pageNo": page, "pageSize": PAGE_SIZE});
        let result = self
            .card_page(api_key, api_secret, CardReadPath::PointsRecords, &body)
            .await?;
        read_page(&result, page, parse_point)
    }

    async fn card_page(
        &self,
        api_key: &str,
        api_secret: &str,
        path: CardReadPath,
        body: &Value,
    ) -> Result<Value, CardReadError> {
        let envelope: ApiEnvelope<Value> = self
            .signed_post(api_key, api_secret, path, &body.to_string())
            .await
            .map_err(CardReadError::Failed)?;
        card_result(envelope)
    }

    /// A signed `POST` of a JSON body to one of the allowed read paths. The
    /// string that is signed is the string that is sent.
    async fn signed_post<T: DeserializeOwned>(
        &self,
        api_key: &str,
        api_secret: &str,
        path: CardReadPath,
        body: &str,
    ) -> kopek_base::error::Result<ApiEnvelope<T>> {
        let mut headers = Self::signed_headers(
            api_key,
            api_secret,
            RECV_WINDOW_MS,
            Self::now_millis(),
            body,
        )?;
        headers.insert(
            reqwest::header::CONTENT_TYPE,
            reqwest::header::HeaderValue::from_static("application/json"),
        );
        let url = format!("{}{}", self.base_url, path.as_str());
        self.client
            .post(&url)
            .headers(headers)
            .body(body.to_owned())
            .send()
            .await
            .map_err(|err| Error::Network(err.without_url().to_string()))?
            .json()
            .await
            .map_err(|err| Error::Network(err.without_url().to_string()))
    }
}

/// What `query-asset-records` is asked: its paging is `page` and `limit`,
/// while the answer (and the points list) says `pageNo` and `pageSize`.
fn records_body(kind: CardRecordKind, page: u32) -> Value {
    json!({"type": kind.query_type(), "page": page, "limit": PAGE_SIZE})
}

/// `result` of a card envelope, with the codes the source acts on told apart.
fn card_result(envelope: ApiEnvelope<Value>) -> Result<Value, CardReadError> {
    match envelope.retcode {
        0 => envelope
            .result
            .ok_or_else(|| CardReadError::Failed(Error::Network("bybit: empty result".into()))),
        RATE_LIMIT => Err(CardReadError::RateLimited),
        NO_PERMISSION => Err(CardReadError::NoCardAccess),
        code => Err(super::key_rejection(code, &envelope.retmsg).map_or_else(
            || {
                CardReadError::Failed(Error::Network(format!(
                    "bybit error {code}: {}",
                    envelope.retmsg
                )))
            },
            |err| CardReadError::KeyRejected(err.to_string()),
        )),
    }
}

/// The records of a `result`, each read on its own: one that cannot be read
/// is counted, not allowed to lose the page. The next page exists while the
/// pages read so far do not cover `totalCount`; an empty page never has one.
/// An answer without the `data` list is an error: read as "no purchases", it
/// would hide them all.
fn read_page<T>(
    result: &Value,
    page: u32,
    parse: impl Fn(&Map<String, Value>) -> Option<T>,
) -> Result<CardPage<T>, CardReadError> {
    let rows = match result.get("data") {
        Some(Value::Array(rows)) => rows.as_slice(),
        Some(Value::Null) => &[],
        _ => {
            return Err(CardReadError::Failed(Error::Network(
                "bybit: card answer without a data list".into(),
            )));
        }
    };
    let items: Vec<T> = rows
        .iter()
        .filter_map(|row| row.as_object().and_then(&parse))
        .collect();
    let size = result
        .get("pageSize")
        .and_then(integer)
        .filter(|size| *size > 0)
        .unwrap_or(i64::from(PAGE_SIZE));
    let total = result.get("totalCount").and_then(integer).unwrap_or(0);
    Ok(CardPage {
        skipped: rows.len() - items.len(),
        has_next: !rows.is_empty() && i64::from(page) * size < total,
        items,
    })
}

fn parse_record(row: &Map<String, Value>) -> Option<CardRecord> {
    Some(CardRecord {
        txn_id: text(row, "txnId")?,
        order_no: text(row, "orderNo").unwrap_or_default(),
        side: CardSide::from_code(row.get("side").and_then(integer)?),
        trade_status: CardTradeStatus::from_code(row.get("tradeStatus").and_then(integer)?),
        status: row.get("status").and_then(integer),
        time_ms: row.get("txnCreate").and_then(integer)?,
        price: amount(row, "paidAmount")?,
        price_currency: text(row, "paidCurrency"),
        network_amount: amount(row, "billAmount")?,
        fee: amount(row, "foreignTransactionFee")?,
        charged: amount(row, "basicAmount")?,
        charged_currency: text(row, "basicCurrency"),
        shop: text(row, "merchName"),
        country: text(row, "merchCountry"),
        mcc: text(row, "mccCode"),
        lifecycle_id: text(row, "consumeIdLifecycle"),
        crypto_sold: row.get("cryptoSold").and_then(Value::as_bool),
        coins_back: amount(row, "cryptoBuyAmount")?,
        coins_back_currency: text(row, "cryptoBuyCurrency"),
    })
}

fn parse_point(row: &Map<String, Value>) -> Option<CardPoint> {
    Some(CardPoint {
        id: text(row, "bizTxnId")?,
        purchase_txn_id: text(row, "transactionId"),
        time_ms: row.get("createTime").and_then(integer)?,
        kind: row.get("type").and_then(integer),
        sub_type: row.get("subType").and_then(integer),
        side: row.get("side").and_then(integer),
        points: amount(row, "point")??,
    })
}

/// A string or a number as text; empty and absent are `None`.
fn text(row: &Map<String, Value>, key: &str) -> Option<String> {
    let value = match row.get(key)? {
        Value::String(text) => text.trim().to_owned(),
        Value::Number(number) => number.to_string(),
        _ => return None,
    };
    (!value.is_empty()).then_some(value)
}

/// A whole number written as a number or as a string.
fn integer(value: &Value) -> Option<i64> {
    match value {
        Value::Number(number) => number.as_i64(),
        Value::String(text) => text.trim().parse().ok(),
        _ => None,
    }
}

/// `Some(None)`: absent or empty. `Some(Some(_))`: a number. `None`: written,
/// but not a number (the record is malformed). Understands `0E-18`.
fn amount(row: &Map<String, Value>, key: &str) -> Option<Option<Amount>> {
    let Some(raw) = text(row, key) else {
        return Some(None);
    };
    let decimal = Decimal::from_str_exact(&raw)
        .or_else(|_| Decimal::from_scientific(&raw))
        .ok()?;
    Amount::new(decimal)
        .within_input_bound()
        .then_some(Some(Amount::new(decimal)))
}

#[cfg(test)]
mod tests;
