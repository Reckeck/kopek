use std::net::SocketAddr;
use std::time::{Duration, Instant};

use proptest::prelude::*;

use crate::pairing_qr::*;
use crate::transfer::{CODE_ATTEMPTS, RECEIVE_WINDOW_SECS};

const FINGERPRINT: &str = "00112233445566778899aabbccddeeff";
const SECRET: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaa";

fn payload_text(purpose: &str, tail: &str) -> String {
    format!("kopek-pair:1:{purpose}:{FINGERPRINT}:{SECRET}{tail}")
}

fn addr(text: &str) -> SocketAddr {
    text.parse().unwrap()
}

#[test]
fn a_plain_payload_parses() {
    let parsed = QrPayload::parse(&payload_text("t", "")).unwrap();
    assert_eq!(parsed.purpose, QrPurpose::Transfer);
    assert_eq!(hex_of(&parsed.fingerprint), FINGERPRINT);
    assert_eq!(parsed.secret.as_bytes(), &[0u8; 16]);
    assert!(parsed.hints.is_empty());
    let sync = QrPayload::parse(&payload_text("s", "")).unwrap();
    assert_eq!(sync.purpose, QrPurpose::Sync);
}

fn hex_of(bytes: &[u8]) -> String {
    crate::session::hex(bytes)
}

#[test]
fn hints_parse_in_both_families() {
    let parsed = QrPayload::parse(&payload_text("t", ":192.168.1.5:4000:[fe80::1]:4001")).unwrap();
    assert_eq!(
        parsed.hints,
        vec![addr("192.168.1.5:4000"), addr("[fe80::1]:4001")]
    );
    let one = QrPayload::parse(&payload_text("t", ":[2001:db8::7]:65535")).unwrap();
    assert_eq!(one.hints, vec![addr("[2001:db8::7]:65535")]);
}

