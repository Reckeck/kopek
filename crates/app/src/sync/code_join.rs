//! The joining device of a typed-code pairing: the user typed the six digits
//! another device shows, no QR was scanned. Discovery already lists the
//! devices of this vault on the network; each one is dialed in turn and
//! tried with the code, and the first that takes it pairs. A device that
//! shows no code closes at once and costs nothing; one that does and gets a
//! wrong code counts an attempt (`typed_code`).

use std::net::SocketAddr;
use std::time::Duration;

use kopek_base::error::{Error, PeerSyncFailure, Result};
use tokio::net::TcpStream;
use tokio::sync::mpsc;

use super::host::Host;
use super::link;
use super::typed_code::{TypedJoin, Verdict};

const DIAL_TIMEOUT: Duration = Duration::from_secs(5);
#[cfg(not(test))]
const DISCOVERY_WAIT: Duration = Duration::from_secs(4);
#[cfg(test)]
const DISCOVERY_WAIT: Duration = Duration::from_millis(300);
/// One device gets this long, from the first dial to its verdict.
const DEVICE_TIMEOUT: Duration = Duration::from_secs(20);
/// The whole search, discovery wait included.
const OVERALL_TIMEOUT: Duration = Duration::from_secs(45);
const POLL: Duration = Duration::from_millis(100);

/// What was heard on the way, worst first: a wrong code, a closed window, nobody.
fn worse(old: Option<PeerSyncFailure>, new: PeerSyncFailure) -> Option<PeerSyncFailure> {
    match (old, new) {
        (Some(PeerSyncFailure::BadCode), _) | (_, PeerSyncFailure::BadCode) => {
            Some(PeerSyncFailure::BadCode)
        }
        (Some(kept), _) => Some(kept),
        (None, new) => Some(new),
    }
}

/// The devices of this vault that discovery saw, as address lists.
fn candidates<H: Host>(app: &H) -> (u64, Vec<Vec<SocketAddr>>) {
    let hub = app.hub();
    let Some(run) = hub.run.as_ref() else {
        return (0, Vec::new());
    };
    let mut found: Vec<Vec<SocketAddr>> = run.mains.values().cloned().collect();
    found.extend(run.others.values().map(|seen| seen.addrs.clone()));
    found.retain(|addrs| !addrs.is_empty());
    (run.generation, found)
}

async fn wait_for_candidates<H: Host>(app: &H) -> (u64, Vec<Vec<SocketAddr>>) {
    let mut waited = Duration::ZERO;
    loop {
        let found = candidates(app);
        if !found.1.is_empty() || waited >= DISCOVERY_WAIT {
            return found;
        }
        tokio::time::sleep(POLL).await;
        waited += POLL;
    }
}

/// Try one device: the verdict it gave, or `None` when it said nothing in
/// time. The connection has its own verdict channel and its own copy of the
/// code; leaving here drops the channel, which ends a connection still waiting.
async fn try_device<H: Host>(
    app: &H,
    generation: u64,
    code: &str,
    addrs: &[SocketAddr],
) -> Option<Verdict> {
    let (verdicts_in, mut verdicts) = mpsc::unbounded_channel();
    let join = TypedJoin::new(code, verdicts_in)?;
    for addr in addrs {
        let Ok(Ok(stream)) = tokio::time::timeout(DIAL_TIMEOUT, TcpStream::connect(addr)).await
        else {
            continue;
        };
        let mut session = tauri::async_runtime::spawn(link::run_pinned(
            app.clone(),
            stream,
            *addr,
            generation,
            true,
            None,
            Some(join),
        ));
        let waited = tokio::time::timeout(DEVICE_TIMEOUT, async {
            tokio::select! {
                verdict = verdicts.recv() => verdict,
                _ = &mut session => verdicts.try_recv().ok(),
            }
        })
        .await;
        return waited.ok().flatten();
    }
    None
}

/// Join the device that shows `code`. Errors: `SYNC_BAD_CODE` (a device
/// showing a code took it for wrong), `SYNC_QR_EXPIRED` (the windows found
/// are closed or the devices are paired already), `SYNC_QR_UNREACHABLE` (no
/// device of this vault answered in time).
pub(crate) async fn join<H: Host>(app: H, code: &str) -> Result<()> {
    if app.hub().run.is_none() {
        return Err(Error::InvalidInput("sync is off".into()));
    }
    if !kopek_sync::transfer::is_code(code.trim()) {
        return Err(Error::PeerSync(PeerSyncFailure::BadCode));
    }
    let deadline = tokio::time::Instant::now() + OVERALL_TIMEOUT;
    let mut heard = None;
    let searched = tokio::time::timeout_at(deadline, async {
        let (generation, devices) = wait_for_candidates(&app).await;
        for addrs in devices {
            match try_device(&app, generation, code, &addrs).await {
                Some(Ok(())) => return Ok(()),
                Some(Err(kind)) => heard = worse(heard, kind),
                None => {}
            }
        }
        Err(())
    })
    .await;
    match searched {
        Ok(Ok(())) => Ok(()),
        _ => Err(Error::PeerSync(
            heard.unwrap_or(PeerSyncFailure::QrUnreachable),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wrong_code_outweighs_a_closed_window_and_silence() {
        let bad = Some(PeerSyncFailure::BadCode);
        let closed = Some(PeerSyncFailure::QrExpired);
        assert_eq!(worse(None, PeerSyncFailure::QrExpired), closed);
        assert_eq!(worse(closed, PeerSyncFailure::BadCode), bad);
        assert_eq!(worse(bad, PeerSyncFailure::QrExpired), bad);
    }
}
