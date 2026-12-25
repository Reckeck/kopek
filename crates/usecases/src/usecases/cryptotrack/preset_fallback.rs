//! The preset as the way out when the user's own node is not there (spec `keys-in-vault`, Q3).
//!
//! The node URL of a network syncs with the vault, so a desktop's `http://127.0.0.1:8545` reaches
//! a phone where nothing listens. The fallback lives here, in the layer that does the network
//! I/O, and not in the address rules: resolving a request stays pure (`service::network`).

use serde_json::Value;

use crate::cryptotrack::chains;
use crate::cryptotrack::ports::{ChainCall, ChainSource};
use crate::cryptotrack::service::network::is_own_node_url;
use crate::error::{Error, Result};
use crate::model::chain::Chain;

/// A [`ChainSource`] for one network that tries the presets when a loopback endpoint did not
/// answer at all ([`Error::is_unreachable`]). An HTTP status, a bad answer and a failing
/// non-loopback endpoint are returned as they are. The presets are asked through `fallback`, a
/// client without the Blockscout key, so the key of the user's own instance never reaches a preset
/// host.
#[derive(Debug, Clone)]
pub struct PresetFallback<C> {
    primary: C,
    fallback: C,
    rpc: &'static [&'static str],
    blockscout: &'static [&'static str],
}

impl<C: ChainSource> PresetFallback<C> {
    pub fn new(
        primary: C,
        fallback: C,
        rpc: &'static [&'static str],
        blockscout: &'static [&'static str],
    ) -> Self {
        Self {
            primary,
            fallback,
            rpc,
            blockscout,
        }
    }

    /// With the presets of `chain`; a network without any keeps its failure.
    pub fn for_chain(primary: C, fallback: C, chain: Chain) -> Self {
        let row = chains::evm_chain(chain);
        Self::new(
            primary,
            fallback,
            row.map_or(&[], |row| row.rpc),
            row.map_or(&[], |row| row.blockscout),
        )
    }
}

fn falls_back(url: &str, err: &Error) -> bool {
    err.is_unreachable() && is_own_node_url(url)
}

impl<C: ChainSource> ChainSource for PresetFallback<C> {
    async fn get_json(&self, base: &str, path_and_query: &str, subject: &str) -> Result<Value> {
        let mut last = match self.primary.get_json(base, path_and_query, subject).await {
            Err(err) if falls_back(base, &err) => err,
            other => return other,
        };
        for preset in self.blockscout {
            match self
                .fallback
                .get_json(preset, path_and_query, subject)
                .await
            {
                Ok(value) => return Ok(value),
                Err(err) => last = err,
            }
        }
        Err(last)
    }

    async fn call(&self, url: &str, subject: &str, method: &str, params: Value) -> Result<Value> {
        let mut last = match self
            .primary
            .call(url, subject, method, params.clone())
            .await
        {
            Err(err) if falls_back(url, &err) => err,
            other => return other,
        };
        for preset in self.rpc {
            match self
                .fallback
                .call(preset, subject, method, params.clone())
                .await
            {
                Ok(value) => return Ok(value),
                Err(err) => last = err,
            }
        }
        Err(last)
    }

    async fn batch(
        &self,
        url: &str,
        subject: &str,
        calls: &[ChainCall],
    ) -> Result<Vec<Result<Value>>> {
        let mut last = match self.primary.batch(url, subject, calls).await {
            Err(err) if falls_back(url, &err) => err,
            other => return other,
        };
        for preset in self.rpc {
            match self.fallback.batch(preset, subject, calls).await {
                Ok(answers) => return Ok(answers),
                Err(err) => last = err,
            }
        }
        Err(last)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chain::{RpcClient, RpcConfig};
    use crate::service::RpcChain;
    use serde_json::json;
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    const PRESET: &[&str] = &["https://preset.example.org"];

    /// Answers `"ok"` for a preset, fails every other address with `failure`, and records the
    /// addresses it was asked.
    #[derive(Clone)]
    struct Fake {
        failure: fn() -> Error,
        seen: Arc<Mutex<Vec<String>>>,
    }

    impl Fake {
        fn answer(&self, url: &str) -> Result<Value> {
            self.seen.lock().unwrap().push(url.to_owned());
            if PRESET.contains(&url) {
                Ok(json!("ok"))
            } else {
                Err((self.failure)())
            }
        }
    }

    impl ChainSource for Fake {
        async fn get_json(&self, base: &str, _: &str, _: &str) -> Result<Value> {
            self.answer(base)
        }
        async fn call(&self, url: &str, _: &str, _: &str, _: Value) -> Result<Value> {
            self.answer(url)
        }
        async fn batch(&self, url: &str, _: &str, _: &[ChainCall]) -> Result<Vec<Result<Value>>> {
            self.answer(url).map(|value| vec![Ok(value)])
        }
    }

    fn fallback(failure: fn() -> Error) -> (PresetFallback<Fake>, Arc<Mutex<Vec<String>>>) {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let fake = Fake {
            failure,
            seen: seen.clone(),
        };
        (
            PresetFallback::new(fake.clone(), fake, PRESET, PRESET),
            seen,
        )
    }

    fn refused() -> Error {
        Error::unreachable("connection refused")
    }

    #[tokio::test]
    async fn an_unreachable_loopback_node_uses_the_preset() {
        let (source, seen) = fallback(refused);
        let got = source
            .call("http://127.0.0.1:8545", "0xaa", "eth_chainId", json!([]))
            .await;
        assert_eq!(got.unwrap(), json!("ok"));
        assert_eq!(
            *seen.lock().unwrap(),
            ["http://127.0.0.1:8545", "https://preset.example.org"]
        );
    }

    #[tokio::test]
    async fn an_unreachable_loopback_explorer_uses_the_preset() {
        let (source, _) = fallback(refused);
        let got = source.get_json("http://localhost:4000", "/x", "0xaa").await;
        assert_eq!(got.unwrap(), json!("ok"));
    }

    #[tokio::test]
    async fn a_failing_remote_endpoint_does_not_fall_back() {
        let (source, seen) = fallback(refused);
        let got = source
            .call("https://node.example.net", "0xaa", "eth_chainId", json!([]))
            .await;
        assert!(got.is_err());
        assert_eq!(*seen.lock().unwrap(), ["https://node.example.net"]);
    }

    #[tokio::test]
    async fn an_answer_that_is_an_error_from_a_loopback_node_does_not_fall_back() {
        let (source, seen) = fallback(|| Error::Network("HTTP 500".into()));
        let got = source
            .call("http://127.0.0.1:8545", "0xaa", "eth_chainId", json!([]))
            .await;
        assert!(got.is_err());
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn a_closed_loopback_port_is_unreachable_for_the_real_client() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        drop(listener);
        let client = RpcChain::new(
            RpcClient::new(RpcConfig {
                timeout: Duration::from_secs(2),
                max_retries: 3,
                min_interval: Duration::ZERO,
                subject_gap_min: Duration::ZERO,
                subject_gap_max: Duration::ZERO,
                allow_loopback_http: true,
                ..RpcConfig::default()
            })
            .unwrap(),
        );
        let started = std::time::Instant::now();
        let err = client
            .call(&url, "0xaa", "eth_chainId", json!([]))
            .await
            .unwrap_err();
        assert!(err.is_unreachable(), "{err}");
        assert!(started.elapsed() < Duration::from_millis(400), "no backoff");
    }
}
