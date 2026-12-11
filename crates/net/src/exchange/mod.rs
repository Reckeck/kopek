//! Exchange integrations.
//!
//! Everything here is read-only by construction: the modules expose no
//! trading, funding or withdrawal endpoints, so a leaked key cannot move funds.
//! A card read is a `POST`, but only to two listed read paths.

pub(crate) mod bybit;

pub use bybit::{
    BalancesRead, BybitClient, CardPage, CardPoint, CardReadError, CardReadPath, CardRecord,
    CardRecordKind, CardSide, CardTradeStatus, Category, CoinBalance, FundingPage, HistoryPass,
    HistoryPlan, HistoryReader, Pacing, TransferPage, moved_after,
};
pub use kopek_model::{EarnYield, Execution, InterTransfer, TradePrefill};
