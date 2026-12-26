//! What the `pair_qr_*` commands do (ADR 01 of the qr-pairing task): show a
//! one-time code, read one, and dial the device it names. The window and
//! the scan live in `qr_pairing` and `handover`; the payload text is built
//! here, drawn by `qr_render` and dropped: the screens only get the picture,
//! the typed code and the short key.

use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use kopek_base::error::{Error, PeerSyncFailure, Result};
use kopek_sync::pairing_qr::{QrError, QrPayload, QrPurpose, QrSecret, QrWindow, fingerprint16};
use kopek_sync::session::hex;
use kopek_sync::stamp::now_ms;
use kopek_sync::transfer::{RECEIVE_WINDOW_SECS, new_code};
use kopek_usecases::ipc_contract::{PairQrConnectInput, PairQrPurpose, PairQrView, PairTarget};
use tauri::AppHandle;
use tokio::net::TcpStream;

use super::host::Host;
use super::qr_pairing::{Pending, QrScan, Shown};
use super::qr_render::svg_of;
use super::{handover, link};

const DIAL_TIMEOUT: Duration = Duration::from_secs(5);

fn qr_purpose(purpose: PairQrPurpose) -> QrPurpose {
    match purpose {
        PairQrPurpose::Transfer => QrPurpose::Transfer,
        PairQrPurpose::Sync => QrPurpose::Sync,
    }
}

fn contract_purpose(purpose: QrPurpose) -> PairQrPurpose {
    match purpose {
        QrPurpose::Transfer => PairQrPurpose::Transfer,
        QrPurpose::Sync => PairQrPurpose::Sync,
    }
}

/// What a refused scan is told as: nothing of the text goes into the error.
fn refusal(err: QrError) -> Error {
    Error::PeerSync(match err {
        QrError::Invalid => PeerSyncFailure::QrInvalid,
        QrError::Version => PeerSyncFailure::QrVersion,
    })
}

/// The first 4 bytes of a key as `ab12 cd34`.
pub(crate) fn short_key(fingerprint: &[u8; 16]) -> String {
    let text = hex(fingerprint);
    format!("{} {}", &text[..4], &text[4..8])
}

/// Where another device on the local network may dial this one.
fn hints_for(port: u16) -> Vec<SocketAddr> {
    super::discovery::local_address()
        .map(|ip| vec![SocketAddr::new(ip, port)])
        .unwrap_or_default()
}

/// What a window says to the device that reads its picture.
pub(crate) fn payload_of(
    purpose: QrPurpose,
    public_hex: &str,
    window: &QrWindow,
    port: u16,
) -> QrPayload {
    QrPayload {
        purpose,
        fingerprint: fingerprint16(public_hex),
        secret: QrSecret::from_bytes(*window.secret().as_bytes()),
        hints: hints_for(port),
    }
}

/// The picture of a window: the payload text exists only inside this call.
fn picture(
    purpose: QrPurpose,
    public_hex: &str,
    window: &QrWindow,
    port: u16,
) -> Result<(String, [u8; 16])> {
    let payload = payload_of(purpose, public_hex, window, port);
    Ok((svg_of(&payload.render())?, payload.fingerprint))
}

fn expires_in_window() -> i64 {
    i64::try_from(now_ms()).unwrap_or(i64::MAX)
        + i64::try_from(RECEIVE_WINDOW_SECS * 1000).unwrap_or(0)
}

// -- showing ---------------------------------------------------------------------

/// Show a code that pairs two devices holding the same vault. A second screen
/// asking while the window is open gets the same code, so no picture on any
/// screen is ever out of date.
pub(crate) fn start_sync<H: Host>(app: &H) -> Result<PairQrView> {
    let port = app
        .hub()
        .run
        .as_ref()
        .map(|run| run.port)
        .ok_or_else(|| Error::InvalidInput("sync is off".into()))?;
    let key = app.device_key()?;
    let public_hex = key.public_hex();
    let mut hub = app.hub();
    if let Some(window) = hub.qr.show.clone()
        && let Ok(mut window) = window.lock()
        && window.admit(Instant::now()).is_ok()
    {
        let (payload_svg, fingerprint) = picture(QrPurpose::Sync, &public_hex, &window, port)?;
        let code = window.code().map(str::to_string);
        hub.qr.shown.screens += 1;
        return Ok(view_of(
            app,
            payload_svg,
            fingerprint,
            hub.qr.shown.expires_at_ms,
            code,
        ));
    }
    let window = QrWindow::open(QrSecret::generate(), Instant::now()).with_code(new_code());
    let code = window.code().map(str::to_string);
    let (payload_svg, fingerprint) = picture(QrPurpose::Sync, &public_hex, &window, port)?;
    let expires_at_ms = expires_in_window();
    cancel_window(hub.qr.show.replace(Arc::new(Mutex::new(window))));
    hub.qr.shown = Shown {
        screens: 1,
        expires_at_ms,
    };
    Ok(view_of(app, payload_svg, fingerprint, expires_at_ms, code))
}

