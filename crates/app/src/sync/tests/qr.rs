//! Pairing by QR: the shower's window, the scanner's proof, SAS kept.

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
fn dial(scanner: &TestHost, target: Pending) -> impl std::future::Future<Output = ()> + use<> {
    let host = scanner.clone();
    let token = target.token.clone();
    host.hub().qr.pending = Some(target);
    let dialing = qr_session::begin_dial(&host, &token).unwrap();
    qr_session::dial(host, dialing)
}

fn pending(shower_key: &str, secret: [u8; 16], hints: Vec<std::net::SocketAddr>) -> Pending {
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

async fn listening(shower: &TestHost) -> std::net::SocketAddr {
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

fn two_devices() -> (TestHost, Events, TestHost, Events, tempfile::TempDir) {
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