#[test]
fn the_rejections_of_the_spec_are_all_invalid() {
    let long_hint = ":10.0.0.1:1:10.0.0.2:2:10.0.0.3:3";
    let cases: Vec<(&str, String)> = vec![
        (
            "wrong scheme",
            format!("kopek-sync:1:t:{FINGERPRINT}:{SECRET}"),
        ),
        (
            "scheme case",
            format!("KOPEK-PAIR:1:t:{FINGERPRINT}:{SECRET}"),
        ),
        ("empty", String::new()),
        ("scheme only", "kopek-pair:".into()),
        ("unknown purpose", payload_text("x", "")),
        ("upper purpose", payload_text("T", "")),
        ("empty purpose", payload_text("", "")),
        (
            "short fingerprint",
            format!("kopek-pair:1:t:{}:{SECRET}", &FINGERPRINT[..30]),
        ),
        (
            "upper fingerprint",
            format!("kopek-pair:1:t:{}:{SECRET}", FINGERPRINT.to_uppercase()),
        ),
        (
            "non hex fingerprint",
            format!("kopek-pair:1:t:{}g:{SECRET}", &FINGERPRINT[..31]),
        ),
        (
            "short secret",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}", &SECRET[..25]),
        ),
        (
            "long secret",
            format!("kopek-pair:1:t:{FINGERPRINT}:{SECRET}a"),
        ),
        (
            "upper secret",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}", SECRET.to_uppercase()),
        ),
        (
            "secret with 0",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}0", &SECRET[..25]),
        ),
        (
            "secret with 1",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}1", &SECRET[..25]),
        ),
        (
            "secret padding",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}=", &SECRET[..25]),
        ),
        (
            "non canonical secret tail",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}b", &SECRET[..25]),
        ),
        ("missing secret", format!("kopek-pair:1:t:{FINGERPRINT}")),
        ("three hints", payload_text("t", long_hint)),
        ("empty hint", payload_text("t", ":")),
        ("hostname hint", payload_text("t", ":example.com:80")),
        ("localhost hint", payload_text("t", ":localhost:80")),
        ("port zero", payload_text("t", ":10.0.0.1:0")),
        ("port too large", payload_text("t", ":10.0.0.1:65536")),
        ("port missing", payload_text("t", ":10.0.0.1")),
        ("port signed", payload_text("t", ":10.0.0.1:+80")),
        ("leading zero", payload_text("t", ":010.0.0.1:80")),
        ("unspecified", payload_text("t", ":0.0.0.0:80")),
        ("unspecified v6", payload_text("t", ":[::]:80")),
        ("loopback", payload_text("t", ":127.0.0.1:22")),
        ("loopback v6", payload_text("t", ":[::1]:22")),
        ("multicast", payload_text("t", ":224.0.0.1:9")),
        ("multicast v6", payload_text("t", ":[ff02::1]:9")),
        ("broadcast", payload_text("t", ":255.255.255.255:9")),
        ("ipv6 without brackets", payload_text("t", ":fe80::1:80")),
        ("ipv6 uppercase", payload_text("t", ":[FE80::1]:80")),
        ("ipv6 scope", payload_text("t", ":[fe80::1%2]:80")),
        ("unclosed bracket", payload_text("t", ":[fe80::1:80")),
        ("trailing colon", payload_text("t", ":10.0.0.1:80:")),
        ("extra field", payload_text("t", ":10.0.0.1:80:extra")),
        ("space", payload_text("t", " ")),
        ("newline", payload_text("t", "\n")),
        ("leading space", format!(" {}", payload_text("t", ""))),
        ("nul", payload_text("t", "\0")),
        (
            "tab in secret",
            format!("kopek-pair:1:t:{FINGERPRINT}:{}\t", &SECRET[..25]),
        ),
        ("unicode", payload_text("t", ":10.0.0.1:80\u{202e}")),
        (
            "unicode purpose",
            format!("kopek-pair:1:\u{0442}:{FINGERPRINT}:{SECRET}"),
        ),
        (
            "too long",
            format!("{}{}", payload_text("t", ""), "a".repeat(200)),
        ),
    ];
    for (name, text) in cases {
        assert_eq!(
            QrPayload::parse(&text).err(),
            Some(QrError::Invalid),
            "{name}"
        );
    }
}

#[test]
fn one_byte_over_the_cap_is_refused_before_anything_else() {
    let base = payload_text("t", "");
    let padded = format!("{base}:{}", "1".repeat(MAX_PAYLOAD_BYTES - base.len()));
    assert_eq!(padded.len(), MAX_PAYLOAD_BYTES + 1);
    assert_eq!(QrPayload::parse(&padded).err(), Some(QrError::Invalid));
}

#[test]
fn another_version_is_a_version_error_and_nothing_else_is_read() {
    assert_eq!(
        QrPayload::parse(&format!("kopek-pair:2:t:{FINGERPRINT}:{SECRET}")).err(),
        Some(QrError::Version)
    );
    assert_eq!(
        QrPayload::parse("kopek-pair:2:garbage").err(),
        Some(QrError::Version)
    );
    assert_eq!(
        QrPayload::parse("kopek-pair:0:t").err(),
        Some(QrError::Version)
    );
    for text in [
        "kopek-pair:x:t",
        "kopek-pair::t",
        "kopek-pair:1",
        "kopek-pair:01:t",
    ] {
        assert_eq!(
            QrPayload::parse(text).err(),
            Some(QrError::Invalid),
            "{text}"
        );
    }
}

#[test]
fn a_scanner_in_the_wrong_flow_refuses() {
    let text = payload_text("s", "");
    assert!(QrPayload::parse_for(&text, QrPurpose::Sync).is_ok());
    assert_eq!(
        QrPayload::parse_for(&text, QrPurpose::Transfer).err(),
        Some(QrError::Invalid)
    );
}

