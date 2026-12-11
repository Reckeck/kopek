//! Scenarios of the ledger area: reads, so no write. They hand the pure
//! functions what the portfolio, attachments and budget areas still hold
//! (OD6) through `FilterSources`, so the pure side never names the vault.

use std::collections::HashSet;

use crate::error::Result;
use crate::ipc_contract::TxPage;
use crate::ipc_contract::cryptotrack::purchases::PagePurchase;
use crate::model::transaction::Transaction;
use crate::money::ledger::{self, FilterSources, TxFilter, TxGraph, WalletRow};
use crate::money::portfolio::StoreTreeNode;
use crate::service::Session;
use crate::usecases::cryptotrack::purchases::purchase_rows;

/// The vault as the filter's source for the areas that have not moved.
pub(crate) struct VaultSources<'vault>(pub(crate) &'vault Session);

impl FilterSources for VaultSources<'_> {
    fn realized_tx_ids(&self, scope: Option<&HashSet<String>>) -> HashSet<String> {
        crate::money::portfolio::realized_pnl_filtered(&self.0.books(), scope)
            .legs
            .into_iter()
            .filter(|leg| !leg.pnl_base.is_zero())
            .map(|leg| leg.tx_id)
            .collect()
    }

    fn tx_ids_with_attachments(&self) -> Vec<String> {
        crate::household::attachments::transactions_with_attachments(&self.0.doc)
    }

    fn unpriced_tx_ids(&self) -> HashSet<String> {
        crate::usecases::planning::budget::unpriced_tx_ids(&self.0.books())
    }

    fn property_tx_ids(&self, property_id: &str) -> HashSet<String> {
        crate::household::property_links::property_tx_ids(&self.0.doc, property_id)
    }
}

/// The wallet tree in display order, parents before their sub-accounts.
fn wallet_rows(tree: &[StoreTreeNode]) -> Vec<WalletRow> {
    let mut rows = Vec::new();
    for node in tree {
        rows.push(WalletRow {
            store_id: node.store.id.clone(),
            path: node.path.clone(),
            depth: node.depth,
            has_children: !node.children.is_empty(),
        });
        rows.extend(wallet_rows(&node.children));
    }
    rows
}

/// The filtered transactions, newest first.
pub fn list_transactions(
    vault: &Session,
    filter: &TxFilter,
    zone: &str,
) -> Result<Vec<Transaction>> {
    ledger::list_transactions(&vault.books(), &VaultSources(vault), filter, zone)
}

/// The filtered operations as CSV, oldest first, one line per leg: the
/// "Export ▾ › Transactions by filter" of the list.
pub fn transactions_csv(vault: &Session, filter: &TxFilter, zone: &str) -> Result<String> {
    ledger::transaction_lines(&vault.books(), &VaultSources(vault), filter, zone)
        .map(kopek_reports::overview::csv_text)
}

/// The picked operations as CSV (boards 372710 «Экспортировать», 1132174 «Экспорт»): the same columns as the
/// filtered export, only the rows of `ids`; an empty pick is refused.
pub fn selected_transactions_csv(vault: &Session, ids: &[String], zone: &str) -> Result<String> {
    if ids.is_empty() {
        return Err(kopek_base::error::Error::InvalidInput(
            "nothing to export".into(),
        ));
    }
    let lines = ledger::transaction_lines(
        &vault.books(),
        &VaultSources(vault),
        &TxFilter::default(),
        zone,
    )?;
    let picked = lines
        .into_iter()
        .enumerate()
        .filter(|(index, line)| *index == 0 || line.get(1).is_some_and(|id| ids.contains(id)))
        .map(|(_, line)| line)
        .collect();
    Ok(kopek_reports::overview::csv_text(picked))
}

/// `limit` operations from `offset`, newest first: a long journal goes to
/// the screen a page at a time instead of whole on every refresh.
pub fn list_transactions_page(
    vault: &Session,
    filter: &TxFilter,
    offset: u32,
    limit: u32,
    zone: &str,
) -> Result<TxPage> {
    journal_page(vault, filter, offset, Some(limit), false, zone)
}

