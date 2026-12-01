//! A user's data source page, fetched as is (plan I2). The address comes from
//! the user, so every hop goes through the shared host guard
//! (`host_guard::pinned_client`): no loopback, private or link-local host, and
//! redirects are followed by hand so each target is checked too.

use std::time::Duration;

use reqwest::header::{ACCEPT, LOCATION, USER_AGENT};
use reqwest::redirect::Policy;
use reqwest::{Client, Url};

use super::PricingService;
use crate::host_guard::pinned_client;
use kopek_base::error::{Error, Result};

/// Larger pages are refused: a value is never that far down, and the vault
/// keeps only the value.
pub(crate) const MAX_PAGE_BYTES: usize = 8 * 1024 * 1024;
/// The same timeout as every other public endpoint.
const PAGE_TIMEOUT: Duration = Duration::from_secs(15);
/// Redirects followed before the fetch fails.
const MAX_REDIRECTS: usize = 5;

impl PricingService {
    /// The body of `url`. Only `http(s)`; every hop (the first address and
    /// each redirect) is checked against internal addresses.
    pub async fn fetch_page(&self, url: &str) -> Result<Vec<u8>> {
        let mut current = Url::parse(url.trim())
            .map_err(|_| Error::InvalidInput("url: not a valid address".into()))?;
        if !matches!(current.scheme(), "http" | "https") {
            return Err(Error::InvalidInput(
                "url: the address starts with https://".into(),
            ));
        }
        for hop in 0..=MAX_REDIRECTS {
            let builder = Client::builder()
                .redirect(Policy::none())
                .no_proxy()
                .timeout(PAGE_TIMEOUT);
            let client = pinned_client(builder, &current, true).await?;
            let mut resp = client
                .get(current.clone())
                .header(USER_AGENT, "kopek")
                .header(ACCEPT, "text/html,application/json,text/csv,*/*;q=0.8")
                .send()
                .await
                .map_err(|err| Error::Network(err.without_url().to_string()))?;
            if resp.status().is_redirection() {
                if hop == MAX_REDIRECTS {
                    return Err(Error::Network("too many redirects".into()));
                }
                let target = resp
                    .headers()
                    .get(LOCATION)
                    .and_then(|value| value.to_str().ok())
                    .ok_or_else(|| Error::Network("redirect without a location".into()))?;
                current = current
                    .join(target)
                    .map_err(|_| Error::InvalidInput("url: bad redirect target".into()))?;
                continue;
            }
            if !resp.status().is_success() {
                return Err(Error::Network(format!("http {}", resp.status().as_u16())));
            }
            let mut body = Vec::new();
            while let Some(chunk) = resp
                .chunk()
                .await
                .map_err(|err| Error::Network(err.without_url().to_string()))?
            {
                if body.len() + chunk.len() > MAX_PAGE_BYTES {
                    return Err(Error::Network("the page is larger than 8 MB".into()));
                }
                body.extend_from_slice(&chunk);
            }
            return Ok(body);
        }
        Err(Error::Network("too many redirects".into()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn internal_addresses_are_refused_before_any_request() {
        let service = PricingService::default();
        for url in [
            "http://localhost/rate",
            "http://127.0.0.1:9/rate",
            "https://10.0.0.5/rate",
            "http://169.254.169.254/latest/meta-data",
            "http://[::1]/rate",
            "ftp://example.com/rate",
        ] {
            let err = service.fetch_page(url).await.unwrap_err();
            assert!(matches!(err, Error::InvalidInput(_)), "{url}: {err}");
        }
    }
}
