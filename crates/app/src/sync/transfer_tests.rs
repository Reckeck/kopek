//! Both transfer sessions over a real localhost socket.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use kopek_base::error::{Error, PeerSyncFailure, Result};
use kopek_sync::pairing_qr::{QrSecret, QrWindow, fingerprint16};
use kopek_sync::session::{DeviceKey, hex};
use kopek_sync::transfer::{Offer, TRANSFER_PROTOCOL, sha256};
use kopek_usecases::service::Session;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;

use super::transfer::{
    Credential, Delivered, Incoming, Me, Outgoing, Received, fingerprint_of, receive, send,
};

fn vault_file() -> (tempfile::TempDir, Vec<u8>) {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("home.wallet");
    Session::create(path.clone(), "pw").unwrap();
    let bytes = std::fs::read(path).unwrap();
    (dir, bytes)
}

fn offer(bytes: &[u8]) -> Offer {
    Offer {
        protocol: TRANSFER_PROTOCOL,
        device_id: "laptop-id".into(),
        device_name: "Тихий Банан".into(),
        file_name: "home.wallet".into(),
        size: bytes.len() as u64,
        sha256: sha256(bytes),
    }
}

struct Run {
    received: Result<Received>,
    delivered: Result<Delivered>,
    incoming: Vec<Incoming>,
    outgoing: Vec<Outgoing>,
}

