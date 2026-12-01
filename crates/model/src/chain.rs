use serde::{Deserialize, Serialize};

/// Supported blockchain networks + a pseudo `Fiat` variant.
///
/// Metadata (CoinGecko identifiers and explorer templates) lives in
/// `ChainInfo`. Adding a network = adding one variant here + one match arm.
#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Chain {
    Bitcoin,
    Ethereum,
    Bsc,
    Solana,
    Polygon,
    Arbitrum,
    Optimism,
    Avalanche,
    Base,
    Tron,
    Litecoin,
    Dogecoin,
    Cardano,
    Xrp,
    Polkadot,
    Cosmos,
    Near,
    Ton,
    Algorand,
    #[default]
    Fiat,
}

/// Static metadata about a network.
#[derive(Debug, Clone)]
pub struct ChainInfo {
    pub chain: Chain,
    pub label: &'static str,
    /// CoinGecko `asset_platform_id` used for `token_price` lookups.
    pub cg_platform: Option<&'static str>,
    /// CoinGecko coin id for the native gas asset (if any).
    pub cg_coin_id: Option<&'static str>,
    /// Explorer URL template; `{tx}` is replaced with the tx hash.
    pub explorer: Option<&'static str>,
}

impl Chain {
    pub fn info(self) -> ChainInfo {
        ChainInfo {
            chain: self,
            label: match self {
                Chain::Bitcoin => "Bitcoin",
                Chain::Ethereum => "Ethereum",
                Chain::Bsc => "BNB Smart Chain",
                Chain::Solana => "Solana",
                Chain::Polygon => "Polygon",
                Chain::Arbitrum => "Arbitrum",
                Chain::Optimism => "Optimism",
                Chain::Avalanche => "Avalanche",
                Chain::Base => "Base",
                Chain::Tron => "Tron",
                Chain::Litecoin => "Litecoin",
                Chain::Dogecoin => "Dogecoin",
                Chain::Cardano => "Cardano",
                Chain::Xrp => "XRP Ledger",
                Chain::Polkadot => "Polkadot",
                Chain::Cosmos => "Cosmos",
                Chain::Near => "NEAR",
                Chain::Ton => "TON",
                Chain::Algorand => "Algorand",
                Chain::Fiat => "Fiat",
            },
            cg_platform: match self {
                Chain::Ethereum => Some("ethereum"),
                Chain::Bsc => Some("binance-smart-chain"),
                Chain::Solana => Some("solana"),
                Chain::Polygon => Some("polygon-pos"),
                Chain::Arbitrum => Some("arbitrum-one"),
                Chain::Optimism => Some("optimistic-ethereum"),
                Chain::Avalanche => Some("avalanche"),
                Chain::Base => Some("base"),
                Chain::Tron => Some("tron"),
                Chain::Algorand => Some("algorand"),
                _ => None,
            },
            // native gas assets that themselves have CoinGecko coin ids
            cg_coin_id: match self {
                Chain::Bitcoin => Some("bitcoin"),
                Chain::Ethereum => Some("ethereum"),
                Chain::Bsc => Some("binancecoin"),
                Chain::Solana => Some("solana"),
                Chain::Polygon => Some("polygon-ecosystem-token"),
                Chain::Arbitrum => Some("ethereum"), // ETH on Arbitrum One
                Chain::Optimism => Some("ethereum"), // ETH on OP Mainnet
                Chain::Avalanche => Some("avalanche-2"),
                Chain::Base => Some("ethereum"), // ETH on Base
                Chain::Tron => Some("tron"),
                Chain::Litecoin => Some("litecoin"),
                Chain::Dogecoin => Some("dogecoin"),
                Chain::Cardano => Some("cardano"),
                Chain::Xrp => Some("ripple"),
                Chain::Polkadot => Some("polkadot"),
                Chain::Cosmos => Some("cosmos"),
                Chain::Near => Some("near"),
                Chain::Ton => Some("the-open-network"),
                Chain::Algorand => None,
                Chain::Fiat => None,
            },
            explorer: match self {
                Chain::Bitcoin => Some("https://mempool.space/tx/{tx}"),
                Chain::Ethereum => Some("https://etherscan.io/tx/{tx}"),
                Chain::Bsc => Some("https://bscscan.com/tx/{tx}"),
                Chain::Solana => Some("https://solscan.io/tx/{tx}"),
                Chain::Polygon => Some("https://polygonscan.com/tx/{tx}"),
                Chain::Arbitrum => Some("https://arbiscan.io/tx/{tx}"),
                Chain::Optimism => Some("https://optimistic.etherscan.io/tx/{tx}"),
                Chain::Avalanche => Some("https://snowtrace.io/tx/{tx}"),
                Chain::Base => Some("https://basescan.org/tx/{tx}"),
                Chain::Tron => Some("https://tronscan.org/#/transaction/{tx}"),
                Chain::Litecoin => Some("https://litecoinspace.org/tx/{tx}"),
                Chain::Dogecoin => Some("https://dogechain.info/tx/{tx}"),
                Chain::Cardano => Some("https://cexplorer.io/tx/{tx}"),
                Chain::Xrp => Some("https://bithomp.com/explorer/{tx}"),
                Chain::Polkadot => Some("https://polkadot.subscan.io/tx/{tx}"),
                Chain::Cosmos => Some("https://www.mintscan.io/transaction/{tx}"),
                Chain::Near => Some("https://nearblocks.io/txns/{tx}"),
                Chain::Ton => Some("https://tonscan.org/tx/{tx}"),
                Chain::Algorand => Some("https://algoexplorer.io/tx/{tx}"),
                Chain::Fiat => None,
            },
        }
    }

