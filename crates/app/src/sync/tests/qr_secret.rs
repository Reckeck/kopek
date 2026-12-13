//! What a pairing leaks: the QR secret, its payload, the typed code and the proofs
//! must reach no log line, no event and no status shown to the user.

use std::fmt::{Debug, Write as _};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, OnceLock};

use base64::Engine as _;
use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE, URL_SAFE_NO_PAD};
use kopek_sync::pairing_qr::{QrPayload, QrPurpose, fingerprint16};
use kopek_sync::session::hex;
use tracing::field::{Field, Visit};
use tracing::span::{Attributes, Id, Record};
use tracing::{Event, Metadata, Subscriber};

use super::qr::{dial, listening, pending, trusts, two_devices};
use super::*;
use crate::sync::code_join::join;
use crate::sync::qr_session;

/// Every log line and span field of the process, as text.
static LOG: LazyLock<Mutex<String>> = LazyLock::new(Mutex::default);

#[derive(Default)]
struct Fields(String);

impl Visit for Fields {
    fn record_debug(&mut self, field: &Field, value: &dyn Debug) {
        let _ = write!(self.0, " {}={value:?}", field.name());
    }
}

struct Capture {
    next: AtomicU64,
}

impl Capture {
    fn keep(text: &str) {
        let mut log = LOG.lock().unwrap();
        log.push_str(text);
        log.push('\n');
    }
}

impl Subscriber for Capture {
    fn enabled(&self, _metadata: &Metadata<'_>) -> bool {
        true
    }

    fn new_span(&self, attributes: &Attributes<'_>) -> Id {
        let mut fields = Fields::default();
        attributes.record(&mut fields);
        Self::keep(&format!(
            "span {}{}",
            attributes.metadata().name(),
            fields.0
        ));
        Id::from_u64(self.next.fetch_add(1, Ordering::Relaxed) + 1)
    }

    fn record(&self, _span: &Id, values: &Record<'_>) {
        let mut fields = Fields::default();
        values.record(&mut fields);
        Self::keep(&format!("record{}", fields.0));
    }

    fn record_follows_from(&self, _span: &Id, _follows: &Id) {}

    fn event(&self, event: &Event<'_>) {
        let mut fields = Fields::default();
        event.record(&mut fields);
        Self::keep(&format!(
            "{} {}{}",
            event.metadata().level(),
            event.metadata().target(),
            fields.0
        ));
    }

    fn enter(&self, _span: &Id) {}
    fn exit(&self, _span: &Id) {}
}

/// Installs the capture once for the process; false when something else owns the logger.
fn capturing() -> bool {
    static INSTALLED: OnceLock<bool> = OnceLock::new();
    *INSTALLED.get_or_init(|| {
        tracing::subscriber::set_global_default(Capture {
            next: AtomicU64::new(0),
        })
        .is_ok()
    })
}

/// `name payload` of every event a device sent, as it would cross to the screen.
fn recorded(mut events: Events) -> Arc<Mutex<String>> {
    let seen = Arc::new(Mutex::new(String::new()));
    let sink = seen.clone();
    tokio::spawn(async move {
        while let Some((event, payload)) = events.recv().await {
            let mut text = sink.lock().unwrap();
            let _ = writeln!(text, "{event} {payload}");
        }
    });
    seen
}

