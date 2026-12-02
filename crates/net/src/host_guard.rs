//! The guard for a fetch of an address the user typed: the host must not be,
//! or resolve to, a loopback, private or link-local address, and the client
//! may only connect to the addresses that were checked (no second DNS answer
//! between check and connect). Shared by the theme fetch and the data-source
//! page fetch; each follows its own redirects, calling this for every hop.
//! The builder decides about a proxy: the page fetch keeps reqwest's default
//! (the system proxy, like the app's other clients), the theme fetch turns it
//! off. Through a proxy the target host is still checked here, but the proxy
//! makes the connection and resolves the name itself, so pinning to the
//! checked addresses cannot hold; the proxy is the user's own setting and is
//! trusted to refuse internal targets. Without one the pinning applies.
//! Errors never carry the URL: it can hold a token in its query.
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

use kopek_base::{Error, Result};
use reqwest::{Client, ClientBuilder, Url};

fn refused(reason: &str) -> Error {
    Error::InvalidInput(format!("URL refused: {reason}"))
}

fn network(reason: &str) -> Error {
    Error::Network(format!("fetch failed: {reason}"))
}

/// Check one hop and build `builder` into a client that can only connect to
/// the addresses that were checked. `https` only, unless `allow_http`.
pub(crate) async fn pinned_client(
    builder: ClientBuilder,
    url: &Url,
    allow_http: bool,
) -> Result<Client> {
    let build =
        |builder: ClientBuilder| builder.build().map_err(|_| network("client setup failed"));
    let scheme_ok = url.scheme() == "https" || (allow_http && url.scheme() == "http");
    if !scheme_ok {
        return Err(refused(if allow_http {
            "only http and https are fetched"
        } else {
            "only https is fetched"
        }));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(refused("credentials in the URL"));
    }
    let port = url.port_or_known_default().unwrap_or(443);
    let Some(host) = url.host_str() else {
        return Err(refused("no host"));
    };
    // An address literal is judged as it is; `[::1]` comes with its brackets.
    if let Ok(ip) = host.trim_matches(['[', ']']).parse::<IpAddr>() {
        check_ip(ip)?;
        return build(builder);
    }
    let addrs: Vec<SocketAddr> = tokio::net::lookup_host((host, port))
        .await
        .map_err(|_| network("host not found"))?
        .collect();
    if addrs.is_empty() {
        return Err(network("host not found"));
    }
    for addr in &addrs {
        check_ip(addr.ip())?;
    }
    build(builder.resolve_to_addrs(host, &addrs))
}

fn check_ip(ip: IpAddr) -> Result<()> {
    if is_internal(ip) {
        Err(refused("a local or private address"))
    } else {
        Ok(())
    }
}

/// Loopback, private, link-local, shared (CGNAT), unspecified, multicast and the
/// IPv6 unique-local range; an IPv4-mapped IPv6 address is judged as its IPv4.
fn is_internal(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_internal_v4(v4),
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(v4) => is_internal_v4(v4),
            None => is_internal_v6(v6),
        },
    }
}

fn is_internal_v4(ip: Ipv4Addr) -> bool {
    let octets = ip.octets();
    ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || (octets[0] == 100 && (64..128).contains(&octets[1]))
}

fn is_internal_v6(ip: Ipv6Addr) -> bool {
    let first = ip.segments()[0];
    ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        || first & 0xfe00 == 0xfc00
        || first & 0xffc0 == 0xfe80
        || first & 0xffc0 == 0xfec0
        || embedded_v4(ip).is_some_and(is_internal_v4)
}

/// The IPv4 address a transition format carries: NAT64 (64:ff9b::/96),
/// IPv4-compatible (::/96) and 6to4 (2002::/16). The local-use NAT64 prefix
/// (64:ff9b:1::/48) is never public, so it yields an internal address.
fn embedded_v4(ip: Ipv6Addr) -> Option<Ipv4Addr> {
    let seg = ip.segments();
    let join = |upper: u16, lower: u16| {
        let [first, second] = upper.to_be_bytes();
        let [third, fourth] = lower.to_be_bytes();
        Ipv4Addr::new(first, second, third, fourth)
    };
    match seg {
        [0x64, 0xff9b, 0, 0, 0, 0, high, tail] | [0, 0, 0, 0, 0, 0, high, tail] => {
            Some(join(high, tail))
        }
        [0x64, 0xff9b, 1, ..] => Some(Ipv4Addr::LOCALHOST),
        [0x2002, high, tail, ..] => Some(join(high, tail)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_ipv4_and_site_local_addresses_are_internal() {
        for ip in [
            "64:ff9b::a00:1",
            "::10.0.0.1",
            "2002:a00:1::",
            "fec0::1",
            "64:ff9b:1::1",
        ] {
            assert!(is_internal(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn public_addresses_pass_the_address_check() {
        for ip in [
            "1.1.1.1",
            "93.184.216.34",
            "2606:4700::1111",
            "64:ff9b::808:808",
            "2002:808:808::",
        ] {
            assert!(!is_internal(ip.parse().unwrap()), "{ip}");
        }
    }

    #[tokio::test]
    async fn local_private_and_link_local_hosts_are_refused_for_http_too() {
        for url in [
            "http://localhost/x",
            "http://127.0.0.1:8080/x",
            "https://10.1.2.3/x",
            "http://169.254.169.254/latest/meta-data",
            "http://[::1]/x",
            "https://user:pass@example.com/x",
            "ftp://example.com/x",
        ] {
            let url = Url::parse(url).unwrap();
            let err = pinned_client(Client::builder(), &url, true)
                .await
                .unwrap_err();
            assert!(matches!(err, Error::InvalidInput(_)), "{url}: {err}");
        }
    }

    #[tokio::test]
    async fn plain_http_needs_the_allowance() {
        let url = Url::parse("http://1.1.1.1/x").unwrap();
        assert!(pinned_client(Client::builder(), &url, false).await.is_err());
        assert!(pinned_client(Client::builder(), &url, true).await.is_ok());
    }

    #[tokio::test]
    async fn a_proxy_does_not_loosen_the_host_check() {
        let proxied =
            || Client::builder().proxy(reqwest::Proxy::all("http://127.0.0.1:3128").unwrap());
        let internal = Url::parse("https://10.1.2.3/x").unwrap();
        let err = pinned_client(proxied(), &internal, true).await.unwrap_err();
        assert!(matches!(err, Error::InvalidInput(_)), "{err}");
        let public = Url::parse("https://1.1.1.1/x").unwrap();
        assert!(pinned_client(proxied(), &public, true).await.is_ok());
    }
}
