//! The purchase of a property as one operation (owner Q94): the price and
//! the day it was bought are the operation's, so the valuation, the journal
//! and the property's «Операции» read one record. Without a wallet the
//! purchase is an opening top-up of the thing (no money moves); from a wallet
//! it is an exchange of the wallet's money for the thing. Recording again
//! edits the operation already there: a property has one purchase.

use crate::Amount;
use crate::error::{Error, Result};
use crate::model::store::{AssetRef, PropertyInfo, StoreKind};
use crate::model::transaction::{
    AccountRef, ConvertSide, ConvertTx, KindDetails, PriceStamp, TopupTx, Transaction, TxMeta,
};
use crate::model::vault::VaultDoc;
use crate::service::Session;

/// What the purchase was: its price in `currency`, its day (`YYYY-MM-DD`)
/// and the wallet it was paid from (`None` = not taken from any wallet).
#[derive(Debug, Clone, PartialEq)]
pub struct PurchaseForm {
    pub price: Amount,
    pub currency: String,
    pub date: String,
    pub from_store_id: Option<String>,
}

/// The purchase operation of a property: the first one that brought the
/// thing in, linked to it or booked on it.
pub fn purchase_tx_id(doc: &VaultDoc, store_id: &str) -> Option<String> {
    doc.transactions
        .iter()
        .filter(|tx| brings_thing_into(tx, store_id))
        .min_by(|left, right| left.meta().timestamp.cmp(&right.meta().timestamp))
        .map(|tx| tx.meta().id.clone())
}

fn brings_thing_into(tx: &Transaction, store_id: &str) -> bool {
    match tx {
        Transaction::Topup(inner) => inner.store_id == store_id,
        Transaction::Convert(inner) => inner.to.account.store_id() == Some(store_id),
        _ => false,
    }
}

/// Record the purchase of a property, or edit the one already there. The
/// property's own purchase fields follow, so the card and the valuation read
/// the same price. Returns the operation's id.
pub fn record_property_purchase(
    vault: &mut Session,
    store_id: &str,
    form: PurchaseForm,
) -> Result<String> {
    let store = crate::money::tree::find_store(&vault.doc, store_id)
        .filter(|store| store.kind == StoreKind::Property)
        .ok_or_else(|| Error::InvalidInput("a purchase is recorded only on a property".into()))?
        .clone();
    if store.property.as_ref().is_some_and(PropertyInfo::is_rented) {
        return Err(Error::InvalidInput(
            "a rented home is not bought: it has no purchase".into(),
        ));
    }
    if !form.price.is_positive() {
        return Err(Error::InvalidInput(
            "the purchase price must be above zero".into(),
        ));
    }
    let currency = form.currency.trim().to_lowercase();
    if currency.is_empty() {
        return Err(Error::InvalidInput("the purchase needs a currency".into()));
    }
    let timestamp = format!("{}T12:00:00Z", form.date.trim());
    let existing = purchase_tx_id(&vault.doc, store_id);
    let stored = existing.as_deref().and_then(|id| {
        vault
            .doc
            .transactions
            .iter()
            .find(|tx| tx.meta().id == id)
            .cloned()
    });
    let thing = stored
        .as_ref()
        .and_then(thing_of)
        .unwrap_or_else(|| thing_for(&store.id, &store.name));
    let mut meta = stored
        .as_ref()
        .map(|tx| tx.meta().clone())
        .unwrap_or_else(|| TxMeta::new(&store.name));
    meta.timestamp = timestamp;
    let tx = purchase_tx(meta, store_id, thing, &form, &currency);
    let saved = match existing {
        Some(id) => crate::usecases::money::transactions::update_transaction_for(
            vault,
            &id,
            tx,
            Some(store_id),
        )?,
        None => {
            crate::usecases::money::transactions::add_transaction_for(vault, tx, Some(store_id))?
        }
    };
    vault.transact(|run| {
        if let Some(info) = run
            .doc_mut()
            .stores
            .iter_mut()
            .find(|row| row.id == store_id)
            .and_then(|row| row.property.as_mut())
        {
            info.purchase_price = Some(form.price);
            info.purchased_at = Some(form.date.trim().to_string());
            info.currency.clone_from(&currency);
        }
        Ok(())
    })?;
    Ok(saved.meta().id.clone())
}

