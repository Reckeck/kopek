//! Which exchange wallets the module's balance speaks for (card-fx spec, "Sync and the balance").
//!
//! After a complete reconcile the module's row on an exchange wallet is the live balance of the
//! whole exchange for the coins it compared ([`kopek_model::SpeaksFor`]). Hand-made or old
//! imported holdings of those coins in the wallet's tree would count them twice, so they yield
//! ([`kopek_model::CoveredWallet`]), also when the module holds none of the coin and makes no row.
//! An account the import settings skip is left out of the live sum, so a sub-account bound to it
//! keeps its holdings. Without the field nothing yields.

use std::collections::HashSet;

use kopek_base::time::unix_secs;
use kopek_model::{
    ACCOUNT_EARN, ACCOUNT_FUND, ACCOUNT_UNIFIED, Binding, CoveredWallet, MarketKind, Store,
    StoreKind, VaultDoc,
};
use kopek_money::tree::{children_of, find_store};

/// The covered wallets of every counted followed account that has a `speaks_for`.
pub fn covered_wallets(doc: &VaultDoc) -> Vec<CoveredWallet> {
    doc.crypto_accounts
        .iter()
        .filter(|account| !account.archived)
        .filter_map(|account| {
            let speaks = account.speaks_for.as_ref()?;
            let root = doc.stores.iter().find(|store| {
                store.kind == StoreKind::Exchange
                    && store.crypto_account_id.as_deref() == Some(account.id.as_str())
            })?;
            Some(CoveredWallet {
                stores: counted_stores(doc, &root.id),
                since_secs: unix_secs(&speaks.since)?,
                coins: speaks.coins.iter().cloned().collect(),
            })
        })
        .collect()
}

/// The wallet `root` and its sub-accounts of any depth, without those bound to an account the
/// import settings skip (and what lies below them).
pub fn counted_stores(doc: &VaultDoc, root: &str) -> HashSet<String> {
    let skipped = skipped_accounts(doc, root);
    let mut found = HashSet::from([root.to_owned()]);
    let mut queue = vec![root.to_owned()];
    while let Some(id) = queue.pop() {
        for child in children_of(doc, &id) {
            if account_of(child).is_some_and(|account| skipped.contains(account)) {
                continue;
            }
            if found.insert(child.id.clone()) {
                queue.push(child.id.clone());
            }
        }
    }
    found
}

/// The Bybit account a sub-account stands for.
fn account_of(store: &Store) -> Option<&'static str> {
    match store.binding {
        Binding::Market(MarketKind::Funding) => Some(ACCOUNT_FUND),
        Binding::Market(MarketKind::Unified | MarketKind::Spot | MarketKind::Futures) => {
            Some(ACCOUNT_UNIFIED)
        }
        Binding::Market(MarketKind::Earn) => Some(ACCOUNT_EARN),
        _ => None,
    }
}

/// Accounts the settings send nowhere: a route without a live target wallet.
fn skipped_accounts(doc: &VaultDoc, root: &str) -> HashSet<String> {
    let Some(profile) = find_store(doc, root).and_then(|store| store.exchange.as_ref()) else {
        return HashSet::new();
    };
    profile
        .import
        .accounts
        .iter()
        .filter(|route| {
            route
                .store_id
                .as_deref()
                .is_none_or(|id| find_store(doc, id).is_none_or(|store| store.archived))
        })
        .map(|route| route.account.clone())
        .collect()
}
