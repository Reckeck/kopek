//! Pairing by a typed code: the shower's window shows six digits, the
//! joining device types them (no scan, no compare-and-tap).

use std::time::Instant;

use kopek_base::error::PeerSyncFailure;
use kopek_sync::pairing_qr::{QrSecret, QrWindow, WindowClosed};

use super::*;
use crate::sync::code_join::join;

const CODE: &str = "123456";

fn vaults(dir: &std::path::Path, password: Option<&str>) -> (Session, Session) {
    let mut left = Session::create_with(dir.join("left.wallet"), password).unwrap();
    left.persist().unwrap();
    std::fs::copy(dir.join("left.wallet"), dir.join("right.wallet")).unwrap();
    let right = Session::open(dir.join("right.wallet"), password.unwrap_or_default()).unwrap();
    (left, right)
}

type States = Arc<Mutex<Vec<(String, Option<String>)>>>;

struct Typed {
    shower: TestHost,
    joiner: TestHost,
    window: Arc<Mutex<QrWindow>>,
    states: States,
    _dir: tempfile::TempDir,
}

/// The shower listens with an open window; the joiner knows its address from discovery.
async fn typed(password: Option<&str>) -> Typed {
    let dir = tempfile::tempdir().unwrap();
    let (left, right) = vaults(dir.path(), password);
    let (shower, mut shower_events) = device("Laptop", left, SyncRole::Main);
    let (joiner, _joiner_events) = device("Phone", right, SyncRole::Client);
    let window = Arc::new(Mutex::new(
        QrWindow::open(QrSecret::from_bytes([7; 16]), Instant::now()).with_code(CODE.into()),
    ));
    shower.hub().qr.show = Some(window.clone());
    let states: States = Arc::default();
    let seen = states.clone();
    tokio::spawn(async move {
        while let Some((event, payload)) = shower_events.recv().await {
            if event == "pair-qr-state" {
                let state = payload["state"].as_str().unwrap_or_default().to_string();
                let code = payload["error_code"].as_str().map(str::to_string);
                seen.lock().unwrap().push((state, code));
            }
        }
    });
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = shower.clone();
    tokio::spawn(async move {
        while let Ok((stream, peer)) = listener.accept().await {
            tokio::spawn(super::super::link::run(
                server.clone(),
                stream,
                peer,
                1,
                false,
            ));
        }
    });
    joiner
        .hub()
        .run
        .as_mut()
        .unwrap()
        .mains
        .insert("Laptop".into(), vec![addr]);
    Typed {
        shower,
        joiner,
        window,
        states,
        _dir: dir,
    }
}

fn failure_of(result: kopek_base::Result<()>) -> &'static str {
    result.expect_err("the pairing must be refused").code()
}

