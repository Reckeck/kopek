//! Reads the history pass needs whole: the moves between the owner's own accounts over any window
//! (one page at a time, so the caller owns the pace and the limits) and the live balances with a
//! word on whether every account was read.

use serde_json::Value;

use kopek_base::error::{Error, Result};
use kopek_model::InterTransfer;

use super::card::{CardReadError, card_result};
use super::funding::percent_encode;
use super::{
    ACCOUNT_EARN, ACCOUNT_FUND, ACCOUNT_UNIFIED, BybitClient, CoinBalance, ListPage,
    parse_earn_positions, parse_funding_balances, parse_unified_balances,
};

const TRANSFERS_PATH: &str = "/v5/asset/transfer/query-inter-transfer-list";
const TRANSFERS_PAGE_SIZE: u32 = 50;
const MAX_CURSOR_LEN: usize = 512;

/// One page of successful moves between the owner's own accounts.
#[derive(Debug, Clone, PartialEq)]
pub struct TransferPage {
    pub items: Vec<InterTransfer>,
    /// The cursor of the next page of the same window; `None` when it is read out.
    pub next_cursor: Option<String>,
}

/// What each account holds now, and whether every account could be read.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct BalancesRead {
    /// `(FUND, UNIFIED, EARN)` by account name; an account that could not be read is empty.
    pub accounts: Vec<(String, Vec<CoinBalance>)>,
    /// Funding and both Earn lines answered. A read that is not complete says nothing about the
    /// account it lacks, and must never be compared with the books.
    pub complete: bool,
    /// An account was missed because Bybit asked to slow down: asking again can complete it.
    pub rate_limited: bool,
}

impl BybitClient {
    /// One page of the moves between own accounts created in `[from_ms, to_ms]`. The window must be
    /// under 7 days; `cursor` continues it.
    pub async fn inter_transfer_page(
        &self,
        api_key: &str,
        api_secret: &str,
        from_ms: u64,
        to_ms: u64,
        cursor: Option<&str>,
    ) -> std::result::Result<TransferPage, CardReadError> {
        let mut query = format!("startTime={from_ms}&endTime={to_ms}&limit={TRANSFERS_PAGE_SIZE}");
        if let Some(cursor) = cursor.filter(|cursor| !cursor.is_empty()) {
            if cursor.len() > MAX_CURSOR_LEN {
                return Err(CardReadError::Failed(Error::InvalidInput(
                    "bybit: the transfer cursor is too long".into(),
                )));
            }
            query.push_str("&cursor=");
            query.push_str(&percent_encode(cursor));
        }
        let envelope = self
            .signed_envelope::<Value>(api_key, api_secret, TRANSFERS_PATH, &query)
            .await
            .map_err(CardReadError::Failed)?;
        let result = card_result(envelope)?;
        let page: ListPage<InterTransfer> = serde_json::from_value(result).map_err(|_| {
            CardReadError::Failed(Error::Network("bybit: unreadable transfer list".into()))
        })?;
        Ok(TransferPage {
            items: page
                .list
                .into_iter()
                .filter(|row| row.status.eq_ignore_ascii_case("SUCCESS"))
                .collect(),
            next_cursor: Some(page.next_page_cursor).filter(|cursor| !cursor.is_empty()),
        })
    }

    /// What each account holds right now. The Unified account is required (its failure is the
    /// error); Funding and Earn that cannot be read leave their account empty and the read not
    /// `complete`.
    pub async fn balances_read(&self, api_key: &str, api_secret: &str) -> Result<BalancesRead> {
        let unified: Value = self
            .signed_get(
                api_key,
                api_secret,
                "/v5/account/wallet-balance",
                "accountType=UNIFIED",
            )
            .await?;
        let funding = self
            .signed_get::<Value>(
                api_key,
                api_secret,
                "/v5/asset/transfer/query-account-coins-balance",
                "accountType=FUND",
            )
            .await;
        let mut complete = funding.is_ok();
        let mut rate_limited = funding.as_ref().is_err_and(is_rate_limit);
        let mut earn = Vec::new();
        for category in ["FlexibleSaving", "OnChain"] {
            match self
                .signed_get::<Value>(
                    api_key,
                    api_secret,
                    "/v5/earn/position",
                    &format!("category={category}"),
                )
                .await
            {
                Ok(body) => earn.extend(parse_earn_positions(&body)),
                Err(err) => {
                    complete = false;
                    rate_limited |= is_rate_limit(&err);
                }
            }
        }
        Ok(BalancesRead {
            accounts: vec![
                (
                    ACCOUNT_FUND.into(),
                    parse_funding_balances(&funding.unwrap_or_default()),
                ),
                (ACCOUNT_UNIFIED.into(), parse_unified_balances(&unified)),
                (ACCOUNT_EARN.into(), earn),
            ],
            complete,
            rate_limited,
        })
    }
}

/// Bybit's rate-limit code, as the plain reads word it.
fn is_rate_limit(error: &Error) -> bool {
    matches!(error, Error::Network(message) if message.contains("10006"))
}
