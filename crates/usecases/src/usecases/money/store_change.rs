//! The scenarios of the store change area: what a change of kind, place or
//! merge would do (nothing written), and the change itself. The change is
//! worked out in `money::store_change` on a copy of the document; applying it
//! writes the `.bak`, replaces the document and ends in one commit.
//!
//! Undo: the applied change keeps the document as it was in the session
//! (one change at a time, never written); `undo_store_change` puts it back
//! while the user's data is still the change's result (`money::store_undo`).

use std::collections::HashMap;

use crate::error::{Error, Result};
use crate::model::vault::VaultDoc;
use crate::money::store_change::{
    AttachToBankInput, ChangeOutcome, CreatedAt, StoreChangeInput, StoreChangePlan, refusal,
    work_out,
};
use crate::money::store_undo::{data_print, restored};
use crate::service::Session;
use crate::storage::VaultFile;
use crate::sync::view::full_key;
use crate::usecases::money::stores::rebase_and_commit;

/// Creation order of every transaction, from its sync stamp (money must not
/// depend on sync, so it is read here).
fn created_at(doc: &VaultDoc) -> HashMap<String, CreatedAt> {
    doc.transactions
        .iter()
        .filter_map(|tx| {
            let id = &tx.meta().id;
            let stamp = &doc.sync.stamps.get(&full_key("transactions", id))?.created;
            Some((
                id.clone(),
                CreatedAt((stamp.wall, stamp.count, stamp.device.clone())),
            ))
        })
        .collect()
}

/// What a change would do; nothing is written.
pub fn plan_store_change(vault: &Session, input: &StoreChangeInput) -> StoreChangePlan {
    work_out(&vault.doc, input, &created_at(&vault.doc)).plan
}

/// The document before the last applied store change.
pub struct StoreUndo {
    token: String,
    before: VaultDoc,
    /// The user's data right after the change: undo only while it is unchanged.
    after: u64,
}

/// Make the change: refused while it has an error or a conflict. The vault
/// file is copied to `.bak` first. The plan carries the token of its undo.
pub fn apply_store_change(
    vault: &mut Session,
    input: &StoreChangeInput,
) -> Result<StoreChangePlan> {
    let ChangeOutcome { mut plan, after } = work_out(&vault.doc, input, &created_at(&vault.doc));
    if let Some(message) = refusal(&plan) {
        return Err(Error::InvalidInput(message));
    }
    plan.undo_token = Some(commit_undoable(vault, after)?);
    Ok(plan)
}

/// What «Перенести в банк» made: the account in its new place and the token
/// `undo_store_change` takes.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AttachedToBank {
    pub store: crate::model::store::Store,
    pub undo_token: String,
}

/// «Перенести в банк» (owner 07.12): a top-level bank account that is a
/// deposit goes under a bank with a type and, optionally, its terms. Worked
/// out on a copy, written as one commit after the `.bak`; undone like any
/// store change.
pub fn attach_to_bank(vault: &mut Session, input: &AttachToBankInput) -> Result<AttachedToBank> {
    let mut after = vault.doc.clone();
    crate::money::store_change::attach_to_bank(&mut after, input)?;
    let token = commit_undoable(vault, after)?;
    let store = crate::money::tree::find_store(&vault.doc, &input.store_id)
        .cloned()
        .ok_or_else(|| Error::Missing("store".into()))?;
    Ok(AttachedToBank {
        store,
        undo_token: token,
    })
}

/// Put `after` in place as one change the user can undo; returns the token `undo_store_change` takes.
pub(crate) fn commit_undoable(vault: &mut Session, after: VaultDoc) -> Result<String> {
    let before = replace_doc(vault, after)?;
    remember_undo(vault, before)
}

/// Run `body` over the document as one change the user can undo: the `.bak` first, then the body through
/// the session's transaction (so the log records it removes on purpose reach the sync layer), then one
/// commit. A failing body or commit leaves the document as it was. Returns the undo token.
pub(crate) fn transact_undoable(
    vault: &mut Session,
    body: impl FnOnce(&mut crate::kernel::tx::Tx<'_>) -> Result<()>,
) -> Result<String> {
    vault.flush_pending()?;
    VaultFile::backup(&vault.path)?;
    let before = vault.doc.clone();
    let done = vault
        .run(body)
        .map(drop)
        .and_then(|()| rebase_and_commit(vault));
    if let Err(err) = done {
        vault.doc = before;
        crate::usecases::money::portfolio::recompute_holdings(vault);
        return Err(err);
    }
    remember_undo(vault, before)
}

/// Run `body` as one ordinary change the user can undo by the returned token. Unlike [`transact_undoable`] it neither
/// flushes nor writes the `.bak`: for a change that moves no money and that an agent's batch may hold (an open row
/// must not save at once). A failing body or commit leaves the document as it was.
pub(crate) fn transact_remembered(
    vault: &mut Session,
    body: impl FnOnce(&mut crate::kernel::tx::Tx<'_>) -> Result<()>,
) -> Result<String> {
    let before = vault.doc.clone();
    if let Err(err) = vault.transact(body) {
        vault.doc = before;
        return Err(err);
    }
    remember_undo(vault, before)
}

fn remember_undo(vault: &mut Session, before: VaultDoc) -> Result<String> {
    let token = uuid::Uuid::new_v4().to_string();
    vault.store_undo = Some(StoreUndo {
        token: token.clone(),
        before,
        after: data_print(&vault.doc)?,
    });
    Ok(token)
}

/// Put the document back as it was before the change of `token`. Refused for
/// another token, a second time, or once the data changed since.
pub fn undo_store_change(vault: &mut Session, token: &str) -> Result<()> {
    let Some(undo) = vault.store_undo.take_if(|undo| undo.token == token) else {
        return Err(Error::Missing("the change to undo".into()));
    };
    if data_print(&vault.doc)? != undo.after {
        return Err(Error::InvalidInput(
            "the data changed after this change: it cannot be undone".into(),
        ));
    }
    let doc = restored(&undo.before, &vault.doc)?;
    replace_doc(vault, doc).map(drop)
}

/// Write `.bak`, put `doc` in place and commit; returns the old document.
/// On a failed commit the old document stays.
fn replace_doc(vault: &mut Session, doc: VaultDoc) -> Result<VaultDoc> {
    // The backup is of the file: batched changes go to it first.
    vault.flush_pending()?;
    VaultFile::backup(&vault.path)?;
    let before = std::mem::replace(&mut vault.doc, doc);
    if let Err(err) = rebase_and_commit(vault) {
        vault.doc = before;
        crate::usecases::money::portfolio::recompute_holdings(vault);
        return Err(err);
    }
    Ok(before)
}
