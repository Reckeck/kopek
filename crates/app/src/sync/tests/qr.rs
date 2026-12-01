//! Pairing by QR: the shower's window, the scanner's proof, SAS kept.

use std::time::Instant;

use kopek_sync::pairing_qr::{QrSecret, QrWindow, WindowClosed, fingerprint16};

use super::*;
use crate::sync::qr_pairing::QrScan;

const SECRET: [u8; 16] = [7; 16];

/// What a device saw: the names of the events with a session, and the codes
/// of the pairing screens, in order.
#[derive(Default)]
struct Seen {
    events: Vec<String>,
    codes: Vec<String>,
}

type Log = Arc<Mutex<Seen>>;

/// Like [`answer`], and records what was shown. `accept` answers the code.
fn watch(host: TestHost, mut events: Events, accept: bool) -> Log {
    let log: Log = Arc::default();
    let seen = log.clone();
    tokio::spawn(async move {
        while let Some((event, payload)) = events.recv().await {
            let session = payload
                .get("session_id")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            seen.lock().unwrap().events.push(event.clone());
            match event.as_str() {
                SyncOffer::NAME => {
                    crate::sync::send(&host, &session, Order::StartPairing);
                }
                SyncPairing::NAME => {
                    let code = payload.get("code").and_then(Value::as_str).unwrap_or("");
                    seen.lock().unwrap().codes.push(code.to_string());
                    crate::sync::send(&host, &session, Order::Decide(accept));
                }
                SyncPlanReady::NAME => {
                    crate::sync::send(&host, &session, Order::Decide(accept));
                }
                _ => {}
            }
        }
    });
    log
}

fn showed(log: &Log, event: &str) -> bool {
    log.lock().unwrap().events.iter().any(|seen| seen == event)
}

fn trusts(host: &TestHost) -> usize {
    let me = host.settings().device_id;
    host.with_vault(|vault| {
        Ok(peer_sync::sync_state(vault)
            .peers
            .iter()
            .filter(|peer| peer.device_id != me)
            .count())
    })
    .unwrap()
}

fn open_window(shower: &TestHost, opened: Instant) -> Arc<Mutex<QrWindow>> {
    let window = Arc::new(Mutex::new(QrWindow::open(
        QrSecret::from_bytes(SECRET),
        opened,
    )));
    shower.hub().qr.show = Some(window.clone());
    window
}

fn scan(scanner: &TestHost, shower: &TestHost, secret: [u8; 16]) {
    scanner.hub().qr.scan = Some(QrScan {
        fingerprint: fingerprint16(&shower.0.key.public_hex()),
        secret: QrSecret::from_bytes(secret),
    });
}

struct Pair {
    shower: TestHost,
    scanner: TestHost,
    shower_log: Log,
    scanner_log: Log,
    _dir: tempfile::TempDir,
}

