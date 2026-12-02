//! Handing the vault to a new device, the app side (docs/sync.md, "Vault transfer"):
//! the receiving device announces itself by its friendly name
//! for five minutes, the sending one lists such devices, and the sessions in
//! `transfer` do the rest. The received file goes to the app's vault folder;
//! once it is unlocked there, the sending device is trusted for sync.

use crate::ipc::events::{AppEvent, TransferReceive, TransferSend};
use std::collections::BTreeMap;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use kopek_base::error::{Error, PeerSyncFailure, Result};
use kopek_sync::stamp::now_ms;
use kopek_sync::transfer::{
    CODE_ATTEMPTS, Offer, RECEIVE_WINDOW_SECS, TRANSFER_PROTOCOL, is_code, new_code,
    safe_file_name, sha256,
};
use kopek_usecases::ipc_contract::{
    TransferNearby, TransferPhase, TransferReceiveView, TransferSendInput, TransferSendView,
};
use mdns_sd::{ServiceDaemon, ServiceEvent, ServiceInfo};
use tauri::{AppHandle, Manager};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;

use super::qr_pairing::QrScan;
use super::transfer::{Credential, Incoming, Me, Outgoing, fingerprint_of, receive, send};
use crate::commands::AppState;
pub(crate) use crate::commands::security::biometric::Presence;
use kopek_sync::pairing_qr::{QrSecret, QrWindow};

pub const RECEIVE_SERVICE: &str = "_mwt-recv._tcp.local.";
/// The port a receiving device listens on, so a firewall rule can name it.
pub const RECEIVE_PORT: u16 = 53319;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

struct Receiving {
    generation: u64,
    view: TransferReceiveView,
    /// "Accept / Decline" for the request on screen.
    decide: Option<mpsc::UnboundedSender<bool>>,
    busy: bool,
    stop: tokio::sync::watch::Sender<bool>,
    daemon: Option<ServiceDaemon>,
    /// The shown QR and the attempts left, shared by every request of this window.
    window: Arc<Mutex<QrWindow>>,
    /// The six digits of this window: shown next to the QR, asked of the
    /// sender when it did not scan.
    code: String,
    port: u16,
}

/// What the QR of the receive window is made of (never leaves Rust as text).
pub(crate) struct QrShow {
    pub window: Arc<Mutex<QrWindow>>,
    pub code: String,
    pub port: u16,
    pub expires_ms: i64,
    pub name: String,
}

struct Sending {
    generation: u64,
    view: TransferSendView,
    codes: Option<mpsc::UnboundedSender<String>>,
    task: Option<tauri::async_runtime::JoinHandle<()>>,
}

struct Seen {
    view: TransferNearby,
    addrs: Vec<SocketAddr>,
    fingerprint: String,
}

#[derive(Default)]
struct State {
    generation: u64,
    receiving: Option<Receiving>,
    sending: Option<Sending>,
    browsing: Option<ServiceDaemon>,
    nearby: BTreeMap<String, Seen>,
}

/// Managed state: `app.manage(Handover::default())`.
#[derive(Default)]
pub struct Handover {
    inner: Mutex<State>,
}

fn state(app: &AppHandle) -> MutexGuard<'_, State> {
    let handover = app.state::<Handover>().inner();
    match handover.inner.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

fn network(err: impl std::fmt::Display) -> Error {
    Error::Network(err.to_string())
}

fn me(app: &AppHandle) -> Me {
    crate::commands::app_settings::ensure_device_name(app);
    let settings = crate::commands::app_settings::current_settings(app);
    Me {
        device_name: super::device_name(&settings),
        device_id: settings.device_id,
    }
}

fn kind() -> &'static str {
    if cfg!(any(target_os = "android", target_os = "ios")) {
        "mobile"
    } else {
        "desktop"
    }
}