/// What the sender has: the six digits the receiver shows (`None` = the right
/// ones), or a scanned QR whose secret is `[byte; 16]` (the right one is 1).
enum Way {
    Typed(Vec<Option<&'static str>>),
    Scanned(u8),
}

const RIGHT_SECRET: u8 = 1;

type SharedWindow = Arc<Mutex<QrWindow>>;

fn window() -> SharedWindow {
    Arc::new(Mutex::new(QrWindow::open(
        QrSecret::from_bytes([RIGHT_SECRET; 16]),
        Instant::now(),
    )))
}

/// One transfer: the receiver answers `accept`.
async fn run(accept: bool, way: Way, spoof_fingerprint: bool) -> (Run, Vec<u8>) {
    run_in(&window(), accept, way, spoof_fingerprint).await
}

async fn run_in(
    window: &SharedWindow,
    accept: bool,
    way: Way,
    spoof_fingerprint: bool,
) -> (Run, Vec<u8>) {
    run_hooked(window, accept, way, spoof_fingerprint, false).await
}

/// `cancel_on_request`: the window is cancelled as the receiver reports the
/// request, that is after it let the offer in and before any code is checked.
async fn run_hooked(
    window: &SharedWindow,
    accept: bool,
    way: Way,
    spoof_fingerprint: bool,
    cancel_on_request: bool,
) -> (Run, Vec<u8>) {
    let (_dir, bytes) = vault_file();
    let receiver_key = DeviceKey::generate().unwrap();
    let sender_key = DeviceKey::generate().unwrap();
    let shown_key = if spoof_fingerprint {
        DeviceKey::generate().unwrap()
    } else {
        receiver_key.clone()
    };
    let announced = fingerprint_of(&shown_key.public_hex());
    let scanned_fingerprint = fingerprint16(&shown_key.public_hex());
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    let incoming = Arc::new(Mutex::new(Vec::new()));
    let (code_out, mut code_shown) = mpsc::unbounded_channel::<String>();
    let receiver = {
        let incoming = incoming.clone();
        let window = window.clone();
        let cancel_window = window.clone();
        let typed_code = kopek_sync::transfer::new_code();
        tokio::spawn(async move {
            let (stream, _) = listener.accept().await.unwrap();
            let (decide, mut decisions) = mpsc::unbounded_channel();
            decide.send(accept).unwrap();
            let me = Me {
                device_id: "phone-id".into(),
                device_name: "Сочный Апельсин".into(),
            };
            receive(
                stream,
                &receiver_key,
                &me,
                &mut decisions,
                &window,
                &typed_code,
                |event| {
                    if cancel_on_request && matches!(event, Incoming::Request { .. }) {
                        cancel_window.lock().unwrap().cancel();
                    }
                    if let Incoming::Code(code) = &event {
                        let _ = code_out.send(code.clone());
                    }
                    incoming.lock().unwrap().push(event);
                },
            )
            .await
        })
    };

    let outgoing = Arc::new(Mutex::new(Vec::new()));
    let (typed, mut codes_in) = mpsc::unbounded_channel::<String>();
    let scanned = match &way {
        Way::Scanned(byte) => Some(QrSecret::from_bytes([*byte; 16])),
        Way::Typed(_) => None,
    };
    let typist = tokio::spawn(async move {
        let Way::Typed(codes) = way else {
            return;
        };
        let Some(shown) = code_shown.recv().await else {
            return;
        };
        for code in codes {
            let _ = typed.send(code.map_or_else(|| shown.clone(), str::to_string));
        }
    });
    let stream = TcpStream::connect(addr).await.unwrap();
    let delivered = {
        let outgoing = outgoing.clone();
        let credential = match &scanned {
            Some(secret) => Credential::Scanned {
                secret,
                fingerprint: scanned_fingerprint,
            },
            None => Credential::Typed {
                codes: &mut codes_in,
                fingerprint: &announced,
            },
        };
        send(
            stream,
            &sender_key,
            offer(&bytes),
            &bytes,
            credential,
            |event| outgoing.lock().unwrap().push(event),
        )
        .await
    };
    typist.abort();
    let received = receiver.await.unwrap();
    let run = Run {
        received,
        delivered,
        incoming: incoming.lock().unwrap().clone(),
        outgoing: outgoing.lock().unwrap().clone(),
    };
    (run, bytes)
}

fn is(result: &Result<impl std::fmt::Debug>, kind: PeerSyncFailure) -> bool {
    matches!(result, Err(Error::PeerSync(found)) if *found == kind)
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn the_right_code_hands_the_vault_over_byte_for_byte() {
    let (run, bytes) = run(true, Way::Typed(vec![None]), false).await;
    let received = run.received.unwrap();
    assert_eq!(received.bytes, bytes);
    assert_eq!(received.offer.device_name, "Тихий Банан");
    let delivered = run.delivered.unwrap();
    assert_eq!(delivered.device_name, "Сочный Апельсин");
    assert_eq!(delivered.device_id, "phone-id");
    assert!(matches!(run.incoming[0], Incoming::Request { .. }));
    assert!(run.outgoing.contains(&Outgoing::Accepted));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_wrong_code_can_be_typed_again() {
    let (run, bytes) = run(true, Way::Typed(vec![Some("000000"), None]), false).await;
    assert_eq!(run.received.unwrap().bytes, bytes);
    assert!(
        run.outgoing
            .contains(&Outgoing::WrongCode { attempts_left: 2 })
    );
    assert!(
        run.incoming
            .contains(&Incoming::WrongCode { attempts_left: 2 })
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn three_wrong_codes_drop_the_request() {
    let (run, _) = run(
        true,
        Way::Typed(vec![Some("000000"), Some("000001"), Some("000002")]),
        false,
    )
    .await;
    assert!(is(&run.received, PeerSyncFailure::BadCode));
    assert!(is(&run.delivered, PeerSyncFailure::BadCode));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_declined_request_sends_nothing() {
    let (run, _) = run(false, Way::Typed(vec![None]), false).await;
    assert!(is(&run.received, PeerSyncFailure::TransferDeclined));
    assert!(is(&run.delivered, PeerSyncFailure::TransferDeclined));
    assert!(!run.outgoing.contains(&Outgoing::Accepted));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_device_with_another_key_gets_nothing() {
    let (run, _) = run(true, Way::Typed(vec![None]), true).await;
    assert!(is(&run.delivered, PeerSyncFailure::Channel));
    assert!(run.received.is_err());
}

/// A peer that completes the handshake and then never answers.
#[tokio::test(start_paused = true)]
async fn a_silent_peer_after_the_offer_ends_the_send_with_channel() {
    use super::link::{read_frame, write_frame};
    use kopek_sync::session::Handshake;

    let (_dir, bytes) = vault_file();
    let peer_key = DeviceKey::generate().unwrap();
    let sender_key = DeviceKey::generate().unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let peer = tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let (mut reader, mut writer) = stream.into_split();
        let mut handshake = Handshake::responder(&peer_key).unwrap();
        while !handshake.is_finished() {
            if handshake.my_turn() {
                write_frame(&mut writer, &handshake.write().unwrap())
                    .await
                    .unwrap();
            } else {
                handshake
                    .read(&read_frame(&mut reader).await.unwrap())
                    .unwrap();
            }
        }
        // Keep the connection open and say nothing.
        std::future::pending::<()>().await;
    });
    let stream = TcpStream::connect(addr).await.unwrap();
    let (_typed, mut codes_in) = mpsc::unbounded_channel::<String>();
    // The outer bound makes a missing timeout fail the test instead of hanging it.
    let result = tokio::time::timeout(
        std::time::Duration::from_secs(3600),
        send(
            stream,
            &sender_key,
            offer(&bytes),
            &bytes,
            Credential::Typed {
                codes: &mut codes_in,
                fingerprint: "",
            },
            |_| {},
        ),
    )
    .await
    .expect("send must give up by itself");
    peer.abort();
    assert!(is(&result, PeerSyncFailure::Channel), "{result:?}");
}

// -- QR ------------------------------------------------------------------------

#[test]
fn the_16_byte_fingerprint_extends_the_announced_one() {
    let key = DeviceKey::generate().unwrap().public_hex();
    let full = hex(&fingerprint16(&key));
    assert_eq!(fingerprint_of(&key), full[..16]);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_scanned_secret_hands_the_vault_over_without_the_six_digit_step() {
    let shared = window();
    let (run, bytes) = run_in(&shared, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert_eq!(run.received.unwrap().bytes, bytes);
    assert!(run.delivered.is_ok());
    assert!(
        !run.incoming
            .iter()
            .any(|event| matches!(event, Incoming::Code(_)))
    );
    assert!(run.outgoing.contains(&Outgoing::Accepted));
    assert!(shared.lock().unwrap().admit(Instant::now()).is_err());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn the_typed_code_still_works_and_spends_the_qr() {
    let shared = window();
    let (run, bytes) = run_in(&shared, true, Way::Typed(vec![None]), false).await;
    assert_eq!(run.received.unwrap().bytes, bytes);
    assert!(shared.lock().unwrap().admit(Instant::now()).is_err());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_wrong_scanned_secret_costs_one_shared_attempt() {
    let shared = window();
    let (run, _) = run_in(&shared, true, Way::Scanned(9), false).await;
    assert!(is(&run.received, PeerSyncFailure::BadCode));
    assert!(is(&run.delivered, PeerSyncFailure::BadCode));
    assert_eq!(shared.lock().unwrap().attempts_left(), 2);
    let (again, bytes) = run_in(&shared, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert_eq!(again.received.unwrap().bytes, bytes);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_and_scanned_failures_share_one_counter_of_three() {
    let shared = window();
    let (typed, _) = run_in(
        &shared,
        true,
        Way::Typed(vec![Some("000000"), Some("000001")]),
        false,
    )
    .await;
    assert!(typed.received.is_err());
    assert_eq!(shared.lock().unwrap().attempts_left(), 1);
    let (scanned, _) = run_in(&shared, true, Way::Scanned(9), false).await;
    assert!(is(&scanned.received, PeerSyncFailure::BadCode));
    assert_eq!(shared.lock().unwrap().attempts_left(), 0);
    let (late, _) = run_in(&shared, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert!(is(&late.received, PeerSyncFailure::BadCode));
    assert!(is(&late.delivered, PeerSyncFailure::BadCode));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_scanned_secret_works_once() {
    let shared = window();
    let (first, bytes) = run_in(&shared, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert_eq!(first.received.unwrap().bytes, bytes);
    let (second, _) = run_in(&shared, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert!(is(&second.received, PeerSyncFailure::QrExpired));
    assert!(is(&second.delivered, PeerSyncFailure::QrExpired));
    assert!(second.incoming.is_empty());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn an_expired_or_cancelled_window_takes_no_scan() {
    let stale = Arc::new(Mutex::new(QrWindow::open(
        QrSecret::from_bytes([RIGHT_SECRET; 16]),
        Instant::now() - Duration::from_secs(301),
    )));
    let (run, _) = run_in(&stale, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert!(is(&run.received, PeerSyncFailure::QrExpired));
    assert!(is(&run.delivered, PeerSyncFailure::QrExpired));

    let cancelled = window();
    cancelled.lock().unwrap().cancel();
    let (run, _) = run_in(&cancelled, true, Way::Scanned(RIGHT_SECRET), false).await;
    assert!(is(&run.received, PeerSyncFailure::QrExpired));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_scan_of_another_key_sends_nothing_and_costs_nothing() {
    let shared = window();
    let (run, _) = run_in(&shared, true, Way::Scanned(RIGHT_SECRET), true).await;
    assert!(is(&run.delivered, PeerSyncFailure::QrKeyMismatch));
    assert!(run.received.is_err());
    assert!(run.incoming.is_empty());
    assert!(run.outgoing.is_empty());
    assert_eq!(shared.lock().unwrap().attempts_left(), 3);
    assert!(shared.lock().unwrap().admit(Instant::now()).is_ok());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_window_cancelled_between_accept_and_the_code_is_not_spent() {
    for (way, told) in [
        (Way::Scanned(RIGHT_SECRET), PeerSyncFailure::QrExpired),
        (Way::Typed(vec![None]), PeerSyncFailure::TransferExpired),
    ] {
        let shared = window();
        let (run, _) = run_hooked(&shared, true, way, false, true).await;
        assert!(is(&run.received, told));
        assert!(is(&run.delivered, told));
        assert_eq!(
            shared.lock().unwrap().admit(Instant::now()),
            Err(kopek_sync::pairing_qr::WindowClosed::Cancelled)
        );
    }
}

#[test]
fn a_closed_window_is_reported_as_the_failure_that_closed_it() {
    use super::transfer::window_failure;
    let now = Instant::now();
    let fresh = window();
    assert!(window_failure(&fresh).is_none());

    let locked = window();
    for _ in 0..3 {
        locked.lock().unwrap().fail();
    }
    assert!(matches!(
        window_failure(&locked),
        Some(Error::PeerSync(PeerSyncFailure::BadCode))
    ));

    let spent = window();
    spent.lock().unwrap().spend(now).unwrap();
    assert!(matches!(
        window_failure(&spent),
        Some(Error::PeerSync(PeerSyncFailure::TransferExpired))
    ));
    let cancelled = window();
    cancelled.lock().unwrap().cancel();
    assert!(matches!(
        window_failure(&cancelled),
        Some(Error::PeerSync(PeerSyncFailure::TransferExpired))
    ));
}

#[test]
fn a_wrong_code_counts_against_the_address_like_a_broken_channel() {
    use super::transfer::counts_against_address;
    assert!(counts_against_address(&Error::PeerSync(
        PeerSyncFailure::BadCode
    )));
    assert!(counts_against_address(&Error::PeerSync(
        PeerSyncFailure::Channel
    )));
    assert!(!counts_against_address(&Error::PeerSync(
        PeerSyncFailure::TransferDeclined
    )));
}
