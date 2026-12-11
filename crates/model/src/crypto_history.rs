//! The crypto module's capital history as a plain value: what it was worth at
//! the cutoffs of a report, and which replayed wallets that record speaks for.
//! The cryptotrack engine builds it; the reports read it through the books.

use std::collections::HashSet;

use kopek_base::Amount;

use crate::store::AssetRef;

/// The module's own capital history: what it was worth at the cutoffs of a
/// report, and which replayed wallets that record speaks for.
#[derive(Debug, Default)]
pub struct CryptoHistory {
    /// USD at each cutoff, in the order they were given. `None` is a month the
    /// module has no record of — a gap in tracking, never a zero.
    pub values_usd: Vec<Option<Amount>>,
    /// Archived hand-kept wallets whose coins a followed address now holds.
    pub retired: HashSet<String>,
    /// What the engine accounts for today, to recognize a replayed position of
    /// one of those wallets.
    pub engine_assets: Vec<AssetRef>,
    /// Exchange wallets whose module balance stands for the whole exchange.
    pub covered: Vec<CoveredWallet>,
}

/// An exchange wallet tree whose module row is the live balance of some coins: hand-made or
/// old imported holdings of those coins anywhere in the tree yield to it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CoveredWallet {
    /// The wallet and its sub-accounts the live sum covers (a skipped account's are left out).
    pub stores: HashSet<String>,
    /// Seconds of the first complete reconcile. Earlier months are not touched.
    pub since_secs: i64,
    /// Upper-case tickers.
    pub coins: HashSet<String>,
}

impl CoveredWallet {
    /// Whether a spot holding of `store_id` yields to the module. `at` is the cutoff of a
    /// replayed month; `None` is today.
    pub fn yields(&self, store_id: &str, asset: &AssetRef, at: Option<i64>) -> bool {
        at.is_none_or(|at| at >= self.since_secs)
            && !asset.is_derivative()
            && self.stores.contains(store_id)
            && self.coins.contains(&asset.symbol.to_ascii_uppercase())
    }
}

impl CryptoHistory {
    /// A history with no record at any of `cutoffs` cutoffs.
    pub fn new(cutoffs: usize) -> Self {
        Self {
            values_usd: vec![None; cutoffs],
            retired: HashSet::new(),
            engine_assets: Vec::new(),
            covered: Vec::new(),
        }
    }

    /// The module's value at the `index`-th cutoff, in USD; `None` for a month
    /// it has no record of.
    pub fn value_usd(&self, index: usize) -> Option<Amount> {
        self.values_usd.get(index).copied().flatten()
    }

    /// Whether a replayed position is the same coins the module's record
    /// already counts: the past half of the rule in `apply_crypto_holdings`.
    /// The caller asks only for a point that has a record.
    /// `cutoff` is the replayed month's end, in seconds.
    pub fn supersedes(&self, store_id: &str, asset: &AssetRef, cutoff: i64) -> bool {
        (self.retired.contains(store_id)
            && self.engine_assets.iter().any(|known| known.same_as(asset)))
            || self
                .covered
                .iter()
                .any(|wallet| wallet.yields(store_id, asset, Some(cutoff)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn coin(symbol: &str) -> AssetRef {
        AssetRef {
            symbol: symbol.into(),
            ..AssetRef::default()
        }
    }

    #[test]
    fn a_covered_wallet_yields_spot_coins_of_its_tree_and_a_past_month_only_from_since() {
        let wallet = CoveredWallet {
            stores: HashSet::from(["root".to_owned(), "child".to_owned()]),
            since_secs: 1_000,
            coins: HashSet::from(["USDT".to_owned()]),
        };
        assert!(wallet.yields("child", &coin("usdt"), None));
        assert!(!wallet.yields("child", &coin("ETH"), None), "not compared");
        assert!(!wallet.yields("other", &coin("USDT"), None), "not its tree");
        let mut perp = coin("USDT");
        perp.contract = Some("perp:bybit:BTCUSDT".into());
        assert!(!wallet.yields("child", &perp, None), "never a derivative");

        let mut history = CryptoHistory::new(1);
        history.covered = vec![wallet];
        assert!(
            !history.supersedes("child", &coin("USDT"), 999),
            "earlier months stay"
        );
        assert!(history.supersedes("child", &coin("USDT"), 1_000));
    }
}
