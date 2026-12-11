//! One sync of a Bybit wallet: the order of its steps and where each step meets the vault.
//!
//! The steps are fills, moves between accounts and Earn payouts (stored by `sync_exchange`), then the
//! card and Funding history (read to its end, then stored in one write), then the live balances and
//! the comparison with the module. The network is asked with no vault guard held; each store takes
//! the guard for its own scenario and lets it go (`AGENTS.md`, rule 3). The decisions are the
//! scenarios' (`usecases::cryptotrack::exchange_history`) and the reader's (`kopek_net`).

use kopek_base::calendar::now_secs;
use kopek_base::error::Error;
use kopek_model::{ImportNotRead, ImportRun, ImportSource};
use std::collections::BTreeSet;
use std::sync::{Mutex, PoisonError};

use kopek_usecases::exchange::{
    BybitClient, CardReadError, HistoryPass, HistoryReader, Pacing, moved_after,
};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::cryptotrack::exchange_history::{
    self as history, HistoryOutcome, PassEnd,
};
use kopek_usecases::usecases::cryptotrack::exchange_sync;
use kopek_usecases::vault_io::device_secrets::DeviceKey;
use tauri::AppHandle;

use crate::commands::exchange::{ensure_read_only, fetch_bybit, import_notice};
use crate::commands::{AppState, VaultSlot, require_vault};
use crate::ipc::IpcError;
use crate::ipc::events::{AppEvent, PricesUpdated};
use kopek_usecases::ipc_contract::RefreshResult;
use kopek_usecases::usecases::money::rates;

/// The wallets whose sync is running. One pass per wallet at a time: a second reader would ask
/// Bybit twice and race the first to the vault.
static RUNNING: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

/// Proof that this pass is the only one of its wallet; the wallet is free again when it is dropped,
/// whether the pass ended, failed or panicked.
pub(crate) struct PassGuard(String);

impl PassGuard {
    /// Take the wallet, or `None` when a pass of it is already running.
    pub(crate) fn begin(root_id: &str) -> Option<Self> {
        let mut running = RUNNING.lock().unwrap_or_else(PoisonError::into_inner);
        running
            .insert(root_id.to_owned())
            .then(|| Self(root_id.to_owned()))
    }
}

impl Drop for PassGuard {
    fn drop(&mut self) {
        RUNNING
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .remove(&self.0);
    }
}

/// One sync of a Bybit wallet. Order: the history is read first (network only, nothing stored),
/// then fills, moves between accounts and Earn payouts, which are stored; then the history is
/// stored, the live balances read, and the module compared with them. The balance is read last so
/// that nothing which moved during the long history read can show as a difference. A history read
/// whole is stored even when the fills fetch fails; the failure is then kept in the history and
/// the balance is not compared. Shared by the background poll and "Sync now".
pub(crate) async fn sync_bybit(
    state: &AppState,
    mut key: DeviceKey,
    limit: u32,
    source: ImportSource,
    _only_pass: &PassGuard,
) -> Result<ImportRun, IpcError> {
    ensure_read_only(state, &mut key).await?;
    let root_id = key.keys.store_id.as_str();
    let (api_key, api_secret) = (key.keys.api_key.as_str(), key.keys.api_secret.as_str());
    let client = BybitClient::default();
    let vault = OpenVault::of(state)?;
    let mut reader = HistoryReader::new(&client, api_key, api_secret, Pacing::default());
    let manual = matches!(source, ImportSource::Manual);
    let read = read_history(&vault, &mut reader, root_id, manual).await?;
    let imports = fetch_bybit(&client, root_id, api_key, api_secret, limit).await;
    let imports = match imports {
        Ok(imports) => imports,
        Err(message) => {
            let outcome = store_read(&vault, root_id, read)?;
            return vault.run(|session| {
                let run = exchange_sync::record_import_error(
                    session,
                    root_id,
                    source,
                    import_notice(&message),
                    now_secs(),
                )?;
                let end = PassEnd {
                    history: outcome,
                    ..PassEnd::default()
                };
                history::finish_import_run(session, run, end)
            });
        }
    };
    let mut run = vault.run(|session| {
        exchange_sync::sync_exchange(session, root_id, imports, source, now_secs())
    })?;
    let outcome = store_read(&vault, root_id, read)?;
    let (end, ledger_correction) = compare_balances(&vault, &mut reader, root_id, outcome).await?;
    run.reconcile_tx_id = ledger_correction;
    vault.run(|session| history::finish_import_run(session, run, end))
}

/// Days of rates one pass asks for; the rest wait for the next passes.
const FX_DAYS_PER_PASS: usize = 10;