/// A new property whose form named a purchase price: the account and its
/// purchase operation (Q94), paid from `from_store_id` or not taken from any
/// wallet. No price: only the account.
pub fn create_property_with_purchase(
    vault: &mut Session,
    (name, color, note): (&str, &str, &str),
    extras: crate::service::StoreExtras,
    from_store_id: Option<String>,
) -> Result<crate::model::store::Store> {
    let mut extras = extras;
    extras.property = extras.property.map(PropertyInfo::normalized);
    let purchase = extras.property.as_ref().and_then(|info| {
        let price = info.purchase_price.filter(|price| price.is_positive())?;
        Some(PurchaseForm {
            price,
            currency: info.currency.clone(),
            date: info
                .purchased_at
                .clone()
                .filter(|day| !day.trim().is_empty())
                .unwrap_or_else(|| crate::model::vault::now_iso()[..10].to_string()),
            from_store_id,
        })
    });
    let store = crate::usecases::money::stores::create_store_with(
        vault,
        name,
        StoreKind::Property,
        color,
        note,
        None,
        extras,
    )?;
    if let Some(form) = purchase
        && let Err(err) = record_property_purchase(vault, &store.id, form)
    {
        crate::usecases::money::stores::take_back_new_store(vault, &store.id).ok();
        return Err(err);
    }
    Ok(crate::money::tree::find_store(&vault.doc, &store.id)
        .cloned()
        .unwrap_or(store))
}

fn thing_of(tx: &Transaction) -> Option<AssetRef> {
    match tx {
        Transaction::Topup(inner) => Some(inner.asset.clone()),
        Transaction::Convert(inner) => Some(inner.to.asset.clone()),
        _ => None,
    }
}

/// The thing a property holds when nothing brought it in yet: one of a kind,
/// named after the property.
fn thing_for(store_id: &str, name: &str) -> AssetRef {
    let code: String = store_id
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .take(8)
        .collect::<String>()
        .to_uppercase();
    let symbol = format!("OBJ{code}");
    AssetRef {
        symbol: symbol.clone(),
        name: name.trim().to_string(),
        coingecko_id: None,
        chain: None,
        contract: None,
        quote: symbol,
    }
}

fn purchase_tx(
    meta: TxMeta,
    store_id: &str,
    thing: AssetRef,
    form: &PurchaseForm,
    currency: &str,
) -> Transaction {
    let stamp = PriceStamp {
        price_base: Some(form.price),
        price_base_currency: Some(currency.to_string()),
        ..PriceStamp::default()
    };
    match &form.from_store_id {
        Some(wallet) => Transaction::Convert(ConvertTx {
            meta,
            from: ConvertSide {
                account: AccountRef::Store(wallet.clone()),
                asset: AssetRef::fiat(currency, currency),
                amount: form.price,
                price: PriceStamp::default(),
            },
            to: ConvertSide {
                account: AccountRef::Store(store_id.to_string()),
                asset: thing,
                amount: Amount::from(1),
                price: stamp,
            },
            fee: None,
            rate_override: None,
            to_parts: Vec::new(),
        }),
        None => {
            let mut meta = meta;
            if meta.categories.is_empty() {
                meta.categories = vec!["opening_balance".to_string()];
            }
            Transaction::Topup(TopupTx {
                parts: Vec::new(),
                distribution: None,
                meta,
                store_id: store_id.to_string(),
                asset: thing,
                amount: Amount::from(1),
                fee: None,
                from: None,
                details: KindDetails {
                    unit_price: Some(form.price),
                    ..KindDetails::default()
                },
                price: stamp,
            })
        }
    }
}

#[cfg(test)]
#[path = "property_purchase_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "property_rented_tests.rs"]
mod rented_tests;