/// What a link shows the user, as JSON.
fn statuses(host: &TestHost) -> String {
    let hub = host.hub();
    hub.links
        .values()
        .map(|link| serde_json::to_string(&link.view).unwrap_or_default())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Every spelling of the QR secret, of its payload, of the typed code and of any
/// 32-byte value that could be a proof: runs of 64 hex digits and 43/44 base64 characters
/// that are not a public identifier of one of the devices.
struct Secrets {
    texts: Vec<(&'static str, String)>,
}

impl Secrets {
    fn new(secret: &[u8; 16], payload: &str, code: &str) -> Self {
        let spaced = format!("{} {}", &code[..3], &code[3..]);
        let mut texts = vec![
            ("payload", payload.to_string()),
            (
                "secret (base32)",
                payload.rsplit(':').next().unwrap_or_default().to_string(),
            ),
            ("secret (hex)", hex(secret)),
            ("secret (hex upper)", hex(secret).to_uppercase()),
            ("secret (base64)", STANDARD.encode(secret)),
            ("secret (base64 no pad)", STANDARD_NO_PAD.encode(secret)),
            ("secret (base64 url)", URL_SAFE.encode(secret)),
            ("secret (base64 url no pad)", URL_SAFE_NO_PAD.encode(secret)),
            (
                "secret (bytes as numbers)",
                format!("{:?}", secret.to_vec()),
            ),
            ("code spaced", spaced),
        ];
        texts.retain(|(_, text)| !text.is_empty());
        Self { texts }
    }

    fn leaks(&self, where_: &str, text: &str, allowed: &[String]) {
        for (name, needle) in &self.texts {
            assert!(
                !text.contains(needle.as_str()),
                "{name} leaked into {where_}"
            );
        }
        assert!(
            !contains_number(text, &self.code()),
            "the typed code leaked into {where_}"
        );
        for run in long_runs(text) {
            assert!(
                allowed.iter().any(|known| known.eq_ignore_ascii_case(&run)),
                "an unknown 32-byte value (a proof?) leaked into {where_}: {run}"
            );
        }
    }

    /// The SVG is numbers by nature (coordinates such as `M120 248`), so the
    /// six digits of the code are bound to turn up in some pictures; only the
    /// texts that are not made of digits are looked for in it.
    fn text_leaks(&self, where_: &str, svg: &str) {
        for (name, needle) in &self.texts {
            if needle
                .chars()
                .all(|letter| letter.is_ascii_digit() || " [],".contains(letter))
            {
                continue;
            }
            assert!(
                !svg.contains(needle.as_str()),
                "{name} leaked into {where_}"
            );
        }
    }

    fn code(&self) -> String {
        self.texts
            .iter()
            .find(|(name, _)| *name == "code spaced")
            .map(|(_, text)| text.replace(' ', ""))
            .unwrap_or_default()
    }
}

/// `digits` as a whole number in `text` (not a part of a longer digit run).
fn contains_number(text: &str, digits: &str) -> bool {
    text.match_indices(digits).any(|(at, _)| {
        let before = text[..at].chars().next_back();
        let after = text[at + digits.len()..].chars().next();
        !before.is_some_and(|digit| digit.is_ascii_digit())
            && !after.is_some_and(|digit| digit.is_ascii_digit())
    })
}

/// Runs of hex digits of 64 or more, and of base64 characters of 43 or more.
fn long_runs(text: &str) -> Vec<String> {
    let mut runs = Vec::new();
    for (alphabet, shortest) in [
        (char::is_ascii_hexdigit as fn(&char) -> bool, 64),
        (
            |character: &char| character.is_ascii_alphanumeric() || "+/=_-".contains(*character),
            43,
        ),
    ] {
        let mut run = String::new();
        for character in text.chars().chain(std::iter::once(' ')) {
            if alphabet(&character) {
                run.push(character);
            } else {
                if run.len() >= shortest {
                    runs.push(run.clone());
                }
                run.clear();
            }
        }
    }
    runs
}

fn payload_of(host: &TestHost, addr: std::net::SocketAddr) -> (String, [u8; 16], String) {
    let window = host.hub().qr.show.clone().expect("a shown window");
    let window = window.lock().unwrap();
    let secret = *window.secret().as_bytes();
    let code = window.code().unwrap_or_default().to_string();
    let payload = QrPayload {
        purpose: QrPurpose::Sync,
        fingerprint: fingerprint16(&host.0.key.public_hex()),
        secret: kopek_sync::pairing_qr::QrSecret::from_bytes(secret),
        hints: vec![addr],
    }
    .render();
    (payload.to_string(), secret, code)
}

fn public_names(hosts: [&TestHost; 2]) -> Vec<String> {
    hosts
        .iter()
        .flat_map(|host| {
            [
                host.0.key.public_hex(),
                hex(&fingerprint16(&host.0.key.public_hex())),
                host.settings().device_id,
            ]
        })
        .collect()
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_secret_not_logged() {
    assert!(
        capturing(),
        "another logger owns the process: the capture sees nothing"
    );
    tracing::info!("capture probe");
    assert!(LOG.lock().unwrap().contains("capture probe"));

    // A scan: the shower's window is the real one `pair_qr_start` opens; the scanner dials it.
    let (shower, shower_events, scanner, scanner_events, _dir) = two_devices();
    let shower_seen = recorded(shower_events);
    let scanner_seen = recorded(scanner_events);
    shower.hub().run.as_mut().unwrap().port = 4321;
    let view = qr_session::start_sync(&shower).unwrap();
    let addr = listening(&shower).await;
    let (payload, secret, code) = payload_of(&shower, addr);
    let secrets = Secrets::new(&secret, &payload, &code);
    let allowed = public_names([&shower, &scanner]);
    secrets.text_leaks("the QR picture", &view.payload_svg);
    let shown = serde_json::to_string(&kopek_usecases::ipc_contract::PairQrView {
        code: None,
        payload_svg: String::new(),
        ..view
    })
    .unwrap();
    secrets.leaks("the view the screen gets", &shown, &allowed);

    let target = pending(&shower.0.key.public_hex(), secret, vec![addr]);
    tokio::spawn(dial(&scanner, target));
    until("both links live", || live(&shower) && live(&scanner)).await;
    assert_eq!(trusts(&shower), 1);
    assert_eq!(trusts(&scanner), 1);
    tokio::time::sleep(Duration::from_millis(200)).await;
    for (name, seen) in [
        ("shower events", &shower_seen),
        ("scanner events", &scanner_seen),
    ] {
        assert!(
            !seen.lock().unwrap().is_empty(),
            "{name}: nothing was recorded"
        );
        secrets.leaks(name, &seen.lock().unwrap(), &allowed);
    }
    for (name, host) in [("shower status", &shower), ("scanner status", &scanner)] {
        secrets.leaks(name, &statuses(host), &allowed);
    }
    secrets.leaks("the logs after a scan", &LOG.lock().unwrap(), &allowed);

    // A typed code on another pair of devices, a wrong one first.
    let (shower, shower_events, joiner, joiner_events, _dir) = two_devices();
    let shower_seen = recorded(shower_events);
    let joiner_seen = recorded(joiner_events);
    shower.hub().run.as_mut().unwrap().port = 4321;
    let view = qr_session::start_sync(&shower).unwrap();
    let addr = listening(&shower).await;
    let (payload, secret, code) = payload_of(&shower, addr);
    let typed = Secrets::new(&secret, &payload, &code);
    let allowed = public_names([&shower, &joiner]);
    typed.leaks(
        "the picture of the second window",
        &serde_json::to_string(&kopek_usecases::ipc_contract::PairQrView { code: None, ..view })
            .unwrap(),
        &allowed,
    );
    joiner
        .hub()
        .run
        .as_mut()
        .unwrap()
        .mains
        .insert("Laptop".into(), vec![addr]);
    let wrong = if code == "000000" { "000001" } else { "000000" };
    assert!(join(joiner.clone(), wrong).await.is_err());
    join(joiner.clone(), &code).await.unwrap();
    until("both links live", || live(&shower) && live(&joiner)).await;
    tokio::time::sleep(Duration::from_millis(200)).await;
    for (name, seen) in [
        ("shower events", &shower_seen),
        ("joiner events", &joiner_seen),
    ] {
        assert!(
            !seen.lock().unwrap().is_empty(),
            "{name}: nothing was recorded"
        );
        typed.leaks(name, &seen.lock().unwrap(), &allowed);
    }
    for (name, host) in [("shower status", &shower), ("joiner status", &joiner)] {
        typed.leaks(name, &statuses(host), &allowed);
    }
    let mut every = allowed.clone();
    every.extend(public_names([&scanner, &scanner]));
    typed.leaks("the logs after a typed code", &LOG.lock().unwrap(), &every);
    secrets.leaks("the logs after both", &LOG.lock().unwrap(), &every);
}