/// Whether `generation` is still the receive session on screen. A session the
/// user closed (or replaced) must not save a file that finishes afterwards.
fn is_current(state: &State, generation: u64) -> bool {
    state
        .receiving
        .as_ref()
        .is_some_and(|receiving| receiving.generation == generation)
}

/// A window that ended (time, attempts, cancelled) with no request on its
/// way, or a session that finished: starting again opens a new one.
fn is_stale(receiving: &Receiving) -> bool {
    let finished = matches!(
        receiving.view.phase,
        TransferPhase::Failed | TransferPhase::Done
    );
    let closed = receiving.window.lock().map_or(true, |mut window| {
        window.admit(std::time::Instant::now()).is_err()
    });
    finished || (closed && !receiving.busy)
}

/// The receive window (`expires_ms`, wall clock) is over at `now_ms`.
fn window_expired(expires_ms: i64, now: i64) -> bool {
    now >= expires_ms
}

fn multicast(app: &AppHandle, on: bool) {
    super::multicast_lock::hold(app, on);
}

/// Whoever holds a daemon holds one share of the multicast lock: it goes with
/// the daemon, once.
fn give_back(app: &AppHandle, daemon: Option<ServiceDaemon>) {
    if let Some(daemon) = daemon {
        let _ = daemon.shutdown();
        multicast(app, false);
    }
}

// -- receiving -----------------------------------------------------------------

pub fn receive_view(app: &AppHandle) -> TransferReceiveView {
    state(app)
        .receiving
        .as_ref()
        .map(|receiving| receiving.view.clone())
        .unwrap_or_default()
}

fn emit_receive(app: &AppHandle) {
    let _ = TransferReceive::emit(app, &receive_view(app));
}

fn update_receive(app: &AppHandle, generation: u64, edit: impl FnOnce(&mut TransferReceiveView)) {
    {
        let mut state = state(app);
        let Some(receiving) = state
            .receiving
            .as_mut()
            .filter(|receiving| receiving.generation == generation)
        else {
            return;
        };
        edit(&mut receiving.view);
    }
    emit_receive(app);
}

async fn listen() -> Result<TcpListener> {
    if let Ok(listener) = TcpListener::bind(("0.0.0.0", RECEIVE_PORT)).await {
        return Ok(listener);
    }
    Ok(super::ports::listen_in_range(RECEIVE_PORT)?)
}