async fn pairs_with_the_right_code(password: Option<&str>) {
    let pair = typed(password).await;
    join(pair.joiner.clone(), CODE).await.unwrap();
    until("both links live", || {
        live(&pair.shower) && live(&pair.joiner)
    })
    .await;
    assert_eq!(trusts(&pair.shower), 1);
    assert_eq!(trusts(&pair.joiner), 1);
    assert_eq!(
        pair.window.lock().unwrap().admit(Instant::now()),
        Err(WindowClosed::Spent)
    );
    until("the show screen heard it", || {
        pair.states.lock().unwrap().len() == 2
    })
    .await;
    let states: Vec<String> = pair
        .states
        .lock()
        .unwrap()
        .iter()
        .map(|(state, _)| state.clone())
        .collect();
    assert_eq!(states, ["peer-connected", "done"]);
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

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_the_right_code_pairs_a_vault_with_a_password() {
    pairs_with_the_right_code(Some("pw")).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_the_right_code_pairs_a_vault_without_a_password() {
    pairs_with_the_right_code(None).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_a_wrong_code_is_refused_counted_and_trusts_nothing() {
    let pair = typed(Some("pw")).await;
    let result = join(pair.joiner.clone(), "654321").await;
    assert_eq!(failure_of(result), "SYNC_BAD_CODE");
    assert_eq!(pair.window.lock().unwrap().attempts_left(), 2);
    assert!(pair.window.lock().unwrap().admit(Instant::now()).is_ok());
    assert_eq!(trusts(&pair.shower), 0);
    assert_eq!(trusts(&pair.joiner), 0);
    until("the show screen heard it", || {
        pair.states.lock().unwrap().len() == 2
    })
    .await;
    let states = pair.states.lock().unwrap().clone();
    assert_eq!(
        states,
        [
            ("peer-connected".to_string(), None),
            ("failed".to_string(), Some("SYNC_BAD_CODE".to_string()))
        ]
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_three_wrong_codes_close_the_window_for_the_right_one() {
    let pair = typed(None).await;
    for _ in 0..3 {
        assert_eq!(
            failure_of(join(pair.joiner.clone(), "654321").await),
            "SYNC_BAD_CODE"
        );
    }
    assert_eq!(
        pair.window.lock().unwrap().admit(Instant::now()),
        Err(WindowClosed::TooManyAttempts)
    );
    let result = join(pair.joiner.clone(), CODE).await;
    assert_eq!(failure_of(result), PeerSyncFailure::QrExpired.code());
    assert_eq!(trusts(&pair.shower), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_a_device_that_shows_no_code_costs_nothing_and_is_not_paired() {
    let pair = typed(None).await;
    pair.shower.hub().qr.show = None;
    let result = join(pair.joiner.clone(), CODE).await;
    assert_eq!(failure_of(result), "SYNC_QR_EXPIRED");
    assert_eq!(pair.window.lock().unwrap().attempts_left(), 3);
    assert_eq!(trusts(&pair.shower), 0);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_nothing_found_nearby_is_unreachable_and_not_six_digits_is_refused() {
    let pair = typed(None).await;
    pair.joiner.hub().run.as_mut().unwrap().mains.clear();
    assert_eq!(
        failure_of(join(pair.joiner.clone(), CODE).await),
        "SYNC_QR_UNREACHABLE"
    );
    assert_eq!(
        failure_of(join(pair.joiner.clone(), "12345").await),
        "SYNC_BAD_CODE"
    );
}

/// A device that knows no code: it answers the joiner as a shower would, with
/// its own SPAKE2 password, a made-up confirmation and a pairing accepted early.
async fn fake_shower(joiner: &TestHost) -> std::net::SocketAddr {
    use kopek_sync::protocol::{Hello, Message};
    use kopek_sync::transfer::{CodeAttempt, CodeContext};

    let vault_id = joiner.with_vault(|vault| Ok(vault.doc.id.clone())).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let (stream, _) = listener.accept().await.unwrap();
        let key = DeviceKey::generate().unwrap();
        let mut raw = RawLink::handshake(stream, &key, false).await;
        let hello = Hello::first(
            kopek_sync::protocol::PROTOCOL_VERSION,
            kopek_model::VAULT_FORMAT_VERSION,
            raw.channel.proof(&vault_id),
            String::new(),
            Vec::new(),
        );
        raw.send(&Message::Hello(hello)).await;
        let _ = raw.next().await;
        let mut identity = raw_identity("fake", "Fake");
        identity.main = true;
        identity.needs_pairing = true;
        raw.send(&Message::Identity(identity)).await;
        let _ = raw.next().await;
        raw.send(&Message::Pairing { accept: true }).await;
        let Some(Message::CodePake(theirs)) = raw.next().await else {
            return;
        };
        let attempt = CodeAttempt::start_in("000000", CodeContext::SyncPairing);
        raw.send(&Message::CodePake(attempt.message().to_vec()))
            .await;
        let _ = attempt.finish(&theirs, raw.channel.handshake_hash());
        let _ = raw.next().await;
        raw.send(&Message::CodeConfirm(vec![9; 32])).await;
        raw.send(&Message::Pairing { accept: true }).await;
        let _ = raw.next().await;
    });
    addr
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn typed_a_fake_shower_that_does_not_know_the_code_is_never_trusted() {
    let pair = typed(Some("pw")).await;
    let addr = fake_shower(&pair.joiner).await;
    pair.joiner
        .hub()
        .run
        .as_mut()
        .unwrap()
        .mains
        .insert("Laptop".into(), vec![addr]);
    let result = join(pair.joiner.clone(), CODE).await;
    assert_eq!(failure_of(result), "SYNC_BAD_CODE");
    assert_eq!(trusts(&pair.joiner), 0);
    assert_eq!(pair.window.lock().unwrap().attempts_left(), 3);
}
