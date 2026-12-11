//! What a Bybit card read hands back: purchase records, reward points and the Funding account rows
//! that show which coins paid. Plain data, so the crypto module can assemble operations from them
//! while `kopek-net` keeps the HTTP client.
//!
//! The owner's purchases are personal data: no `Debug` here shows a shop, an id or an amount, and
//! nothing keeps the card digits, the user id, a balance after the move or a description.

use kopek_base::Amount;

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
    /// `merchCity`. Kept out of `Debug` like the shop.
    pub city: Option<String>,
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

/// Which way a Funding account row moved coins: Bybit's `ioDirection`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FundingDirection {
    /// `I`: into the Funding account.
    In,
    /// `O`: out of it.
    Out,
}

/// One row of the Funding account history, reduced to what puts a card purchase together.
#[derive(Clone, PartialEq)]
pub struct FundingRow {
    /// `currency`.
    pub currency: String,
    /// `ioDirection`.
    pub direction: FundingDirection,
    /// `txnAmt`, always positive: the direction says which way it went.
    pub amount: Amount,
    /// `createTime`, seconds.
    pub time_secs: i64,
    /// `showBusiType`: the type key (`fundingAccountRecordBybitCard` for a card row).
    pub kind: String,
    /// `showBusiTypeEn`: the type's name (`Earn`, `Convert`, `Airdrop`, `Withdraw`, `Bybit Card`),
    /// trimmed and cut to 64 characters. The only name known for types whose key has not been seen.
    pub kind_name: Option<String>,
    /// `currcCursor`: unique per row.
    pub cursor_id: String,
}

impl std::fmt::Debug for FundingRow {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("FundingRow")
            .field("direction", &self.direction)
            .finish_non_exhaustive()
    }
}