/// "Receive a vault": be visible nearby for five minutes.
pub async fn receive_start(app: &AppHandle) -> Result<TransferReceiveView> {
    let stale = match state(app).receiving.as_ref() {
        Some(receiving) if !is_stale(receiving) => return Ok(receive_view(app)),
        Some(_) => true,
        None => false,
    };
    // A window that ended is never shown again: a new start opens a new one.
    if stale {
        receive_stop(app);
    }
    let me = me(app);
    let (key, _) = super::keystore::device_key(app)?;
    let listener = listen().await?;
    let port = listener.local_addr()?.port();
    let daemon = ServiceDaemon::new().map_err(network)?;
    let instance = kopek_sync::session::hex(&rand::random::<[u8; 6]>());
    let fingerprint = fingerprint_of(&key.public_hex());
    let props = [
        ("n", me.device_name.as_str()),
        ("k", kind()),
        ("f", fingerprint.as_str()),
        ("v", "1"),
    ];
    let info = ServiceInfo::new(
        RECEIVE_SERVICE,
        &instance,
        &format!("{instance}.local."),
        "",
        port,
        &props[..],
    )
    .map_err(network)?
    .enable_addr_auto();
    daemon.register(info).map_err(network)?;
    multicast(app, true);

    let expires_ms = i64::try_from(now_ms()).unwrap_or(i64::MAX)
        + i64::try_from(RECEIVE_WINDOW_SECS * 1000).unwrap_or(0);
    let window = Arc::new(Mutex::new(QrWindow::open(
        QrSecret::generate(),
        std::time::Instant::now(),
    )));
    let code = new_code();
    let (stop, mut stopped) = tokio::sync::watch::channel(false);
    let (generation, replaced) = {
        let mut state = state(app);
        state.generation += 1;
        let generation = state.generation;
        let replaced = state.receiving.replace(Receiving {
            generation,
            view: TransferReceiveView {
                phase: TransferPhase::Waiting,
                device_name: me.device_name.clone(),
                expires_ms: Some(expires_ms),
                ..Default::default()
            },
            decide: None,
            busy: false,
            stop,
            daemon: Some(daemon),
            window: window.clone(),
            code: code.clone(),
            port,
        });
        (generation, replaced.and_then(|old| old.daemon))
    };
    // Two starts at once: the one that lost gives its share of the lock back.
    give_back(app, replaced);

    // Requests, one at a time.
    let accept_app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::select! {
                _ = stopped.changed() => break,
                accepted = listener.accept() => {
                    let Ok((stream, addr)) = accepted else {
                        // Out of descriptors, say: do not spin.
                        tokio::time::sleep(Duration::from_millis(100)).await;
                        continue;
                    };
                    if super::blocked(&accept_app, addr.ip()) {
                        continue;
                    }
                    let free = {
                        let mut state = state(&accept_app);
                        match state.receiving.as_mut().filter(|receiving| receiving.generation == generation) {
                            Some(receiving) if !receiving.busy => {
                                receiving.busy = true;
                                true
                            }
                            _ => false,
                        }
                    };
                    if free {
                        let app = accept_app.clone();
                        let key = key.clone();
                        let me = me.clone();
                        let window = window.clone();
                        let code = code.clone();
                        tauri::async_runtime::spawn(async move {
                            serve(&app, generation, stream, addr, &key, &me, (&window, &code)).await;
                        });
                    }
                }
            }
        }
    });

    // The window closes after five minutes unless a file is on its way.
    let timer_app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(RECEIVE_WINDOW_SECS)).await;
        let expired = state(&timer_app)
            .receiving
            .as_ref()
            .filter(|receiving| receiving.generation == generation)
            .is_some_and(|receiving| {
                !matches!(
                    receiving.view.phase,
                    TransferPhase::Transferring | TransferPhase::Done
                )
            });
        if expired {
            close_receive(&timer_app, generation);
            update_receive(&timer_app, generation, |view| {
                view.phase = TransferPhase::Failed;
                view.error = Some(
                    Error::PeerSync(PeerSyncFailure::TransferExpired)
                        .code()
                        .into(),
                );
            });
        }
    });
    emit_receive(app);
    Ok(receive_view(app))
}

/// The open receive window as a QR is made from it; `None` when no window is open.
pub(crate) fn qr_show(app: &AppHandle) -> Option<QrShow> {
    let state = state(app);
    let receiving = state.receiving.as_ref()?;
    Some(QrShow {
        window: receiving.window.clone(),
        code: receiving.code.clone(),
        port: receiving.port,
        expires_ms: receiving.view.expires_ms.unwrap_or_default(),
        name: receiving.view.device_name.clone(),
    })
}

/// Stop being visible; the view stays until [`receive_stop`].
fn close_receive(app: &AppHandle, generation: u64) {
    let daemon = {
        let mut state = state(app);
        let Some(receiving) = state
            .receiving
            .as_mut()
            .filter(|receiving| receiving.generation == generation)
        else {
            return;
        };
        let _ = receiving.stop.send(true);
        if let Ok(mut window) = receiving.window.lock() {
            window.cancel();
        }
        receiving.decide = None;
        receiving.daemon.take()
    };
    give_back(app, daemon);
}

/// The receiving screen closed.
pub fn receive_stop(app: &AppHandle) {
    let generation = state(app)
        .receiving
        .as_ref()
        .map(|receiving| receiving.generation);
    if let Some(generation) = generation {
        close_receive(app, generation);
    }
    state(app).receiving = None;
    emit_receive(app);
}