/// A page of the journal (purchases-journal J1, J2): the vault's operations and, with `purchases`, the card purchases
/// of the crypto module under the same filter, merged newest first here and cut to `offset..offset + limit` (`None`:
/// to the end). `total` counts both. A purchase never lands in `items`: it comes as a row of its own with its place
/// on the page. One projection per call; a vault without purchases projects nothing. On the same moment the vault's
/// operation stands first.
pub fn journal_page(
    vault: &Session,
    filter: &TxFilter,
    offset: u32,
    limit: Option<u32>,
    purchases: bool,
    zone: &str,
) -> Result<TxPage> {
    let books = vault.books();
    let sources = VaultSources(vault);
    let own = ledger::filtered_operations(&books, &sources, filter, zone)?;
    let derived = if purchases {
        ledger::filtered_purchases(&books, &sources, filter, zone)?
    } else {
        Vec::new()
    };
    let total = u32::try_from(own.len() + derived.len()).unwrap_or(u32::MAX);
    let window = |count: usize| {
        let first = offset as usize;
        let last = limit.map_or(count, |limit| {
            first.saturating_add(limit as usize).min(count)
        });
        first.min(count)..last.max(first.min(count))
    };
    if derived.is_empty() {
        let range = window(own.len());
        return Ok(TxPage {
            items: own[range].iter().map(|tx| (*tx).clone()).collect(),
            total,
            purchases: Vec::new(),
        });
    }
    let moment = |tx: &crate::model::transaction::Transaction| {
        kopek_model::iso_to_millis(&tx.meta().timestamp)
    };
    let mut merged: Vec<(bool, &crate::model::transaction::Transaction)> =
        Vec::with_capacity(own.len() + derived.len());
    let (mut left, mut right) = (own.iter().peekable(), derived.iter().peekable());
    loop {
        let take_own = match (left.peek(), right.peek()) {
            (Some(op), Some(buy)) => moment(op) >= moment(buy),
            (Some(_), None) => true,
            (None, Some(_)) => false,
            (None, None) => break,
        };
        let next = if take_own { left.next() } else { right.next() };
        merged.extend(next.map(|tx| (take_own, *tx)));
    }
    let range = window(merged.len());
    let page = &merged[range];
    let bought: Vec<&crate::model::transaction::Transaction> = page
        .iter()
        .filter(|(own, _)| !own)
        .map(|(_, tx)| *tx)
        .collect();
    let mut rows = purchase_rows(&books, &bought, zone).into_iter();
    let mut items = Vec::new();
    let mut placed = Vec::new();
    for (at, (own, tx)) in page.iter().enumerate() {
        if *own {
            items.push((*tx).clone());
        } else if let Some(row) = rows.next() {
            placed.push(PagePurchase {
                at: u32::try_from(at).unwrap_or(u32::MAX),
                row,
            });
        }
    }
    Ok(TxPage {
        items,
        total,
        purchases: placed,
    })
}

/// The palette's search (purchases-journal J4): the operations and the card purchases that match, newest first, at
/// most `limit` in all; a purchase as a row of its own with its place among them. `total` is how many came.
pub fn search_operations(
    vault: &Session,
    query: &str,
    categories: &[String],
    limit: usize,
    zone: &str,
) -> TxPage {
    let books = vault.books();
    let found = crate::money::search::search_with_purchases(&books, query, categories, limit);
    let bought: Vec<&crate::model::transaction::Transaction> = found
        .iter()
        .filter(|(purchase, _)| *purchase)
        .map(|(_, tx)| *tx)
        .collect();
    let mut rows = purchase_rows(&books, &bought, zone).into_iter();
    let mut page = TxPage {
        total: u32::try_from(found.len()).unwrap_or(u32::MAX),
        ..TxPage::default()
    };
    for (at, (purchase, tx)) in found.iter().enumerate() {
        if !purchase {
            page.items.push((*tx).clone());
        } else if let Some(row) = rows.next() {
            page.purchases.push(PagePurchase {
                at: u32::try_from(at).unwrap_or(u32::MAX),
                row,
            });
        }
    }
    page
}

/// The filtered transactions as lanes and edges. `collapsed` lists stores
/// whose sub-accounts fold into the store's own lane.
pub fn tx_graph(
    vault: &Session,
    filter: &TxFilter,
    collapsed: &[String],
    zone: &str,
) -> Result<TxGraph> {
    ledger::tx_graph(
        &vault.books(),
        &VaultSources(vault),
        &wallet_rows(&crate::money::portfolio::store_tree(&vault.books())),
        filter,
        collapsed,
        zone,
    )
}