    pub fn label(self) -> &'static str {
        self.info().label
    }

    /// Explorer link for a tx hash, if supported.
    pub fn explorer_url(self, tx_hash: &str) -> Option<String> {
        self.info()
            .explorer
            .map(|template| template.replace("{tx}", tx_hash))
    }
}

pub const ALL_CHAINS: &[Chain] = &[
    Chain::Bitcoin,
    Chain::Ethereum,
    Chain::Bsc,
    Chain::Solana,
    Chain::Polygon,
    Chain::Arbitrum,
    Chain::Optimism,
    Chain::Avalanche,
    Chain::Base,
    Chain::Tron,
    Chain::Litecoin,
    Chain::Dogecoin,
    Chain::Cardano,
    Chain::Xrp,
    Chain::Polkadot,
    Chain::Cosmos,
    Chain::Near,
    Chain::Ton,
    Chain::Algorand,
    Chain::Fiat,
];

/// How an asset key names a network: its label (`token:BNB Smart Chain:…`),
/// as [`crate::AssetRef::key`] has written it into the vault from the start.
pub fn asset_key_chain(chain: Chain) -> &'static str {
    match chain {
        Chain::Fiat => "fiat",
        _ => chain.label(),
    }
}

/// `raw` in the form [`crate::AssetRef::key`] writes. Until 2026-12-01 the
/// interface wrote a token's network by its code (`token:bsc:USDT:0x…`), and
/// such keys are stored (a data source's asset price): they read as the same
/// asset. Every other key comes back unchanged.
pub fn canonical_asset_key(raw: &str) -> String {
    let mut parts = raw.splitn(4, ':');
    let (Some("token"), Some(network), Some(symbol), Some(contract)) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return raw.to_string();
    };
    ALL_CHAINS
        .iter()
        .find(|chain| crate::chain_slug(**chain) == network)
        .map_or_else(
            || raw.to_string(),
            |chain| format!("token:{}:{symbol}:{contract}", asset_key_chain(*chain)),
        )
}

#[cfg(test)]
mod asset_key_tests {
    use super::{ALL_CHAINS, Chain, canonical_asset_key};
    use crate::{AssetRef, chain_slug};

    #[derive(serde::Deserialize)]
    struct Fixture {
        tokens: Vec<Row>,
    }

    #[derive(serde::Deserialize)]
    struct Row {
        chain: Chain,
        symbol: String,
        contract: String,
        key: String,
        legacy: String,
    }

    /// The table the interface's `assetKey` is tested on too, so both sides
    /// name a token on every network the same way.
    fn fixture() -> Fixture {
        serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../src/shared/lib/asset-key.fixture.json"
        )))
        .expect("the shared fixture parses")
    }

    #[test]
    fn a_token_key_matches_the_shared_table_on_every_network() {
        let rows = fixture().tokens;
        for chain in ALL_CHAINS.iter().filter(|chain| **chain != Chain::Fiat) {
            let row = rows
                .iter()
                .find(|row| row.chain == *chain)
                .unwrap_or_else(|| panic!("{} is in the shared table", chain_slug(*chain)));
            let asset = AssetRef {
                symbol: row.symbol.clone(),
                name: row.symbol.clone(),
                coingecko_id: None,
                chain: Some(*chain),
                contract: Some(row.contract.clone()),
                quote: row.symbol.clone(),
            };
            assert_eq!(asset.key(), row.key);
            assert_eq!(canonical_asset_key(&row.key), row.key);
            assert_eq!(
                canonical_asset_key(&row.legacy),
                row.key,
                "the old form reads"
            );
        }
    }

    #[test]
    fn other_keys_are_left_as_they_are() {
        for key in [
            "coin:bitcoin",
            "asset:BTC",
            "fiat:USD",
            "perp:bybit:BTCUSDT",
            "token:unknown:X:0x1",
        ] {
            assert_eq!(canonical_asset_key(key), key);
        }
    }
}