/// "Accept" / "Decline".
pub fn receive_decide(app: &AppHandle, accept: bool) -> Result<()> {
    let sender = state(app)
        .receiving
        .as_ref()
        .and_then(|receiving| receiving.decide.clone())
        .ok_or_else(|| Error::NotFound("transfer request".into()))?;
    sender
        .send(accept)
        .map_err(|_| Error::NotFound("transfer request".into()))
}

async fn serve(
    app: &AppHandle,
    generation: u64,
    stream: TcpStream,
    addr: SocketAddr,
    key: &kopek_sync::session::DeviceKey,
    me: &Me,
    (window, code): (&Mutex<QrWindow>, &str),
) {
    let (decide, mut decisions) = mpsc::unbounded_channel();
    if let Some(receiving) = state(app).receiving.as_mut() {
        receiving.decide = Some(decide);
    }
    let reporter = app.clone();
    let result = receive(
        stream,
        key,
        me,
        &mut decisions,
        window,
        code,
        move |event| {
            update_receive(&reporter, generation, |view| match event {
                Incoming::Request { sender_name } => {
                    view.phase = TransferPhase::Request;
                    view.sender_name = Some(sender_name);
                    view.error = None;
                }
                Incoming::Code(code) => {
                    view.phase = TransferPhase::Code;
                    view.code = Some(code);
                }
                Incoming::WrongCode { .. } => {
                    view.error = Some(Error::PeerSync(PeerSyncFailure::BadCode).code().into());
                }
                Incoming::Progress { done, total } => {
                    view.phase = TransferPhase::Transferring;
                    view.code = None;
                    view.error = None;
                    view.done_bytes = done;
                    view.total_bytes = total;
                }
            });
        },
    )
    .await;
    // The screen was closed while the file was on its way: nothing is saved.
    if result.is_ok() && !is_current(&state(app), generation) {
        return;
    }
    match result.and_then(|received| save(app, received)) {
        Ok(path) => {
            close_receive(app, generation);
            update_receive(app, generation, |view| {
                view.phase = TransferPhase::Done;
                view.saved_path = Some(path.display().to_string());
            });
        }
        Err(err) => {
            if super::transfer::counts_against_address(&err) {
                super::note_failure(app, addr.ip());
            }
            // Declined, a wrong code three times, a broken connection: the
            // request is gone, this device stays visible until the window ends.
            let closed = super::transfer::window_failure(window);
            let mut expired = closed.is_some();
            if let Some(receiving) = state(app)
                .receiving
                .as_mut()
                .filter(|receiving| receiving.generation == generation)
            {
                receiving.busy = false;
                receiving.decide = None;
                expired |= receiving.view.expires_ms.is_some_and(|end| {
                    window_expired(end, i64::try_from(now_ms()).unwrap_or(i64::MAX))
                });
            }
            // The window ended while the file was on its way (the timer skips
            // those), or its attempts ran out or it was spent: close it now
            // instead of announcing a window that takes no one.
            if expired {
                close_receive(app, generation);
            }
            update_receive(app, generation, |view| {
                if expired {
                    view.phase = TransferPhase::Failed;
                } else if view.phase != TransferPhase::Failed {
                    view.phase = TransferPhase::Waiting;
                }
                view.sender_name = None;
                view.code = None;
                view.done_bytes = 0;
                view.total_bytes = 0;
                view.error = Some(
                    match closed {
                        Some(reason) => reason,
                        None if expired => Error::PeerSync(PeerSyncFailure::TransferExpired),
                        None => err,
                    }
                    .code()
                    .into(),
                );
            });
        }
    }
}