/// The shower listens (it is the main device here), the scanner dials.
async fn pair(
    shower_accepts: bool,
    scanner_accepts: bool,
    prepare: impl FnOnce(&TestHost, &TestHost),
) -> Pair {
    let dir = tempfile::tempdir().unwrap();
    let (left, right) = same_vault(dir.path());
    let (shower, shower_events) = device("Laptop", left, SyncRole::Main);
    let (scanner, scanner_events) = device("Phone", right, SyncRole::Client);
    prepare(&shower, &scanner);
    let shower_log = watch(shower.clone(), shower_events, shower_accepts);
    let scanner_log = watch(scanner.clone(), scanner_events, scanner_accepts);
    connect(&shower, &scanner).await;
    Pair {
        shower,
        scanner,
        shower_log,
        scanner_log,
        _dir: dir,
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_valid_proof_skips_the_banner_but_both_still_confirm_the_code() {
    let mut window = None;
    let pair = pair(true, true, |shower, scanner| {
        window = Some(open_window(shower, Instant::now()));
        scan(scanner, shower, SECRET);
    })
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;

    assert!(!showed(&pair.shower_log, SyncOffer::NAME), "banner shown");
    let shower_codes = pair.shower_log.lock().unwrap().codes.clone();
    let scanner_codes = pair.scanner_log.lock().unwrap().codes.clone();
    assert_eq!(shower_codes.len(), 1);
    assert_eq!(shower_codes, scanner_codes);
    assert_eq!(shower_codes[0].len(), 6);
    assert_eq!(trusts(&pair.shower), 1);
    assert_eq!(trusts(&pair.scanner), 1);
    assert_eq!(
        window.unwrap().lock().unwrap().admit(Instant::now()),
        Err(WindowClosed::Spent)
    );
    assert!(pair.scanner.hub().qr.scan.is_none());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_proof_never_trusts_before_both_accept() {
    let pair = pair(true, false, |shower, scanner| {
        open_window(shower, Instant::now());
        scan(scanner, shower, SECRET);
    })
    .await;
    until("both sides answered", || {
        pair.shower.hub().links.is_empty() && pair.scanner.hub().links.is_empty()
    })
    .await;
    assert_eq!(trusts(&pair.shower), 0);
    assert_eq!(trusts(&pair.scanner), 0);
    assert!(!showed(&pair.shower_log, SyncOffer::NAME));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_wrong_proof_falls_back_to_the_banner_and_costs_an_attempt() {
    let mut window = None;
    let pair = pair(true, true, |shower, scanner| {
        window = Some(open_window(shower, Instant::now()));
        scan(scanner, shower, [9; 16]);
    })
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;

    assert!(showed(&pair.shower_log, SyncOffer::NAME));
    assert_eq!(pair.shower_log.lock().unwrap().codes.len(), 1);
    assert_eq!(trusts(&pair.shower), 1);
    let window = window.unwrap();
    let mut window = window.lock().unwrap();
    assert_eq!(window.attempts_left(), 2);
    assert!(window.admit(Instant::now()).is_ok());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_scanner_without_a_proof_pairs_the_old_way_and_leaves_the_window_alone() {
    let mut window = None;
    let pair = pair(true, true, |shower, _scanner| {
        window = Some(open_window(shower, Instant::now()));
    })
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;

    assert!(showed(&pair.shower_log, SyncOffer::NAME));
    assert_eq!(trusts(&pair.scanner), 1);
    let window = window.unwrap();
    let mut window = window.lock().unwrap();
    assert_eq!(window.attempts_left(), 3);
    assert!(window.admit(Instant::now()).is_ok());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_an_expired_window_takes_no_proof() {
    let stale = Instant::now() - std::time::Duration::from_secs(301);
    let pair = pair(true, true, |shower, scanner| {
        open_window(shower, stale);
        scan(scanner, shower, SECRET);
    })
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;
    assert!(showed(&pair.shower_log, SyncOffer::NAME));
    assert_eq!(trusts(&pair.shower), 1);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_scan_is_not_used_on_a_device_with_another_key() {
    let mut window = None;
    let pair = pair(true, true, |shower, scanner| {
        window = Some(open_window(shower, Instant::now()));
        let other = DeviceKey::generate().unwrap();
        scanner.hub().qr.scan = Some(QrScan {
            fingerprint: fingerprint16(&other.public_hex()),
            secret: QrSecret::from_bytes(SECRET),
        });
    })
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;

    assert!(pair.scanner.hub().qr.scan.is_some(), "the secret was used");
    assert!(showed(&pair.shower_log, SyncOffer::NAME));
    let window = window.unwrap();
    assert_eq!(window.lock().unwrap().attempts_left(), 3);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_proof_cannot_be_replayed_on_another_connection() {
    use kopek_sync::pairing_qr::{QrRole, proof};
    use kopek_sync::protocol::Message;

    let dir = tempfile::tempdir().unwrap();
    let (left, _right) = same_vault(dir.path());
    let (shower, _events) = device("Laptop", left, SyncRole::Main);
    let window = open_window(&shower, Instant::now());
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = shower.clone();
    tokio::spawn(async move {
        let (stream, peer) = listener.accept().await.unwrap();
        crate::sync::link::run(server, stream, peer, 1, false).await;
    });
    let key = DeviceKey::generate().unwrap();
    let mut raw = RawLink::dial(addr, &key).await;
    let vault_id = shower.with_vault(|vault| Ok(vault.doc.id.clone())).unwrap();
    let theirs = raw.introduce(&vault_id, raw_identity("raw", "Raw")).await;
    assert!(theirs.needs_pairing);
    raw.send(&Message::PairRequest).await;
    let stolen = proof(
        &QrSecret::from_bytes(SECRET),
        b"another connection",
        QrRole::Scanner,
    );
    raw.send(&Message::QrProof(stolen.to_vec())).await;
    until("the attempt was counted", || {
        window.lock().unwrap().attempts_left() == 2
    })
    .await;
    assert!(window.lock().unwrap().admit(Instant::now()).is_ok());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_forgotten_device_that_scans_returns_without_the_banner() {
    let dir = tempfile::tempdir().unwrap();
    let (shower, shower_events, scanner, scanner_events) =
        crate::sync::tests::forgotten_pair(dir.path());
    let window = open_window(&shower, Instant::now());
    scan(&scanner, &shower, SECRET);
    let shower_log = watch(shower.clone(), shower_events, true);
    let _scanner_log = watch(scanner.clone(), scanner_events, true);
    connect(&shower, &scanner).await;
    until("both links live", || live(&shower) && live(&scanner)).await;
    assert!(!showed(&shower_log, SyncOffer::NAME));
    assert_eq!(trusts(&shower), 1);
    assert_eq!(
        window.lock().unwrap().admit(Instant::now()),
        Err(WindowClosed::Spent)
    );
}