/// `(vault id, day, currency)` already asked of the providers in this run of the app: a day no provider has is not
/// asked again on every pass.
static FX_ASKED: Mutex<BTreeSet<(String, String, String)>> = Mutex::new(BTreeSet::new());

/// After a pass that stored card purchases: fetch the rates of the days their prices were paid on, the way a
/// receipt's day is fetched (`ensure_fx`), and tell the screens. Best effort: a failure never fails the sync.
pub(crate) async fn fetch_purchase_rates(state: &AppState, app: &AppHandle) {
    let _ = fetch_missing_days(state, app).await;
}

async fn fetch_missing_days(state: &AppState, app: &AppHandle) -> Result<(), IpcError> {
    let vault = OpenVault::of(state)?;
    let gaps = vault.run(|session| Ok(kopek_money::rates::purchase_fx_gaps(&session.doc)))?;
    let wanted: Vec<(chrono::NaiveDate, Vec<String>)> = {
        let mut asked = FX_ASKED.lock().unwrap_or_else(PoisonError::into_inner);
        let mut days = Vec::new();
        for (day, codes) in gaps {
            let fresh: Vec<String> = codes
                .into_iter()
                .filter(|code| asked.insert((vault.id.clone(), day.to_string(), code.clone())))
                .collect();
            if !fresh.is_empty() {
                days.push((day, fresh));
            }
            if days.len() >= FX_DAYS_PER_PASS {
                break;
            }
        }
        days
    };
    if wanted.is_empty() {
        return Ok(());
    }
    let today = chrono::Utc::now().date_naive();
    let mut points = Vec::new();
    for (day, codes) in &wanted {
        points.extend(state.pricing.fetch_fx_on(codes, *day, today).await);
    }
    if points.is_empty() {
        return Ok(());
    }
    let restamped = vault.run(|session| {
        rates::apply_fx(session, &points);
        let restamped = rates::restamp_missing(session);
        let _ = session.persist();
        Ok(restamped)
    })?;
    let _ = PricesUpdated::emit(
        app,
        &Some(RefreshResult {
            prices: 0,
            fx: points.len(),
            restamped,
            updated_at: kopek_model::now_iso(),
        }),
    );
    Ok(())
}

/// What the history read of a pass came to.
enum HistoryRead {
    /// Not due: a background pass within the hour of the last one.
    NotDue,
    /// Read to its end, not yet stored.
    Whole(HistoryPass),
    /// A page could not be read; nothing of it exists.
    Incomplete,
}

/// Read the history of the pass when it is due. The key Bybit refuses ends the sync like any other
/// call with it; any other failure leaves the pass without history.
async fn read_history(
    vault: &OpenVault<'_>,
    reader: &mut HistoryReader<'_>,
    root_id: &str,
    manual: bool,
) -> Result<HistoryRead, IpcError> {
    let Some(plan) =
        vault.run(|session| history::history_plan(session, root_id, manual, now_secs()))?
    else {
        return Ok(HistoryRead::NotDue);
    };
    match reader.read(plan).await {
        Ok(pass) => Ok(HistoryRead::Whole(pass)),
        Err(CardReadError::KeyRejected(message)) => Err(Error::ExchangeKeyRejected(message).into()),
        Err(_) => Ok(HistoryRead::Incomplete),
    }
}

/// Store a history that was read whole; the others store nothing.
fn store_read(
    vault: &OpenVault<'_>,
    root_id: &str,
    read: HistoryRead,
) -> Result<HistoryOutcome, IpcError> {
    match read {
        HistoryRead::NotDue => Ok(HistoryOutcome::default()),
        HistoryRead::Incomplete => Ok(HistoryOutcome::incomplete()),
        HistoryRead::Whole(pass) => {
            vault.run(|session| history::store_history_pass(session, root_id, pass, now_secs()))
        }
    }
}

/// Read the live balances and compare them: the ledger of an old booked wallet and the module. Only
/// a read of every account may correct anything, and only when the history of this pass was read to
/// its end and nothing moved since. Returns the end of the pass and the id of the ledger correction.
async fn compare_balances(
    vault: &OpenVault<'_>,
    reader: &mut HistoryReader<'_>,
    root_id: &str,
    history: HistoryOutcome,
) -> Result<(PassEnd, Option<String>), IpcError> {
    let mut end = PassEnd {
        history,
        ..PassEnd::default()
    };
    // The live balance is optional: a key without wallet rights still syncs.
    let Ok(read) = reader.balances().await else {
        end.balance_not_read.push(ImportNotRead::BalancesPartial);
        return Ok((end, None));
    };
    if !read.complete {
        end.balance_not_read.push(ImportNotRead::BalancesPartial);
    }
    let settled = read.complete && !moved_while_reading(reader, &end.history).await;
    if read.complete && end.history.complete && !settled {
        end.balance_not_read.push(ImportNotRead::BalancesSettling);
    }
    let ground = read.complete && settled;
    let made = vault.run(|session| {
        let now = now_secs();
        let ledger = if read.complete {
            exchange_sync::reconcile_exchange(session, root_id, &read.accounts, now)?
        } else {
            Vec::new()
        };
        let module = history::reconcile_exchange_module(
            session,
            root_id,
            &read.accounts,
            ground,
            end.history.complete,
            now,
        )?;
        Ok((ledger, module))
    })?;
    end.reconciled = Some(made.1);
    Ok((end, made.0.into_iter().next()))
}