/// Keep the received vault in the app's vault folder, under its own name
/// (a free one when taken), and remember whom to trust once it is unlocked.
fn save(app: &AppHandle, received: super::transfer::Received) -> Result<PathBuf> {
    let name = safe_file_name(&received.offer.file_name);
    let first = crate::platform_fs::resolve_new_vault(app, &name)?;
    let stem = first
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_else(|| "vault".into());
    let mut path = first.clone();
    let mut index = 2;
    while path.exists() {
        path = first.with_file_name(format!("{stem} ({index}).wallet"));
        index += 1;
    }
    kopek_usecases::vault_io::local::atomic_write(&path, &received.bytes)?;
    crate::commands::vault_recents::add_recent(app, &path.to_string_lossy());
    // The new device syncs with the one it came from.
    let dir = crate::commands::app_settings::config_dir(app);
    let mut settings = kopek_usecases::appconfig::load_settings(&dir);
    if !settings.sync.enabled {
        settings.sync.enabled = true;
        crate::commands::app_settings::save(&dir, &settings).ok();
    }
    // Written down, not held in memory: the process may be killed before the
    // first unlock (Android).
    let mut settings = kopek_usecases::appconfig::load_settings(&dir);
    super::pending::remember(
        &mut settings,
        &path,
        &received.offer.device_id,
        &received.offer.device_name,
        &received.sender_key,
        now_ms(),
    );
    crate::commands::app_settings::save(&dir, &settings)?;
    Ok(path)
}

/// After an unlock: the vault that just arrived trusts the device it came from.
pub fn trust_sender(app: &AppHandle) {
    let dir = crate::commands::app_settings::config_dir(app);
    let app_state = app.state::<AppState>();
    let Ok(mut guard) = app_state.vault.lock() else {
        return;
    };
    let Some(vault) = guard.as_mut() else {
        return;
    };
    let mut settings = kopek_usecases::appconfig::load_settings(&dir);
    let waiting = settings.pending_trusts.len();
    let mine = super::pending::take(&mut settings, &vault.path, now_ms());
    for pending in &mine {
        super::pending::apply(vault, pending).ok();
    }
    // Entries of other files stay; consumed and expired ones go.
    if settings.pending_trusts.len() != waiting {
        crate::commands::app_settings::save(&dir, &settings).ok();
    }
}

// -- sending -------------------------------------------------------------------

fn nearby_list(state: &State) -> Vec<TransferNearby> {
    state
        .nearby
        .values()
        .map(|seen| seen.view.clone())
        .collect()
}

fn emit_nearby(app: &AppHandle) {
    let list = nearby_list(&state(app));
    let _ = crate::ipc::events::TransferNearby::emit(app, &list);
}

/// "Send to a new device" opened: look for receiving devices.
pub fn browse_start(app: &AppHandle) -> Result<Vec<TransferNearby>> {
    if state(app).browsing.is_some() {
        return Ok(nearby_list(&state(app)));
    }
    let daemon = ServiceDaemon::new().map_err(network)?;
    let events = daemon.browse(RECEIVE_SERVICE).map_err(network)?;
    multicast(app, true);
    let replaced = {
        let mut state = state(app);
        state.nearby.clear();
        state.browsing.replace(daemon)
    };
    give_back(app, replaced);
    let app = app.clone();
    std::thread::spawn(move || {
        while let Ok(event) = events.recv() {
            match event {
                ServiceEvent::ServiceResolved(info) => {
                    let text = |name: &str| {
                        info.get_property_val_str(name)
                            .unwrap_or_default()
                            .to_string()
                    };
                    let mut addrs: Vec<SocketAddr> = info
                        .addresses
                        .iter()
                        .map(|ip| SocketAddr::new(ip.to_ip_addr(), info.port))
                        .collect();
                    addrs.sort_by_key(|addr| !addr.is_ipv4());
                    let id = info.fullname.clone();
                    let seen = Seen {
                        view: TransferNearby {
                            id: id.clone(),
                            name: text("n"),
                            kind: text("k"),
                        },
                        addrs,
                        fingerprint: text("f"),
                    };
                    state(&app).nearby.insert(id, seen);
                }
                ServiceEvent::ServiceRemoved(_, fullname) => {
                    state(&app).nearby.remove(&fullname);
                }
                ServiceEvent::SearchStopped(_) => break,
                _ => continue,
            }
            emit_nearby(&app);
        }
    });
    Ok(Vec::new())
}

