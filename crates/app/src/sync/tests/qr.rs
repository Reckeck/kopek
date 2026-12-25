//! Pairing by QR: the shower's window, the proofs both ways, no code to compare.

use std::time::Instant;

use kopek_sync::pairing_qr::{QrSecret, QrWindow, WindowClosed, fingerprint16};

use super::*;
use crate::sync::qr_pairing::{Pending, QrScan};
use crate::sync::qr_session;
use kopek_usecases::ipc_contract::PairQrPurpose;

const SECRET: [u8; 16] = [7; 16];

/// What a device saw: the names of the events with a session, and the codes
/// of the pairing screens, in order.
#[derive(Default)]
struct Seen {
    events: Vec<String>,
    codes: Vec<String>,
    /// The `code` of every error shown.
    errors: Vec<String>,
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
            if event == SyncError::NAME
                && let Some(code) = payload.get("code").and_then(Value::as_str)
            {
                seen.lock().unwrap().errors.push(code.to_string());
            }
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

fn told(log: &Log, code: &str) -> bool {
    log.lock().unwrap().errors.iter().any(|seen| seen == code)
}

pub(super) fn trusts(host: &TestHost) -> usize {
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
    pair_as(
        (SyncRole::Main, SyncRole::Client),
        shower_accepts,
        scanner_accepts,
        prepare,
    )
    .await
}

/// [`pair`] with the roles the two devices hold before they meet.
async fn pair_as(
    (shower_role, scanner_role): (SyncRole, SyncRole),
    shower_accepts: bool,
    scanner_accepts: bool,
    prepare: impl FnOnce(&TestHost, &TestHost),
) -> Pair {
    let dir = tempfile::tempdir().unwrap();
    let (left, right) = same_vault(dir.path());
    let (shower, shower_events) = device("Laptop", left, shower_role);
    let (scanner, scanner_events) = device("Phone", right, scanner_role);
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
async fn qr_a_valid_scan_pairs_by_itself_with_no_code_and_no_tap() {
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

    for log in [&pair.shower_log, &pair.scanner_log] {
        assert!(!showed(log, SyncOffer::NAME), "banner shown");
        assert!(!showed(log, SyncPairing::NAME), "compare screen shown");
        assert!(log.lock().unwrap().codes.is_empty());
    }
    assert_eq!(trusts(&pair.shower), 1);
    assert_eq!(trusts(&pair.scanner), 1);
    assert_eq!(
        window.unwrap().lock().unwrap().admit(Instant::now()),
        Err(WindowClosed::Spent)
    );
    assert!(pair.scanner.hub().qr.scan.is_none());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_wrong_secret_is_refused_counted_and_pairs_nothing() {
    let mut window = None;
    let pair = pair(true, true, |shower, scanner| {
        window = Some(open_window(shower, Instant::now()));
        scan(scanner, shower, [9; 16]);
    })
    .await;
    until("the scanner is told", || {
        told(&pair.scanner_log, "SYNC_BAD_CODE")
    })
    .await;

    assert!(!showed(&pair.shower_log, SyncOffer::NAME));
    assert!(!showed(&pair.scanner_log, SyncPairing::NAME));
    assert_eq!(trusts(&pair.shower), 0);
    assert_eq!(trusts(&pair.scanner), 0);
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
async fn qr_an_expired_window_refuses_the_scan_and_pairs_nothing() {
    let stale = Instant::now() - std::time::Duration::from_secs(301);
    let pair = pair(true, true, |shower, scanner| {
        open_window(shower, stale);
        scan(scanner, shower, SECRET);
    })
    .await;
    until("the scanner is told", || {
        told(&pair.scanner_log, "SYNC_QR_EXPIRED")
    })
    .await;
    assert!(!showed(&pair.shower_log, SyncPairing::NAME));
    assert_eq!(trusts(&pair.shower), 0);
    assert_eq!(trusts(&pair.scanner), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_scan_of_a_window_that_was_cancelled_is_refused() {
    let pair = pair(true, true, |shower, scanner| {
        scan(scanner, shower, SECRET);
    })
    .await;
    // The shower may refuse before or after its own answer to the plain request
    // (banner path), so any refusal counts; what must hold is that nothing pairs.
    until("the scanner is told", || {
        !pair.scanner_log.lock().unwrap().errors.is_empty()
    })
    .await;
    assert!(!showed(&pair.scanner_log, SyncPairing::NAME));
    assert_eq!(trusts(&pair.shower), 0);
    assert_eq!(trusts(&pair.scanner), 0);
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

async fn pairs_as(shower_role: SyncRole, scanner_role: SyncRole) {
    let pair = pair_as(
        (shower_role, scanner_role),
        true,
        true,
        |shower, scanner| {
            open_window(shower, Instant::now());
            scan(scanner, shower, SECRET);
        },
    )
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;
    assert!(!showed(&pair.shower_log, SyncOffer::NAME), "banner shown");
    assert_eq!(trusts(&pair.shower), 1);
    assert_eq!(trusts(&pair.scanner), 1);
    assert_eq!(pair.shower.hub().run.as_ref().unwrap().role, SyncRole::Main);
    assert_eq!(
        pair.scanner.hub().run.as_ref().unwrap().role,
        SyncRole::Client
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_two_devices_still_searching_pair_with_the_shower_as_main() {
    pairs_as(SyncRole::Searching, SyncRole::Searching).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_two_main_devices_pair_with_the_scanner_giving_way() {
    pairs_as(SyncRole::Main, SyncRole::Main).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_client_that_shows_is_dialed_by_the_main_device_that_scans() {
    let pair = pair_as(
        (SyncRole::Client, SyncRole::Main),
        true,
        true,
        |shower, scanner| {
            open_window(shower, Instant::now());
            scan(scanner, shower, SECRET);
        },
    )
    .await;
    until("both links live", || {
        live(&pair.shower) && live(&pair.scanner)
    })
    .await;
    assert!(!showed(&pair.shower_log, SyncOffer::NAME), "banner shown");
    assert_eq!(trusts(&pair.scanner), 1);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_without_a_window_two_main_devices_still_close_quietly() {
    let pair = pair_as(
        (SyncRole::Main, SyncRole::Main),
        true,
        true,
        |_shower, _scanner| {},
    )
    .await;
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    assert!(!live(&pair.shower) && !live(&pair.scanner));
    assert_eq!(trusts(&pair.shower), 0);
}

// -- the IPC side: show, scan, dial --------------------------------------------

/// The `code` of every error the device announced.
fn error_codes(mut events: Events) -> Arc<Mutex<Vec<String>>> {
    let seen = Arc::new(Mutex::new(Vec::new()));
    let log = seen.clone();
    tokio::spawn(async move {
        while let Some((event, payload)) = events.recv().await {
            if event == SyncError::NAME
                && let Some(code) = payload.get("code").and_then(Value::as_str)
            {
                log.lock().unwrap().push(code.to_string());
            }
        }
    });
    seen
}

/// What `pair_qr_connect` does for a sync code, as a future to run or spawn.
pub(super) fn dial(
    scanner: &TestHost,
    target: Pending,
) -> impl std::future::Future<Output = ()> + use<> {
    let host = scanner.clone();
    let token = target.token.clone();
    host.hub().qr.pending = Some(target);
    let dialing = qr_session::begin_dial(&host, &token).unwrap();
    qr_session::dial(host, dialing)
}

pub(super) fn pending(
    shower_key: &str,
    secret: [u8; 16],
    hints: Vec<std::net::SocketAddr>,
) -> Pending {
    Pending {
        token: "token".into(),
        purpose: kopek_sync::pairing_qr::QrPurpose::Sync,
        scan: QrScan {
            fingerprint: fingerprint16(shower_key),
            secret: QrSecret::from_bytes(secret),
        },
        hints,
    }
}

pub(super) async fn listening(shower: &TestHost) -> std::net::SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = shower.clone();
    tokio::spawn(async move {
        while let Ok((stream, peer)) = listener.accept().await {
            let server = server.clone();
            tokio::spawn(crate::sync::link::run(server, stream, peer, 1, false));
        }
    });
    addr
}

pub(super) fn two_devices() -> (TestHost, Events, TestHost, Events, tempfile::TempDir) {
    two_devices_as(SyncRole::Main, SyncRole::Client)
}

fn two_devices_as(
    shower_role: SyncRole,
    scanner_role: SyncRole,
) -> (TestHost, Events, TestHost, Events, tempfile::TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let (left, right) = same_vault(dir.path());
    let (shower, shower_events) = device("Laptop", left, shower_role);
    let (scanner, scanner_events) = device("Phone", right, scanner_role);
    (shower, shower_events, scanner, scanner_events, dir)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_connect_dials_the_hint_and_pairs() {
    let (shower, shower_events, scanner, scanner_events, _dir) = two_devices();
    let shower_log = watch(shower.clone(), shower_events, true);
    let _scanner_log = watch(scanner.clone(), scanner_events, true);
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    let target = pending(&shower.0.key.public_hex(), SECRET, vec![addr]);
    tokio::spawn(dial(&scanner, target));
    until("both links live", || live(&shower) && live(&scanner)).await;
    assert!(!showed(&shower_log, SyncOffer::NAME), "banner shown");
    assert!(scanner.hub().qr.scan.is_none());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_connect_reports_a_key_that_is_not_the_one_in_the_code() {
    let (shower, shower_events, scanner, scanner_events, _dir) = two_devices();
    let _shower_log = watch(shower.clone(), shower_events, true);
    let errors = error_codes(scanner_events);
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    let other = DeviceKey::generate().unwrap();
    let target = pending(&other.public_hex(), SECRET, vec![addr]);
    dial(&scanner, target).await;
    until("the mismatch is reported", || {
        has(&errors, "SYNC_QR_KEY_MISMATCH")
    })
    .await;
    assert!(scanner.hub().qr.scan.is_none(), "the secret was kept");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_connect_reports_an_address_nobody_answers_on() {
    let (_shower, _shower_events, scanner, scanner_events, _dir) = two_devices();
    let errors = error_codes(scanner_events);
    let closed = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = closed.local_addr().unwrap();
    drop(closed);
    let key = DeviceKey::generate().unwrap();
    dial(&scanner, pending(&key.public_hex(), SECRET, vec![addr])).await;
    until("unreachable is reported", || {
        has(&errors, "SYNC_QR_UNREACHABLE")
    })
    .await;

    let none = pending(&key.public_hex(), SECRET, Vec::new());
    scanner.hub().announced.clear();
    dial(&scanner, none).await;
    assert!(has(&errors, "SYNC_QR_UNREACHABLE"));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_the_shown_window_is_cancelled_with_its_screen() {
    let (shower, _events, _scanner, _scanner_events, _dir) = two_devices();
    let window = open_window(&shower, Instant::now());
    shower.hub().qr.pending = Some(pending(&shower.0.key.public_hex(), SECRET, Vec::new()));
    qr_session::cancel(&shower, PairQrPurpose::Sync);
    assert_eq!(
        window.lock().unwrap().admit(Instant::now()),
        Err(WindowClosed::Cancelled)
    );
    assert!(shower.hub().qr.show.is_none());
    assert!(shower.hub().qr.pending.is_none());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_the_sync_window_shows_a_picture_and_the_code_the_window_takes_typed() {
    let (shower, _events, _scanner, _scanner_events, _dir) = two_devices();
    shower.hub().run.as_mut().unwrap().port = 4321;
    let view = qr_session::start_sync(&shower).unwrap();
    assert!(view.payload_svg.contains("<svg"));
    let shown = view.code.clone().expect("the typed code");
    assert!(kopek_sync::transfer::is_code(&shown));
    let window = shower.hub().qr.show.clone().unwrap();
    assert_eq!(window.lock().unwrap().code(), Some(shown.as_str()));
    assert_eq!(view.name, "Laptop");
    assert_eq!(
        view.short_key,
        qr_session::short_key(&fingerprint16(&shower.0.key.public_hex()))
    );
    assert!(shower.hub().qr.show.is_some());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_device_that_did_not_scan_does_not_make_the_shower_main() {
    let pair = pair_as(
        (SyncRole::Searching, SyncRole::Searching),
        true,
        true,
        |shower, _scanner| {
            open_window(shower, Instant::now());
        },
    )
    .await;
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
    assert_eq!(
        pair.shower.hub().run.as_ref().unwrap().role,
        SyncRole::Searching
    );
    assert!(!live(&pair.shower));
    assert_eq!(trusts(&pair.shower), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_wrong_proof_does_not_make_the_shower_main_either() {
    let pair = pair_as(
        (SyncRole::Searching, SyncRole::Searching),
        true,
        true,
        |shower, scanner| {
            open_window(shower, Instant::now());
            scan(scanner, shower, [9; 16]);
        },
    )
    .await;
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
    assert_eq!(
        pair.shower.hub().run.as_ref().unwrap().role,
        SyncRole::Searching
    );
    assert_eq!(trusts(&pair.shower), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_client_that_scans_is_not_moved_and_says_so() {
    let (shower, shower_events, scanner, scanner_events, _dir) =
        two_devices_as(SyncRole::Client, SyncRole::Client);
    let _shower_log = watch(shower.clone(), shower_events, true);
    let errors = error_codes(scanner_events);
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    dial(
        &scanner,
        pending(&shower.0.key.public_hex(), SECRET, vec![addr]),
    )
    .await;
    until("the refusal is reported", || has(&errors, "SYNC_QR_ROLE")).await;
    assert_eq!(shower.hub().run.as_ref().unwrap().role, SyncRole::Client);
    assert_eq!(scanner.hub().run.as_ref().unwrap().role, SyncRole::Client);
    assert!(scanner.hub().qr.scan.is_none());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_client_that_shows_is_not_made_main_and_the_scanner_is_told() {
    let (shower, shower_events, scanner, scanner_events, _dir) =
        two_devices_as(SyncRole::Client, SyncRole::Searching);
    let _shower_log = watch(shower.clone(), shower_events, true);
    let errors = error_codes(scanner_events);
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    dial(
        &scanner,
        pending(&shower.0.key.public_hex(), SECRET, vec![addr]),
    )
    .await;
    until("the refusal is reported", || has(&errors, "SYNC_QR_ROLE")).await;
    assert_eq!(shower.hub().run.as_ref().unwrap().role, SyncRole::Client);
    assert_eq!(trusts(&shower), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_main_that_leads_others_cannot_scan() {
    let (shower, shower_events, scanner, scanner_events, _dir) =
        two_devices_as(SyncRole::Main, SyncRole::Main);
    let _shower_log = watch(shower.clone(), shower_events, true);
    let errors = error_codes(scanner_events);
    let _orders = fake_link(&scanner, "client-session", "key", SyncPhase::Live);
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    dial(
        &scanner,
        pending(&shower.0.key.public_hex(), SECRET, vec![addr]),
    )
    .await;
    until("the refusal is reported", || has(&errors, "SYNC_QR_ROLE")).await;
    assert_eq!(scanner.hub().run.as_ref().unwrap().role, SyncRole::Main);
    assert_eq!(trusts(&shower), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_devices_that_are_already_paired_end_the_qr_part_at_once() {
    let dir = tempfile::tempdir().unwrap();
    let (shower, shower_events, scanner, scanner_events) =
        trusting_pair(dir.path(), current_versions());
    let _shower_log = watch(shower.clone(), shower_events, true);
    let errors = error_codes(scanner_events);
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    dial(
        &scanner,
        pending(&shower.0.key.public_hex(), SECRET, vec![addr]),
    )
    .await;
    until("the refusal is reported", || has(&errors, "SYNC_QR_ROLE")).await;
    assert!(scanner.hub().qr.scan.is_none());
    assert!(!live(&scanner));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_second_continue_is_refused_and_keeps_its_scan() {
    let (_shower, _shower_events, scanner, _scanner_events, _dir) = two_devices();
    let key = DeviceKey::generate().unwrap();
    scanner.hub().qr.pending = Some(pending(&key.public_hex(), SECRET, Vec::new()));
    assert!(qr_session::begin_dial(&scanner, "token").is_ok());
    scanner.hub().qr.pending = Some(pending(&key.public_hex(), SECRET, Vec::new()));
    assert!(qr_session::begin_dial(&scanner, "token").is_err());
    assert!(scanner.hub().qr.pending.is_some(), "the scan was lost");
}

/// The proof is accepted, but the shower already chose another role (an election made it a client of
/// another main): it must lead no one, so `pair` ends the link quietly. Checked on `lead` itself, without
/// racing a role change against a real handshake (that race lost on slow CI runners).
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_shower_that_chose_another_role_before_the_proof_leads_no_one() {
    let (shower, _shower_events, _scanner, _scanner_events, _dir) =
        two_devices_as(SyncRole::Searching, SyncRole::Searching);
    shower.hub().run.as_mut().unwrap().role = SyncRole::Client;
    assert!(
        !crate::sync::discovery::lead(&shower),
        "a client leads no one"
    );
    assert_eq!(shower.hub().run.as_ref().unwrap().role, SyncRole::Client);

    shower.hub().run.as_mut().unwrap().role = SyncRole::Searching;
    assert!(
        crate::sync::discovery::lead(&shower),
        "a searching shower becomes main"
    );
    assert_eq!(shower.hub().run.as_ref().unwrap().role, SyncRole::Main);
    assert!(
        crate::sync::discovery::lead(&shower),
        "a main keeps leading"
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_client_that_follows_a_main_does_not_take_a_second_one_in() {
    let (shower, shower_events, scanner, scanner_events, _dir) =
        two_devices_as(SyncRole::Client, SyncRole::Main);
    let _shower_log = watch(shower.clone(), shower_events, true);
    let errors = error_codes(scanner_events);
    let _orders = fake_link(&shower, "to-main", "main-key", SyncPhase::Live);
    shower.hub().links.get_mut("to-main").unwrap().to_main = true;
    open_window(&shower, Instant::now());
    let addr = listening(&shower).await;
    dial(
        &scanner,
        pending(&shower.0.key.public_hex(), SECRET, vec![addr]),
    )
    .await;
    until("the scanner is told", || has(&errors, "SYNC_QR_ROLE")).await;
    assert_eq!(trusts(&shower), 0);
}

// -- a shower or a scanner by hand ------------------------------------------------

use kopek_sync::pairing_qr::{QrRole, proof};
use kopek_sync::protocol::Message;

/// A raw device that shows a window (its key is the one returned): it
/// accepts the one dial of `scanner`, introduces itself as the main device
/// that needs pairing, and returns the link after the identities.
async fn raw_shower(scanner: &TestHost) -> (std::net::SocketAddr, String, RawShower) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let vault_id = scanner
        .with_vault(|vault| Ok(vault.doc.id.clone()))
        .unwrap();
    let key = DeviceKey::generate().unwrap();
    let public_hex = key.public_hex();
    let handle = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let mut raw = RawLink::handshake(stream, &key, false).await;
        assert!(matches!(raw.next().await, Some(Message::Hello(_))));
        let mut identity = raw_identity("raw-shower", "Raw");
        identity.main = true;
        identity.needs_pairing = true;
        let hello = kopek_sync::protocol::Hello::first(
            kopek_sync::protocol::PROTOCOL_VERSION,
            kopek_model::VAULT_FORMAT_VERSION,
            raw.channel.proof(&vault_id),
            String::new(),
            kopek_sync::session::commit_to(&identity.nonce),
        );
        raw.send(&Message::Hello(hello)).await;
        raw.send(&Message::Identity(identity)).await;
        assert!(matches!(raw.next().await, Some(Message::Identity(_))));
        raw
    });
    (addr, public_hex, RawShower(handle))
}

struct RawShower(tokio::task::JoinHandle<RawLink>);

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_shower_that_accepts_without_its_proof_or_with_a_wrong_one_pairs_nothing() {
    for wrong_proof in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let (_left, right) = same_vault(dir.path());
        let (scanner, scanner_events) = device("Phone", right, SyncRole::Client);
        let log = watch(scanner.clone(), scanner_events, true);
        let (addr, key, shower) = raw_shower(&scanner).await;
        let dialing = tokio::spawn(dial(&scanner, pending(&key, SECRET, vec![addr])));
        let mut raw = shower.0.await.unwrap();
        assert!(matches!(raw.next().await, Some(Message::PairRequest)));
        assert!(matches!(raw.next().await, Some(Message::QrProof(_))));
        if wrong_proof {
            let forged = proof(
                &QrSecret::from_bytes([9; 16]),
                raw.channel.handshake_hash(),
                QrRole::Shower,
            );
            raw.send(&Message::QrProof(forged.to_vec())).await;
        }
        raw.send(&Message::Pairing { accept: true }).await;
        until("the scanner is told", || told(&log, "SYNC_BAD_CODE")).await;
        dialing.await.unwrap();
        assert_eq!(trusts(&scanner), 0);
        assert!(!showed(&log, SyncPairing::NAME), "compare screen shown");
        while let Some(message) = raw.next().await {
            assert!(
                !matches!(message, Message::Pairing { accept: true }),
                "the scanner accepted"
            );
        }
    }
}

/// The scanner of a shower that is a real device: its request, a pause past
/// the proof grace, then its proof.
async fn late_proof(shower_taps: bool) -> (TestHost, RawLink) {
    let dir = tempfile::tempdir().unwrap();
    let (left, _right) = same_vault(dir.path());
    let (shower, shower_events) = device("Laptop", left, SyncRole::Main);
    open_window(&shower, Instant::now());
    if shower_taps {
        watch(shower.clone(), shower_events, true);
    } else {
        std::mem::forget(shower_events);
    }
    let addr = listening(&shower).await;
    let mut raw = RawLink::dial(addr, &DeviceKey::generate().unwrap()).await;
    let vault_id = shower.with_vault(|vault| Ok(vault.doc.id.clone())).unwrap();
    raw.introduce(&vault_id, raw_identity("raw", "Raw")).await;
    raw.send(&Message::PairRequest).await;
    tokio::time::sleep(std::time::Duration::from_millis(900)).await;
    let late = proof(
        &QrSecret::from_bytes(SECRET),
        raw.channel.handshake_hash(),
        QrRole::Scanner,
    );
    raw.send(&Message::QrProof(late.to_vec())).await;
    std::mem::forget(dir);
    (shower, raw)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_proof_after_the_grace_still_pairs_when_nobody_tapped() {
    let (shower, mut raw) = late_proof(false).await;
    let mut shower_proved = false;
    while let Some(message) = raw.next().await {
        match message {
            Message::QrProof(_) => shower_proved = true,
            Message::Pairing { accept: true } => {
                assert!(shower_proved);
                raw.send(&Message::Pairing { accept: true }).await;
                break;
            }
            _ => {}
        }
    }
    until("the shower trusts the scanner", || trusts(&shower) == 1).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn qr_a_proof_after_the_shower_already_tapped_is_refused_and_pairs_nothing() {
    let (shower, mut raw) = late_proof(true).await;
    let mut closed = false;
    while let Some(message) = raw.next().await {
        if matches!(message, Message::Bye { .. }) {
            closed = true;
            break;
        }
    }
    assert!(closed, "the scanner was not told");
    assert_eq!(trusts(&shower), 0);
}

mod shown_code {
    use kopek_sync::pairing_qr::{QrPayload, QrPurpose};

    use super::*;

    const PORT: u16 = 4321;

    /// The text of the code the shower's screen would draw for its current window.
    fn shown_text(shower: &TestHost) -> String {
        let window = shower.hub().qr.show.clone().expect("a window is shown");
        let window = window.lock().unwrap();
        qr_session::payload_of(QrPurpose::Sync, &shower.0.key.public_hex(), &window, PORT)
            .render()
            .to_string()
    }

    /// What the scanner does with the text and "Continue": the hint is the
    /// listener of the test, since the shower has no real port.
    fn start(shower: &TestHost) {
        shower.hub().run.as_mut().unwrap().port = PORT;
        qr_session::start_sync(shower).unwrap();
    }

    fn scan_and_dial(
        scanner: &TestHost,
        text: &str,
        addr: std::net::SocketAddr,
    ) -> impl std::future::Future<Output = ()> + use<> {
        let payload = QrPayload::parse_for(text, QrPurpose::Sync).expect("the text parses");
        let target = Pending {
            token: "token".into(),
            purpose: payload.purpose,
            scan: QrScan {
                fingerprint: payload.fingerprint,
                secret: payload.secret,
            },
            hints: vec![addr],
        };
        dial(scanner, target)
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn qr_a_payload_from_start_sync_pairs_through_scan_and_dial() {
        let (shower, shower_events, scanner, scanner_events, _dir) = two_devices();
        let shower_log = watch(shower.clone(), shower_events, true);
        let scanner_log = watch(scanner.clone(), scanner_events, true);
        start(&shower);
        let text = shown_text(&shower);
        let addr = listening(&shower).await;
        tokio::spawn(scan_and_dial(&scanner, &text, addr));
        until("both links live", || live(&shower) && live(&scanner)).await;
        assert!(!told(&shower_log, "SYNC_BAD_CODE"));
        assert!(!told(&scanner_log, "SYNC_BAD_CODE"));
        assert_eq!(trusts(&shower), 1);
        assert_eq!(trusts(&scanner), 1);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn qr_restarting_the_show_screen_keeps_the_scanned_secret_valid() {
        let (shower, shower_events, scanner, scanner_events, _dir) = two_devices();
        let shower_log = watch(shower.clone(), shower_events, true);
        let scanner_log = watch(scanner.clone(), scanner_events, true);
        start(&shower);
        let on_screen = shown_text(&shower);
        start(&shower);
        let addr = listening(&shower).await;
        tokio::spawn(scan_and_dial(&scanner, &on_screen, addr));
        until("both links live", || {
            (live(&shower) && live(&scanner))
                || told(&shower_log, "SYNC_BAD_CODE")
                || told(&scanner_log, "SYNC_BAD_CODE")
        })
        .await;
        assert!(
            live(&shower) && live(&scanner),
            "the picture on screen did not pair"
        );
        assert_eq!(trusts(&shower), 1);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn qr_a_late_cancel_of_a_replaced_screen_leaves_the_live_window_open() {
        let (shower, shower_events, scanner, scanner_events, _dir) = two_devices();
        let shower_log = watch(shower.clone(), shower_events, true);
        let scanner_log = watch(scanner.clone(), scanner_events, true);
        start(&shower);
        start(&shower);
        let on_screen = shown_text(&shower);
        qr_session::cancel(&shower, PairQrPurpose::Sync);
        let addr = listening(&shower).await;
        tokio::spawn(scan_and_dial(&scanner, &on_screen, addr));
        until("both links live", || {
            (live(&shower) && live(&scanner))
                || told(&shower_log, "SYNC_BAD_CODE")
                || told(&scanner_log, "SYNC_BAD_CODE")
        })
        .await;
        assert!(
            live(&shower) && live(&scanner),
            "the live window was killed"
        );
    }
}