#[test]
fn render_and_parse_round_trip() {
    let secret = QrSecret::generate();
    let original = QrPayload {
        purpose: QrPurpose::Sync,
        fingerprint: fingerprint16("ab".repeat(32).as_str()),
        secret,
        hints: vec![addr("10.1.2.3:5555"), addr("[2001:db8::1]:6000")],
    };
    let text = original.render();
    assert!(text.len() <= MAX_PAYLOAD_BYTES);
    assert!(text.is_ascii());
    let back = QrPayload::parse(&text).unwrap();
    assert_eq!(back.purpose, original.purpose);
    assert_eq!(back.fingerprint, original.fingerprint);
    assert_eq!(back.secret.as_bytes(), original.secret.as_bytes());
    assert_eq!(back.hints, original.hints);
}

#[test]
fn render_drops_hints_that_would_pass_the_cap() {
    let payload = QrPayload {
        purpose: QrPurpose::Transfer,
        fingerprint: [7; 16],
        secret: QrSecret::generate(),
        hints: vec![
            addr("[2001:db8:aaaa:bbbb:cccc:dddd:eeee:ffff]:65535"),
            addr("[2001:db8:1111:2222:3333:4444:5555:6666]:65534"),
        ],
    };
    let text = payload.render();
    assert!(text.len() <= MAX_PAYLOAD_BYTES, "{}", text.len());
    assert_eq!(QrPayload::parse(&text).unwrap().hints.len(), 1);
}

#[test]
fn the_secret_and_the_payload_are_redacted_in_debug() {
    let secret = QrSecret::from_bytes([0x5a; 16]);
    let encoded = secret.encode();
    let shown = format!("{secret:?}");
    assert!(!shown.contains(&*encoded));
    assert!(shown.contains("redacted"));
    let payload = QrPayload::parse(&payload_text("t", "")).unwrap();
    let shown = format!("{payload:?}");
    assert!(!shown.contains(SECRET));
    assert!(!shown.contains("0, 0, 0"));
    assert!(shown.contains("redacted"));
}

#[test]
fn junk_never_panics() {
    let junk: Vec<String> = vec![
        "kopek-pair:1:t:".repeat(20),
        "kopek-pair:1:t:::::::::::".into(),
        "kopek-pair:1:t:00112233445566778899aabbccddeeff:aaaaaaaaaaaaaaaaaaaaaaaaaa:[".into(),
        "kopek-pair:1:t:00112233445566778899aabbccddeeff:aaaaaaaaaaaaaaaaaaaaaaaaaa:[]:".into(),
        "kopek-pair:1:t:00112233445566778899aabbccddeeff:aaaaaaaaaaaaaaaaaaaaaaaaaa:[:]:]".into(),
        "kopek-pair:\u{1F600}".into(),
        "\u{0}".repeat(500),
        "\u{1F600}".repeat(100),
        "x".repeat(1 << 20),
    ];
    for text in junk {
        let _ = QrPayload::parse(&text);
    }
}

proptest! {
    #[test]
    fn arbitrary_text_never_panics(text in ".*") {
        let _ = QrPayload::parse(&text);
    }

    #[test]
    fn arbitrary_bytes_never_panic(bytes in proptest::collection::vec(any::<u8>(), 0..400)) {
        let _ = QrPayload::parse(&String::from_utf8_lossy(&bytes));
    }

    #[test]
    fn near_misses_never_panic(tail in "[0-9a-f:\\[\\].%]{0,80}") {
        let _ = QrPayload::parse(&payload_text("t", &format!(":{tail}")));
    }

    #[test]
    fn anything_that_parses_renders_back_the_same(tail in "[0-9a-f:\\[\\].]{0,60}") {
        let text = payload_text("s", &format!(":{tail}"));
        if let Ok(parsed) = QrPayload::parse(&text) {
            let rendered = parsed.render();
            prop_assert_eq!(rendered.as_str(), text.as_str());
        }
    }

    #[test]
    fn rendered_payloads_always_parse(
        bytes in any::<[u8; 16]>(),
        fingerprint in any::<[u8; 16]>(),
        port in 1u16..,
        octets in any::<[u8; 4]>(),
    ) {
        let host = std::net::Ipv4Addr::from(octets);
        prop_assume!(!(host.is_unspecified() || host.is_loopback() || host.is_multicast() || host.is_broadcast()));
        let payload = QrPayload {
            purpose: QrPurpose::Transfer,
            fingerprint,
            secret: QrSecret::from_bytes(bytes),
            hints: vec![SocketAddr::from((host, port))],
        };
        let back = QrPayload::parse(&payload.render()).unwrap();
        prop_assert_eq!(back.secret.as_bytes(), &bytes);
        prop_assert_eq!(back.fingerprint, fingerprint);
        prop_assert_eq!(back.hints, payload.hints);
    }
}

