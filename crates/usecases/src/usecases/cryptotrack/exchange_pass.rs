//! One pass of an exchange wallet's history, as the scenarios the shell calls between its network
//! reads (card-fx spec, "Sync and the balance"): which window to read and whether it is due, storing
//! what was read, and putting what the pass did into its run.
//!
//! Nothing here waits for the network. The shell reads with the vault free, then comes back with
//! the answer; a pass that was not read to its end never reaches [`store_history_pass`], so nothing
//! of it is stored.

use super::{ModuleReconciled, store_exchange_history};
use crate::cryptotrack::exchange_sync::{import_settings, root_of, update_run};
use crate::cryptotrack::service::exchange_history::{ExchangeHistoryRead, HistoryStored};
use crate::cryptotrack::service::exchange_window as window;
use crate::cryptotrack::sources::bybit::{self, exec_id_of};
use crate::cryptotrack::sources::bybit_card::FUNDING_CARD_KIND;
use crate::error::Result;
use crate::exchange::{HistoryPass, HistoryPlan};
use crate::model::vault::{ImportRun, VaultDoc};
use crate::service::Session;
use kopek_model::{ImportHistory, ImportNotRead};

/// What storing a pass learned, for the balance comparison and for the run.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct HistoryOutcome {
    /// What was stored; `None` when the history was not stored this pass.
    pub stored: Option<HistoryStored>,
    /// What this pass could not read.
    pub not_read: Vec<ImportNotRead>,
    /// The history was read to its end and every row understood: ground to compare the balance.
    pub complete: bool,
    /// The end of the window that was read, seconds.
    pub read_to_secs: Option<i64>,
}

impl HistoryOutcome {
    /// A pass whose history could not be read to its end: nothing was stored.
    pub fn incomplete() -> Self {
        Self {
            not_read: vec![ImportNotRead::HistoryIncomplete],
            ..Self::default()
        }
    }
}

/// What a pass did after the history: the numbers and what was not read.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct PassEnd {
    pub history: HistoryOutcome,
    /// The balance comparison, when it ran.
    pub reconciled: Option<ModuleReconciled>,
    /// What the balance read lacked (partial, still moving).
    pub balance_not_read: Vec<ImportNotRead>,
}

/// The window of this pass of the wallet's history, or `None` when a background pass is not due yet
/// (a manual one always is). The attempt is noted in memory: a failing pass is not tried again at
/// once, and nothing is written to disk.
pub fn history_plan(
    vault: &mut Session,
    store_id: &str,
    manual: bool,
    now: i64,
) -> Result<Option<HistoryPlan>> {
    let (account_id, since) = {
        let books = vault.books();
        let root = root_of(&books, store_id);
        (
            bybit::account_id_for(&root),
            import_settings(&books, &root)?.since,
        )
    };
    let memory = window::memory_of(&vault.doc, &account_id);
    if !window::due(memory.as_ref(), manual, now) {
        return Ok(None);
    }
    let plan = window::plan(memory.as_ref(), since.as_deref(), now);
    let tried = window::after_attempt(memory.as_ref(), plan.full_from_secs, now);
    window::remember(
        &mut vault.doc,
        &account_id,
        &tried,
        &crate::calendar::iso(now),
    );
    Ok(Some(HistoryPlan {
        from_secs: plan.from_secs,
        full_from_secs: plan.full_from_secs,
        card_known: plan.card_known,
        to_secs: plan.to_secs,
    }))
}

