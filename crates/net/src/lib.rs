#![warn(unreachable_pub)]
//! `kopek-net`: everything that talks to the network or parses what came back: the
//! price and FX sources (`PricingService`), the exchange clients, the data-source
//! extraction, market candles, the update manifest and the external-link checks.
//! It depends on `kopek-base` and `kopek-model` only. Modules are private; this root
//! re-lists every public item, and nothing else is public.

mod chain;
mod datasource;
mod exchange;
mod external_url;
mod host_guard;
mod market;
mod pricing;
#[cfg(test)]
mod props;
mod registry_lookup;
mod theme_fetch;
mod txinfo;
mod updates;

pub use chain::{HostLimiter, RpcCall, RpcClient, RpcConfig};
pub use datasource::{
    PreviewKind, SourcePreview, extract, parse_date_label, parse_number, preview,
};
pub use exchange::bybit::{KeyCheck, accounts_in_use};
pub use exchange::{
    BalancesRead, BybitClient, CardPage, CardPoint, CardReadError, CardReadPath, CardRecord,
    CardRecordKind, CardSide, CardTradeStatus, Category, CoinBalance, EarnYield, Execution,
    FundingPage, HistoryPass, HistoryPlan, HistoryReader, InterTransfer, Pacing, TradePrefill,
    TransferPage, moved_after,
};
pub use external_url::{check_attachment_url, check_external_url};
pub use kopek_model::PendingImportExt;
pub use market::{Candle, fetch_candles, interval_str, iso_from_millis};
pub use pricing::history::{
    HISTORY_CAP, HOURLY_KEEP, RateIndex, merge_fx, merge_prices, secs_or_now, thin_fx, thin_prices,
    unix_secs,
};
pub use pricing::llama::llama_coin;
pub use pricing::{AssetSearchHit, PricingService, Quote};
pub use registry_lookup::{
    EgrulResult, EgrulRow, EgrulTicket, LookupFail, RegistryClient, ViesResult,
};
pub use theme_fetch::{ThemeCssFetch, fetch_theme_css};
pub use txinfo::{
    BtcPrevout, BtcStatus, BtcTx, BtcVin, BtcVout, SolMeta, SolTokenAmount, SolTokenBalance, SolTx,
    TxInfoClient,
};
pub use updates::{
    AppVersion, Channel, InstallKind, ManualHint, PlatformEntry, UpdateManifest, UpdateOffer,
    fetch_manifest, is_newer, manifest_url, offer_from_manifest,
};