// -- T2 --------------------------------------------------------------------

#[test]
fn the_fingerprint_is_the_first_16_bytes_of_the_sha256() {
    let public = "0a1b2c3d";
    let digest = crate::transfer::sha256(public.as_bytes());
    assert_eq!(fingerprint16(public).as_slice(), &digest[..16]);
}

#[test]
fn an_announced_fingerprint_matches_by_prefix_of_8_or_16_bytes() {
    let public = "0a1b2c3d";
    let full = hex_of(&fingerprint16(public));
    assert!(fingerprint_matches(public, &full));
    assert!(fingerprint_matches(public, &full[..16]));
    assert!(!fingerprint_matches(public, &full[..14]));
    assert!(!fingerprint_matches(public, ""));
    assert!(!fingerprint_matches(public, &format!("{}0", &full[..31])));
    assert!(!fingerprint_matches("other", &full));
    assert!(!fingerprint_matches(public, &format!("{full}00")));
}

#[test]
fn a_scanned_fingerprint_is_compared_in_full() {
    let public = "0a1b2c3d";
    let full = fingerprint16(public);
    assert!(fingerprint_is(public, &full));
    let mut last = full;
    last[15] ^= 1;
    assert!(!fingerprint_is(public, &last));
    let mut first = full;
    first[0] ^= 1;
    assert!(!fingerprint_is(public, &first));
    assert!(!fingerprint_is(public, &[0; 16]));
}

#[test]
fn secrets_are_128_random_bits_in_26_base32_characters() {
    let first = QrSecret::generate();
    let second = QrSecret::generate();
    assert_ne!(first.as_bytes(), second.as_bytes());
    assert_ne!(first.as_bytes(), &[0u8; 16]);
    let encoded = first.encode();
    assert_eq!(encoded.len(), 26);
    assert!(
        encoded
            .bytes()
            .all(|byte| matches!(byte, b'a'..=b'z' | b'2'..=b'7'))
    );
}

#[test]
fn a_secret_is_wiped_on_drop() {
    use zeroize::Zeroize;
    let mut secret = QrSecret::from_bytes([9; 16]);
    secret.zeroize();
    assert_eq!(secret.as_bytes(), &[0u8; 16]);
}

// -- T3 --------------------------------------------------------------------

fn secret(byte: u8) -> QrSecret {
    QrSecret::from_bytes([byte; 16])
}

#[test]
fn a_proof_verifies_only_for_the_same_secret_handshake_and_role() {
    let proof = proof(&secret(1), b"hash", QrRole::Scanner);
    assert!(verify_proof(&secret(1), b"hash", QrRole::Scanner, &proof));
    assert!(!verify_proof(&secret(2), b"hash", QrRole::Scanner, &proof));
    assert!(!verify_proof(&secret(1), b"other", QrRole::Scanner, &proof));
    assert!(!verify_proof(&secret(1), b"hash", QrRole::Shower, &proof));
    assert!(!verify_proof(
        &secret(1),
        b"hash",
        QrRole::Scanner,
        &proof[..31]
    ));
    assert!(!verify_proof(&secret(1), b"hash", QrRole::Scanner, &[]));
    let mut flipped = proof;
    flipped[0] ^= 1;
    assert!(!verify_proof(
        &secret(1),
        b"hash",
        QrRole::Scanner,
        &flipped
    ));
}