fn view_of<H: Host>(
    app: &H,
    payload_svg: String,
    fingerprint: [u8; 16],
    expires_at_ms: i64,
    code: Option<String>,
) -> PairQrView {
    PairQrView {
        payload_svg,
        name: super::device_name(&app.settings()),
        short_key: short_key(&fingerprint),
        expires_at_ms,
        code,
    }
}

/// Show the code that hands the vault to this device (opens the receive window).
async fn start_transfer(app: &AppHandle) -> Result<PairQrView> {
    handover::receive_start(app).await?;
    let show = handover::qr_show(app).ok_or(Error::PeerSync(PeerSyncFailure::QrExpired))?;
    let (key, _) = super::keystore::device_key(app)?;
    let window = show
        .window
        .lock()
        .map_err(|_| Error::PeerSync(PeerSyncFailure::QrExpired))?;
    let (payload_svg, fingerprint) =
        picture(QrPurpose::Transfer, &key.public_hex(), &window, show.port)?;
    Ok(PairQrView {
        payload_svg,
        name: show.name.clone(),
        short_key: short_key(&fingerprint),
        expires_at_ms: show.expires_ms,
        code: Some(show.code.clone()),
    })
}

pub(crate) async fn start(app: &AppHandle, purpose: PairQrPurpose) -> Result<PairQrView> {
    match purpose {
        PairQrPurpose::Transfer => start_transfer(app).await,
        PairQrPurpose::Sync => start_sync(app),
    }
}

fn cancel_window(window: Option<Arc<Mutex<QrWindow>>>) {
    if let Some(window) = window
        && let Ok(mut window) = window.lock()
    {
        window.cancel();
    }
}

/// The screen closed or "Cancel": the window of that flow dies, a scan of it is forgotten.
pub(crate) fn cancel<H: Host>(app: &H, purpose: PairQrPurpose) {
    let mut hub = app.hub();
    if purpose == PairQrPurpose::Sync {
        hub.qr.shown.screens = hub.qr.shown.screens.saturating_sub(1);
        if hub.qr.shown.screens == 0 {
            cancel_window(hub.qr.show.take());
            hub.qr.scan = None;
        }
    }
    let flow = qr_purpose(purpose);
    hub.qr.pending.take_if(|pending| pending.purpose == flow);
}

pub(crate) fn cancel_all(app: &AppHandle, purpose: PairQrPurpose) {
    cancel(app, purpose);
    if purpose == PairQrPurpose::Transfer {
        handover::receive_stop(app);
    }
}

// -- scanning --------------------------------------------------------------------

/// Read a scanned string for the flow of the screen. Nothing connects; the
/// secret stays here until "Continue".
pub(crate) fn scan(app: &AppHandle, text: &str, expected: PairQrPurpose) -> Result<PairTarget> {
    let payload = QrPayload::parse_for(text, qr_purpose(expected)).map_err(refusal)?;
    let QrPayload {
        purpose,
        fingerprint,
        secret,
        hints,
    } = payload;
    let name = match purpose {
        QrPurpose::Transfer => {
            handover::nearby_by_key(app, &fingerprint).map(|(name, _addrs)| name)
        }
        QrPurpose::Sync => None,
    };
    let token = uuid::Uuid::new_v4().to_string();
    super::hub(app).qr.pending = Some(Pending {
        token: token.clone(),
        purpose,
        scan: QrScan {
            fingerprint,
            secret,
        },
        hints,
    });
    Ok(PairTarget {
        token,
        name,
        short_key: short_key(&fingerprint),
        purpose: contract_purpose(purpose),
    })
}

// -- connecting --------------------------------------------------------------------

/// Hand out the scan the token names (and only that one).
fn take_pending<H: Host>(app: &H, token: &str) -> Result<Pending> {
    app.hub()
        .qr
        .pending
        .take_if(|pending| pending.token == token)
        .ok_or_else(|| Error::NotFound("scanned code".into()))
}

fn pending_purpose<H: Host>(app: &H, token: &str) -> Result<QrPurpose> {
    app.hub()
        .qr
        .pending
        .as_ref()
        .filter(|pending| pending.token == token)
        .map(|pending| pending.purpose)
        .ok_or_else(|| Error::NotFound("scanned code".into()))
}