pub fn browse_stop(app: &AppHandle) {
    let daemon = {
        let mut state = state(app);
        state.nearby.clear();
        state.browsing.take()
    };
    give_back(app, daemon);
}

pub fn send_view(app: &AppHandle) -> TransferSendView {
    state(app)
        .sending
        .as_ref()
        .map(|sending| sending.view.clone())
        .unwrap_or_default()
}

fn update_send(app: &AppHandle, generation: u64, edit: impl FnOnce(&mut TransferSendView)) {
    {
        let mut state = state(app);
        let Some(sending) = state
            .sending
            .as_mut()
            .filter(|sending| sending.generation == generation)
        else {
            return;
        };
        edit(&mut sending.view);
    }
    let _ = TransferSend::emit(app, &send_view(app));
}

/// The sealed vault file that is about to travel.
struct Prepared {
    bytes: Vec<u8>,
    file_name: String,
    path: PathBuf,
}

/// The password is checked here, before anything leaves; a spent fingerprint
/// confirmation was checked when it was given.
fn prepare(app: &AppHandle, presence: &Presence) -> Result<Prepared> {
    let app_state = app.state::<AppState>();
    let mut guard = app_state
        .vault
        .lock()
        .map_err(|_| Error::Crypto("lock poisoned".into()))?;
    let vault = guard.as_mut().ok_or(Error::RequiresUnlock)?;
    match presence {
        Presence::Password(password) => vault.check_password(password)?,
        // The confirmation was for one vault: not for whatever is open now.
        Presence::Confirmed(spent) if spent.vault_id() == vault.path.to_string_lossy() => {}
        Presence::Confirmed(_) => return Err(Error::RequiresUnlock),
    }
    // The file is what travels: the batched changes go into it first.
    vault.flush_pending()?;
    let bytes = std::fs::read(&vault.path).map_err(|err| Error::Io(err.to_string()))?;
    let file_name = vault
        .path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "vault.wallet".into());
    Ok(Prepared {
        bytes,
        file_name,
        path: vault.path.clone(),
    })
}

/// How the sending device proves the code.
enum Way {
    /// The six digits typed by the user, for the device announced with this fingerprint.
    Typed { fingerprint: String },
    /// A scanned QR.
    Scanned(QrScan),
}

/// The device a send goes to: its name and the addresses to try.
struct Target {
    name: String,
    addrs: Vec<SocketAddr>,
}

/// "Send": `SECRET` when the password is not this vault's.
pub fn send_start(
    app: &AppHandle,
    input: &TransferSendInput,
    presence: &Presence,
) -> Result<TransferSendView> {
    let prepared = prepare(app, presence)?;
    let (target, fingerprint) = {
        let state = state(app);
        let seen = state
            .nearby
            .get(&input.id)
            .ok_or_else(|| Error::NotFound("device".into()))?;
        (
            Target {
                name: seen.view.name.clone(),
                addrs: seen.addrs.clone(),
            },
            seen.fingerprint.clone(),
        )
    };
    launch(app, prepared, target, Way::Typed { fingerprint })
}

/// "Send" to the device a QR named: the hints first, then what discovery
/// saw under that key; the QR secret takes the place of the typed code.
pub(crate) fn send_scanned(
    app: &AppHandle,
    presence: &Presence,
    take_scan: impl FnOnce() -> Result<super::qr_pairing::Pending>,
) -> Result<TransferSendView> {
    let prepared = prepare(app, presence)?;
    let super::qr_pairing::Pending { scan, hints, .. } = take_scan()?;
    let hints = hints.as_slice();
    let seen = nearby_by_key(app, &scan.fingerprint);
    let mut addrs = hints.to_vec();
    let mut name = String::new();
    if let Some((seen_name, seen_addrs)) = seen {
        name = seen_name;
        addrs.extend(seen_addrs.into_iter().filter(|addr| !hints.contains(addr)));
    }
    if addrs.is_empty() {
        return Err(Error::PeerSync(PeerSyncFailure::QrUnreachable));
    }
    launch(app, prepared, Target { name, addrs }, Way::Scanned(scan))
}