fn window(now: Instant) -> QrWindow {
    QrWindow::open(secret(1), now)
}

#[test]
fn a_window_accepts_one_valid_proof_and_is_then_spent() {
    let now = Instant::now();
    let mut window = window(now);
    let good = proof(&secret(1), b"h", QrRole::Scanner);
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &good, now),
        Ok(())
    );
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &good, now),
        Err(WindowFailure::Closed(WindowClosed::Spent))
    );
    assert_eq!(window.admit(now), Err(WindowClosed::Spent));
}

#[test]
fn a_window_expires_after_the_receive_window() {
    let now = Instant::now();
    let mut window = window(now);
    let good = proof(&secret(1), b"h", QrRole::Scanner);
    let edge = now + Duration::from_secs(RECEIVE_WINDOW_SECS);
    assert_eq!(window.admit(edge - Duration::from_millis(1)), Ok(()));
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &good, edge),
        Err(WindowFailure::Closed(WindowClosed::Expired))
    );
    assert_eq!(window.admit(now), Err(WindowClosed::Expired));
}

#[test]
fn cancel_closes_the_window() {
    let now = Instant::now();
    let mut window = window(now);
    window.cancel();
    assert_eq!(window.admit(now), Err(WindowClosed::Cancelled));
}

#[test]
fn wrong_proofs_count_down_and_the_third_locks_the_window() {
    let now = Instant::now();
    let mut window = window(now);
    let bad = proof(&secret(9), b"h", QrRole::Scanner);
    let good = proof(&secret(1), b"h", QrRole::Scanner);
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &bad, now),
        Err(WindowFailure::Wrong { attempts_left: 2 })
    );
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &bad, now),
        Err(WindowFailure::Wrong { attempts_left: 1 })
    );
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &bad, now),
        Err(WindowFailure::Wrong { attempts_left: 0 })
    );
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &good, now),
        Err(WindowFailure::Closed(WindowClosed::TooManyAttempts))
    );
}

#[test]
fn typed_failures_and_proof_failures_share_one_counter() {
    let now = Instant::now();
    let mut window = window(now);
    assert_eq!(CODE_ATTEMPTS, 3);
    assert_eq!(window.fail(), 2);
    assert_eq!(window.fail(), 1);
    let bad = proof(&secret(9), b"h", QrRole::Scanner);
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &bad, now),
        Err(WindowFailure::Wrong { attempts_left: 0 })
    );
    assert_eq!(window.admit(now), Err(WindowClosed::TooManyAttempts));
    assert_eq!(window.attempts_left(), 0);
}

#[test]
fn a_closed_window_cannot_be_spent() {
    let now = Instant::now();
    let mut cancelled = window(now);
    cancelled.cancel();
    assert_eq!(cancelled.spend(now), Err(WindowClosed::Cancelled));
    let mut expired = window(now);
    let late = now + Duration::from_secs(RECEIVE_WINDOW_SECS);
    assert_eq!(expired.spend(late), Err(WindowClosed::Expired));
    let mut locked = window(now);
    for _ in 0..CODE_ATTEMPTS {
        locked.fail();
    }
    assert_eq!(locked.spend(now), Err(WindowClosed::TooManyAttempts));
    let mut spent = window(now);
    assert_eq!(spent.spend(now), Ok(()));
    assert_eq!(spent.spend(now), Err(WindowClosed::Spent));
}

#[test]
fn a_success_through_the_typed_path_spends_the_qr_too() {
    let now = Instant::now();
    let mut window = window(now);
    window.admit(now).unwrap();
    window.spend(now).unwrap();
    let good = proof(&secret(1), b"h", QrRole::Scanner);
    assert_eq!(
        window.verify_proof(b"h", QrRole::Scanner, &good, now),
        Err(WindowFailure::Closed(WindowClosed::Spent))
    );
}