/// The scan `token` names is for a vault transfer (only that spends a confirmation).
pub(crate) fn is_transfer<H: Host>(app: &H, token: &str) -> bool {
    matches!(pending_purpose(app, token), Ok(QrPurpose::Transfer))
}

/// "Continue" on the confirmation: hand the vault over, or dial to pair. A
/// wrong password leaves the scan for another try.
pub(crate) fn connect(
    app: &AppHandle,
    input: &PairQrConnectInput,
    presence: Option<&handover::Presence>,
) -> Result<()> {
    match pending_purpose(app, &input.token)? {
        QrPurpose::Transfer => {
            let presence = presence.ok_or_else(|| Error::InvalidInput("no password".into()))?;
            handover::send_scanned(app, presence, || take_pending(app, &input.token)).map(|_| ())
        }
        QrPurpose::Sync => {
            let dialing = begin_dial(app, &input.token)?;
            let app = app.clone();
            tauri::async_runtime::spawn(async move { dial(app, dialing).await });
            Ok(())
        }
    }
}

/// A dial of a scanned sync code, ready to run.
pub(crate) struct Dialing {
    hints: Vec<SocketAddr>,
    fingerprint: [u8; 16],
    generation: u64,
}

/// Put the scan the token names where the connection that names its key finds
/// it. One dial at a time: a second "Continue" is refused and keeps its scan.
pub(crate) fn begin_dial<H: Host>(app: &H, token: &str) -> Result<Dialing> {
    let mut hub = app.hub();
    let generation = hub
        .run
        .as_ref()
        .map(|run| run.generation)
        .ok_or_else(|| Error::InvalidInput("sync is off".into()))?;
    if hub.qr.scan.is_some() {
        return Err(Error::InvalidInput("a scanned code is being used".into()));
    }
    let Pending { scan, hints, .. } = hub
        .qr
        .pending
        .take_if(|pending| pending.token == token)
        .ok_or_else(|| Error::NotFound("scanned code".into()))?;
    let fingerprint = scan.fingerprint;
    hub.qr.scan = Some(scan);
    hub.qr.reported = false;
    Ok(Dialing {
        hints,
        fingerprint,
        generation,
    })
}

/// Dial the hints of a scanned sync code. Every connection is pinned to the
/// key the code names (checked before a word is said), the scan is always
/// taken back at the end. What the session did not say itself is told here:
/// no address answered (`SYNC_QR_UNREACHABLE`), or the other side closed
/// without pairing (`SYNC_QR_ROLE`).
pub(crate) async fn dial<H: Host>(app: H, dialing: Dialing) {
    let Dialing {
        hints,
        fingerprint,
        generation,
    } = dialing;
    let mut reached = false;
    for addr in hints {
        let Ok(Ok(stream)) = tokio::time::timeout(DIAL_TIMEOUT, TcpStream::connect(addr)).await
        else {
            continue;
        };
        reached = true;
        link::run_pinned(
            app.clone(),
            stream,
            addr,
            generation,
            true,
            Some(fingerprint),
            None,
        )
        .await;
        if app.hub().qr.scan.is_none() {
            return;
        }
        if app.hub().qr.reported {
            break;
        }
    }
    let (left, reported) = {
        let mut hub = app.hub();
        (hub.qr.scan.take(), std::mem::take(&mut hub.qr.reported))
    };
    if left.is_none() || reported {
        return;
    }
    let failure = if reached {
        PeerSyncFailure::QrRole
    } else {
        PeerSyncFailure::QrUnreachable
    };
    super::emit_error(&app, &Error::PeerSync(failure), None);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_short_key_is_two_groups_of_four_digits() {
        let mut fingerprint = [0u8; 16];
        fingerprint[..4].copy_from_slice(&[0xab, 0x12, 0xcd, 0x34]);
        assert_eq!(short_key(&fingerprint), "ab12 cd34");
    }

    #[test]
    fn a_refused_scan_is_told_by_code_and_quotes_nothing() {
        let invalid = refusal(QrError::Invalid);
        assert_eq!(invalid.code(), "SYNC_QR_INVALID");
        assert_eq!(refusal(QrError::Version).code(), "SYNC_QR_VERSION");
        assert!(!invalid.to_string().contains("kopek-pair"));
    }

    #[test]
    fn the_flows_map_both_ways() {
        for purpose in [QrPurpose::Transfer, QrPurpose::Sync] {
            let shown = contract_purpose(purpose);
            assert_eq!(
                matches!(shown, PairQrPurpose::Transfer),
                purpose == QrPurpose::Transfer
            );
        }
    }
}