/// The receiving device browsing found under the (16-byte) key of a QR.
pub(crate) fn nearby_by_key(
    app: &AppHandle,
    fingerprint: &[u8; 16],
) -> Option<(String, Vec<SocketAddr>)> {
    let announced = kopek_sync::session::hex(&fingerprint[..8]);
    state(app)
        .nearby
        .values()
        .find(|seen| seen.fingerprint == announced)
        .map(|seen| (seen.view.name.clone(), seen.addrs.clone()))
}

fn launch(
    app: &AppHandle,
    prepared: Prepared,
    target: Target,
    way: Way,
) -> Result<TransferSendView> {
    let Prepared {
        bytes: vault,
        file_name,
        path: sent_path,
    } = prepared;
    let Target { name, addrs } = target;
    let me = me(app);
    let offer = Offer {
        protocol: TRANSFER_PROTOCOL,
        device_id: me.device_id.clone(),
        device_name: me.device_name.clone(),
        file_name,
        size: vault.len() as u64,
        sha256: sha256(&vault),
    };
    let (key, _) = super::keystore::device_key(app)?;
    let (codes, mut codes_in) = mpsc::unbounded_channel();
    let typed = matches!(way, Way::Typed { .. });
    let generation = {
        let mut state = state(app);
        if let Some(task) = state.sending.take().and_then(|sending| sending.task) {
            task.abort();
        }
        state.generation += 1;
        let generation = state.generation;
        state.sending = Some(Sending {
            generation,
            view: TransferSendView {
                phase: TransferPhase::Waiting,
                device_name: name,
                attempts_left: CODE_ATTEMPTS,
                ..Default::default()
            },
            codes: Some(codes),
            task: None,
        });
        generation
    };
    let task_app = app.clone();
    let task = tauri::async_runtime::spawn(async move {
        let app = task_app;
        let result = async {
            let mut stream = None;
            for addr in &addrs {
                if let Ok(Ok(connected)) =
                    tokio::time::timeout(CONNECT_TIMEOUT, TcpStream::connect(addr)).await
                {
                    stream = Some(connected);
                    break;
                }
            }
            let stream = stream.ok_or_else(|| {
                if typed {
                    Error::Network("device unreachable".into())
                } else {
                    Error::PeerSync(PeerSyncFailure::QrUnreachable)
                }
            })?;
            let credential = match &way {
                Way::Typed { fingerprint } => Credential::Typed {
                    codes: &mut codes_in,
                    fingerprint,
                },
                Way::Scanned(scan) => Credential::Scanned {
                    secret: &scan.secret,
                    fingerprint: scan.fingerprint,
                },
            };
            let reporter = app.clone();
            send(stream, &key, offer, &vault, credential, move |event| {
                update_send(&reporter, generation, |view| match event {
                    Outgoing::Accepted if typed => view.phase = TransferPhase::Code,
                    Outgoing::Accepted => {}
                    Outgoing::WrongCode { attempts_left } => {
                        view.attempts_left = attempts_left;
                        view.wrong_code = true;
                    }
                    Outgoing::Progress { done, total } => {
                        view.phase = TransferPhase::Transferring;
                        view.wrong_code = false;
                        view.done_bytes = done;
                        view.total_bytes = total;
                    }
                });
            })
            .await
        }
        .await;
        match result.and_then(|delivered| record(&app, &delivered, &sent_path)) {
            Ok(()) => update_send(&app, generation, |view| view.phase = TransferPhase::Done),
            Err(err) => update_send(&app, generation, |view| {
                view.phase = TransferPhase::Failed;
                view.error = Some(err.code().into());
            }),
        }
    });
    if let Some(sending) = state(app).sending.as_mut() {
        sending.task = Some(task);
    }
    Ok(send_view(app))
}