/// Whether a movement came after the history was read: the live balance may hold it while the
/// history does not, which would show as a difference of the day that a later pass does not undo.
/// Not being able to tell counts as a movement.
async fn moved_while_reading(reader: &mut HistoryReader<'_>, history: &HistoryOutcome) -> bool {
    let Some(read_to) = history.read_to_secs.filter(|_| history.complete) else {
        return false;
    };
    match reader.funding_between(read_to, now_secs()).await {
        Ok(rows) => moved_after(&rows, read_to),
        Err(_) => true,
    }
}

/// The vault a pass started in. Every write checks that it is still the one open: a pass takes
/// minutes, and the vault may be locked or another one opened meanwhile. A locked vault is an
/// `REQUIRES_UNLOCK` error; another one writes nothing.
struct OpenVault<'a> {
    state: &'a AppState,
    id: String,
}

impl<'a> OpenVault<'a> {
    fn of(state: &'a AppState) -> Result<Self, IpcError> {
        let guard = require_vault(state)?;
        let id = guard.vault()?.doc.id.clone();
        Ok(Self { state, id })
    }

    /// Run `work` on the open vault, holding the guard for it alone.
    fn run<T>(
        &self,
        work: impl FnOnce(&mut Session) -> kopek_base::Result<T>,
    ) -> Result<T, IpcError> {
        let mut guard = require_vault(self.state)?;
        let session = guard.vault_mut()?;
        if !same_vault(&session.doc.id, &self.id) {
            return Err(Error::InvalidInput("the vault changed during the sync".into()).into());
        }
        Ok(work(session)?)
    }
}

/// Whether the open vault is the one the pass started in.
fn same_vault(open_id: &str, started_in: &str) -> bool {
    open_id == started_in
}

#[cfg(test)]
mod tests {
    use super::*;

    fn state_with(dir: &std::path::Path, name: &str) -> AppState {
        let state = AppState::new();
        let vault = Session::create_with(dir.join(name), None).unwrap();
        *state.vault.lock().unwrap() = Some(vault);
        state
    }

    #[test]
    fn one_pass_per_wallet_and_the_wallet_is_free_again_on_drop() {
        let first = PassGuard::begin("wallet-guard-a").expect("free wallet");
        assert!(
            PassGuard::begin("wallet-guard-a").is_none(),
            "a second reader is refused"
        );
        assert!(
            PassGuard::begin("wallet-guard-b").is_some(),
            "another wallet is not held"
        );
        drop(first);
        assert!(PassGuard::begin("wallet-guard-a").is_some());
    }

    #[test]
    fn a_panicking_pass_frees_its_wallet() {
        let outcome = std::panic::catch_unwind(|| {
            let _guard = PassGuard::begin("wallet-guard-panic").unwrap();
            panic!("a pass that fails");
        });
        assert!(outcome.is_err());
        assert!(PassGuard::begin("wallet-guard-panic").is_some());
    }

    #[test]
    fn the_wallet_is_free_after_a_poisoned_lock() {
        let _ = std::panic::catch_unwind(|| {
            let _held = RUNNING.lock().unwrap();
            panic!("poison the set");
        });
        let guard = PassGuard::begin("wallet-guard-poison").expect("still usable");
        drop(guard);
        assert!(PassGuard::begin("wallet-guard-poison").is_some());
    }

    #[test]
    fn a_pass_writes_into_its_own_vault_only() {
        let dir = tempfile::tempdir().unwrap();
        let state = state_with(dir.path(), "one.wallet");
        let open = OpenVault::of(&state).unwrap();
        assert!(open.run(|_| Ok(())).is_ok());

        let other = Session::create_with(dir.path().join("two.wallet"), None).unwrap();
        *state.vault.lock().unwrap() = Some(other);
        let mut wrote = false;
        let refused = open.run(|_| {
            wrote = true;
            Ok(())
        });
        assert!(refused.is_err() && !wrote, "another vault gets nothing");

        state.drop_session();
        let locked = open.run(|_| Ok(())).unwrap_err().to_string();
        assert!(locked.contains("REQUIRES_UNLOCK"), "{locked}");
    }
}