/// Store a pass that was read to its end, and remember where it ended.
///
/// A key without card access still stores everything else: the card's Funding rows become plain
/// moves, which a later key with access replaces by the purchases. Once the module holds purchases
/// they are left out instead, or the same coins would count twice.
pub fn store_history_pass(
    vault: &mut Session,
    store_id: &str,
    pass: HistoryPass,
    now: i64,
) -> Result<HistoryOutcome> {
    let account_id = bybit::account_id_for(&root_of(&vault.books(), store_id));
    let (card_access, skipped, from_secs) = (pass.card_access, pass.skipped, pass.from_secs);
    let mut read = read_of(pass);
    if !card_access && holds_purchases(&vault.doc, &account_id) {
        read.funding.retain(|row| row.kind != FUNDING_CARD_KIND);
    }
    let to_secs = read.to_secs.min(now);
    let stored = store_exchange_history(vault, store_id, read, now)?;
    let before = window::memory_of(&vault.doc, &account_id);
    let memory = window::after_complete_pass(before.as_ref(), from_secs, to_secs, card_access, now);
    window::remember(
        &mut vault.doc,
        &account_id,
        &memory,
        &crate::calendar::iso(now),
    );
    let mut not_read = Vec::new();
    if !card_access {
        not_read.push(ImportNotRead::CardAccess);
    }
    if skipped > 0 {
        not_read.push(ImportNotRead::RowsSkipped);
    }
    Ok(HistoryOutcome {
        stored: Some(stored),
        not_read,
        complete: skipped == 0,
        read_to_secs: Some(to_secs),
    })
}

/// Put what the pass did into its run: the numbers, what was not read, the coins left out of the
/// comparison. `confirmed` takes the new operations (and the corrections that changed), so the
/// notice and the screens' refresh fire. A pass that changed nothing is kept in memory only.
pub fn finish_import_run(
    vault: &mut Session,
    mut run: ImportRun,
    end: PassEnd,
) -> Result<ImportRun> {
    let PassEnd {
        history,
        reconciled,
        balance_not_read,
    } = end;
    let corrected = reconciled
        .as_ref()
        .filter(|made| made.changed)
        .map_or((0, 0), |made| (made.openings, made.differences));
    // A pass that did not read the history keeps what the run carried from the last one that did.
    let read_history = history.stored.is_some() || !history.not_read.is_empty();
    if let Some(stored) = &history.stored {
        run.history = Some(ImportHistory {
            purchases: stored.purchases,
            refunds: stored.refunds,
            conversions: stored.conversions,
            airdrops: stored.airdrops,
            moves: stored.moves,
            updated: stored.updated,
            removed: stored.removed,
            not_matched: stored.not_matched,
            left_out: stored.left_out,
            openings: corrected.0,
            differences: corrected.1,
        });
    }
    let brought =
        history.stored.as_ref().map_or(0, HistoryStored::added) + corrected.0 + corrected.1;
    run.confirmed += brought;
    let from_history = if read_history {
        history.not_read.clone()
    } else {
        std::mem::take(&mut run.not_read)
    };
    run.not_read =
        from_history
            .iter()
            .chain(&balance_not_read)
            .copied()
            .fold(Vec::new(), |mut all, item| {
                if !all.contains(&item) {
                    all.push(item);
                }
                all
            });
    run.reconcile_left_out = reconciled.map_or_else(Vec::new, |made| made.left_out);
    let wrote = history.stored.as_ref().is_some_and(HistoryStored::changed)
        || corrected != (0, 0)
        || brought > 0;
    if wrote {
        vault.transact(|tx| {
            update_run(tx.doc_mut(), run.clone());
            Ok(())
        })?;
    } else {
        update_run(&mut vault.doc, run.clone());
    }
    Ok(run)
}

fn read_of(pass: HistoryPass) -> ExchangeHistoryRead {
    ExchangeHistoryRead {
        authorised: pass.authorised,
        cleared: pass.cleared,
        points: pass.points,
        funding: pass.funding,
        own_transfers: pass.own_transfers,
        from_secs: pass.from_secs,
        to_secs: pass.to_secs,
    }
}

/// Whether the module holds card purchases or refunds for the account.
fn holds_purchases(doc: &VaultDoc, account_id: &str) -> bool {
    doc.crypto_events
        .iter()
        .filter(|event| event.account_id == account_id)
        .filter_map(exec_id_of)
        .any(|id| id.starts_with("card:") || id.starts_with("card-refund:"))
}