/// The vault went: history, trust and a notice every linked device shows.
/// The file is delivered either way: when the vault was locked or another one
/// is open now, nothing is recorded and that is not a failure.
fn record(app: &AppHandle, delivered: &super::transfer::Delivered, sent_path: &Path) -> Result<()> {
    let ru = crate::scheduler::russian(app);
    let notice = {
        let app_state = app.state::<AppState>();
        let mut guard = app_state
            .vault
            .lock()
            .map_err(|_| Error::Crypto("lock poisoned".into()))?;
        match guard.as_mut() {
            Some(vault) if super::pending::is_sent_vault(&vault.path, sent_path) => {
                super::pending::record_delivery(vault, delivered, ru)?
            }
            _ => return Ok(()),
        }
    };
    crate::scheduler::deliver(app, vec![notice], true);
    Ok(())
}

/// The code typed on this (sending) device.
pub fn send_code(app: &AppHandle, code: &str) -> Result<()> {
    let code = code.trim();
    if !is_code(code) {
        return Err(Error::PeerSync(PeerSyncFailure::BadCode));
    }
    let generation = {
        let state = state(app);
        let sending = state
            .sending
            .as_ref()
            .ok_or_else(|| Error::NotFound("transfer".into()))?;
        sending
            .codes
            .as_ref()
            .ok_or_else(|| Error::NotFound("transfer".into()))?
            .send(code.to_string())
            .map_err(|_| Error::NotFound("transfer".into()))?;
        sending.generation
    };
    update_send(app, generation, |view| view.wrong_code = false);
    Ok(())
}

/// The sending screen closed (or "Cancel").
pub fn send_cancel(app: &AppHandle) {
    let sending = state(app).sending.take();
    if let Some(task) = sending.and_then(|sending| sending.task) {
        task.abort();
    }
    let _ = TransferSend::emit(app, &TransferSendView::default());
}

#[cfg(test)]
mod tests {
    use super::*;

    fn receiving(generation: u64) -> Receiving {
        Receiving {
            generation,
            view: TransferReceiveView::default(),
            decide: None,
            busy: false,
            stop: tokio::sync::watch::channel(false).0,
            daemon: None,
            window: Arc::new(Mutex::new(QrWindow::open(
                QrSecret::generate(),
                std::time::Instant::now(),
            ))),
            code: new_code(),
            port: 0,
        }
    }

    #[test]
    fn only_the_session_on_screen_is_current() {
        let mut state = State::default();
        assert!(!is_current(&state, 1));
        state.receiving = Some(receiving(3));
        assert!(is_current(&state, 3));
        assert!(!is_current(&state, 2));
        state.receiving = None;
        assert!(!is_current(&state, 3));
    }

    #[test]
    fn a_window_that_ended_unused_is_stale_and_one_in_use_is_not() {
        let mut fresh = receiving(1);
        assert!(!is_stale(&fresh));
        fresh.window.lock().unwrap().cancel();
        assert!(is_stale(&fresh));
        fresh.busy = true;
        assert!(!is_stale(&fresh));
        fresh.view.phase = TransferPhase::Done;
        assert!(is_stale(&fresh));
        let mut failed = receiving(2);
        failed.view.phase = TransferPhase::Failed;
        assert!(is_stale(&failed));
    }

    #[test]
    fn the_window_ends_at_its_deadline() {
        assert!(!window_expired(1_000, 999));
        assert!(window_expired(1_000, 1_000));
        assert!(window_expired(1_000, 5_000));
    }
}
