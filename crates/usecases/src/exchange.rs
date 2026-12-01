//! Exchange integrations: the facade of `kopek-net`. Every old path
//! `exchange::<module>::<item>` still resolves to the item of the crate.

pub use kopek_model::{is_usd_stablecoin, well_known_coin, well_known_coins};
pub use kopek_net::{
    BybitClient, Category, CoinBalance, EarnYield, Execution, InterTransfer, TradePrefill,
};

pub mod bybit {
    pub use kopek_model::{ACCOUNT_EARN, ACCOUNT_FUND, ACCOUNT_UNIFIED};
    pub use kopek_net::{CoinBalance, KeyCheck, accounts_in_use};
}

pub mod staging {
    pub use kopek_net::PendingImportExt;
}
