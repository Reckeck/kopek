//! The card purchases of the crypto module as the screens read and change them (card-fx D12, D18, D20): what a row
//! and the card of an operation say about the purchase, attaching a purchase to an outgoing move, and the rows of a
//! drill-down. The rules are `kopek_money::crypto_attach` / `crypto_purchases`; nothing here creates an operation.

use std::collections::HashSet;

use chrono::{Days, NaiveDate};

use crate::Amount;
use crate::calendar::Calendar;
use crate::cryptotrack::service::operations::crypto_event_ref;
use crate::cryptotrack::validate::Validate;
use crate::error::{Error, Result};
use crate::ipc_contract::cryptotrack::purchases::{
    CardPurchaseRow, CryptoOpPurchase, CryptoPurchaseDetail, CryptoSetPurchaseInput,
    ListCardPurchasesInput, PurchaseSource,
};
use crate::model::cryptotrack::CryptoTx;
use crate::model::transaction::Transaction;
use crate::model::vault::{VaultDoc, now_iso};
use crate::money::books::Books;
use crate::money::crypto_attach::PurchaseLens;
use crate::money::crypto_purchases::PurchaseFact;
use crate::money::payment_cost::payment_cost;
use crate::money::tree::subtree_ids;
use crate::planning::budget::budget_currency;
use crate::planning::flows::{card_purchase_flows, card_purchase_value};
use crate::service::Session;
use crate::usecases::cryptotrack::operations::{own_correction, upsert_override};
use kopek_model::{AttachedPurchase, CategoryTree};

pub use crate::money::crypto_purchases::holds_purchases;

/// What a list row says about its purchase.
pub fn row_purchase(fact: &PurchaseFact) -> CryptoOpPurchase {
    let purchase = &fact.purchase;
    CryptoOpPurchase {
        shop: purchase.shop.clone(),
        price: purchase.price,
        price_currency: purchase.price_currency.clone(),
        state: purchase.state,
        city: purchase.city.clone(),
        categories_guessed: fact.categories_guessed,
        attached: fact.price_from_user,
    }
}

fn source_of(from_user: bool) -> PurchaseSource {
    if from_user {
        PurchaseSource::User
    } else {
        PurchaseSource::Source
    }
}

/// The whole purchase of an operation with what it cost, when the budget counts it.
pub fn purchase_detail(
    books: &Books<'_>,
    event: &CryptoTx,
    fact: &PurchaseFact,
) -> CryptoPurchaseDetail {
    let purchase = &fact.purchase;
    let cost = books
        .crypto_purchases()
        .payment(&event.id)
        .and_then(|payment| payment_cost(books, payment));
    CryptoPurchaseDetail {
        price: purchase.price,
        price_currency: purchase.price_currency.clone(),
        price_source: source_of(fact.price_from_user),
        network_amount: purchase.network_amount,
        fee: purchase.fee,
        charged: purchase.charged,
        charged_currency: purchase.charged_currency.clone(),
        shop: purchase.shop.clone(),
        shop_source: source_of(fact.shop_from_user),
        country: purchase.country.clone(),
        city: purchase.city.clone(),
        mcc: purchase.mcc.clone(),
        points: purchase.points,
        state: purchase.state,
        cost,
        categories: fact.categories.clone(),
        categories_guessed: fact.categories_guessed,
        counted: fact.counted,
    }
}

/// The attachment as it is stored: the currency and the shop trimmed, the shop dropped when blank.
fn normalized(purchase: &AttachedPurchase) -> AttachedPurchase {
    AttachedPurchase {
        price: purchase.price,
        price_currency: purchase.price_currency.trim().to_uppercase(),
        shop: purchase
            .shop
            .as_deref()
            .map(str::trim)
            .filter(|shop| !shop.is_empty())
            .map(str::to_string),
    }
}

/// Attach a purchase to an outgoing move of the module, or take it off. The event is never edited: the purchase lives
/// on the operation's correction, so a refetch keeps it. One transaction.
pub fn crypto_set_purchase(vault: &mut Session, input: &CryptoSetPurchaseInput) -> Result<()> {
    let now = now_iso();
    vault.transact(|tx| {
        let doc = tx.doc();
        let event = crypto_event_ref(doc, &input.event_id)?;
        let attached = input.purchase.as_ref().map(normalized);
        if let Some(attached) = &attached {
            attached.validate()?;
            if !PurchaseLens::new(doc).can_attach(event) {
                return Err(Error::InvalidInput(
                    "crypto: a purchase can be attached to an outgoing move only".into(),
                ));
            }
        }
        let mut fix = own_correction(doc, &input.event_id, &now);
        let stored = doc.crypto_overrides.iter().any(|have| have.id == fix.id);
        if attached.is_none() && (!stored || fix.attached.is_none()) {
            return Ok(());
        }
        fix.attached = attached;
        fix.updated_at.clone_from(&now);
        fix.validate()?;
        upsert_override(tx, fix)?;
        tx.touch();
        Ok(())
    })
}

/// The card purchases a budget figure counts, newest first: for a category (its subcategories with it), a wallet
/// (its sub-accounts with it) or the given events, in `from..=to` of the budget's `zone`. Each row is valued in the
/// budget currency by the budget's own flow, so the rows of a category and a month add up to the purchases' part of
/// the budget's figure, a refund negative.
pub fn list_card_purchases(
    books: &Books<'_>,
    input: &ListCardPurchasesInput,
    zone: &str,
) -> Result<Vec<CardPurchaseRow>> {
    let doc = books.doc();
    let (from, to) = (parse_day(&input.from)?, parse_day(&input.to)?);
    if from > to {
        return Err(Error::InvalidInput(
            "the period ends before it starts".into(),
        ));
    }
    let wallets = wallet_scope(doc, input.store_id.as_deref())?;
    let wanted: Option<HashSet<&str>> = input
        .ids
        .as_ref()
        .map(|ids| ids.iter().map(String::as_str).collect());
    let cal = Calendar::new(zone);
    let after = to.checked_add_days(Days::new(1)).unwrap_or(to);
    let currency = budget_currency(books);
    let base = books.base().to_string();
    let tree = CategoryTree::new(&doc.categories);
    let spending = books.crypto_purchases();
    let mut rows: Vec<(i64, CardPurchaseRow)> = Vec::new();
    for flow in card_purchase_flows(
        books,
        &cal,
        &currency,
        cal.start_of(from),
        cal.start_of(after),
    ) {
        let (Some(fact), Some(payment)) = (
            spending.facts.get(&flow.tx_id),
            spending.payment(&flow.tx_id),
        ) else {
            continue;
        };
        let store_id = payment_store(payment);
        let in_category = input.category.as_deref().is_none_or(|key| {
            if key.is_empty() {
                fact.categories.is_empty()
            } else {
                tree.covers(key, &fact.categories)
            }
        });
        let in_wallet = wallets.as_ref().is_none_or(|ids| ids.contains(&store_id));
        let named = wanted
            .as_ref()
            .is_none_or(|ids| ids.contains(flow.tx_id.as_str()));
        if !(in_category && in_wallet && named) {
            continue;
        }
        let secs = crate::time::unix_secs(&payment.meta().timestamp).unwrap_or_default();
        let value = flow.priced().then_some(flow.value);
        let value_base = if currency.eq_ignore_ascii_case(&base) {
            value
        } else {
            card_purchase_value(books, &cal, &base, payment)
        };
        rows.push((
            secs,
            row_of(
                doc,
                fact,
                payment,
                flow.date,
                Valued {
                    value,
                    currency: currency.clone(),
                    value_base,
                    refund: spending.refunds.contains(&flow.tx_id),
                },
            ),
        ));
    }
    rows.sort_by(|left, right| (right.0, &right.1.event_id).cmp(&(left.0, &left.1.event_id)));
    Ok(rows.into_iter().map(|(_, row)| row).collect())
}

/// What a row says the purchase is worth.
struct Valued {
    value: Option<Amount>,
    currency: String,
    value_base: Option<Amount>,
    refund: bool,
}

fn payment_store(payment: &Transaction) -> String {
    payment.store_ids().into_iter().next().unwrap_or_default()
}

fn row_of(
    doc: &VaultDoc,
    fact: &PurchaseFact,
    payment: &Transaction,
    day: NaiveDate,
    valued: Valued,
) -> CardPurchaseRow {
    let store_id = payment_store(payment);
    CardPurchaseRow {
        event_id: payment.meta().id.clone(),
        time: payment.meta().timestamp.clone(),
        day: day.to_string(),
        store_name: doc
            .stores
            .iter()
            .find(|store| store.id == store_id)
            .map(|store| store.name.clone())
            .unwrap_or_default(),
        store_id,
        shop: fact.purchase.shop.clone(),
        city: fact.purchase.city.clone(),
        categories: fact.categories.clone(),
        categories_guessed: fact.categories_guessed,
        price: fact.purchase.price,
        price_currency: fact.purchase.price_currency.clone(),
        value: valued.value,
        currency: valued.currency,
        value_base: valued.value_base,
        refund: valued.refund,
        state: fact.purchase.state,
    }
}

/// The rows of derived card payments a list shows among the vault's operations (purchases-journal J1): each valued as
/// the budget values it (`card_purchase_value`), in the budget currency and in the base one, the day in `zone`.
pub fn purchase_rows(
    books: &Books<'_>,
    payments: &[&Transaction],
    zone: &str,
) -> Vec<CardPurchaseRow> {
    if payments.is_empty() {
        return Vec::new();
    }
    let doc = books.doc();
    let cal = Calendar::new(zone);
    let currency = budget_currency(books);
    let base = books.base().to_string();
    let spending = books.crypto_purchases();
    payments
        .iter()
        .filter_map(|payment| {
            let fact = spending.facts.get(&payment.meta().id)?;
            let value = card_purchase_value(books, &cal, &currency, payment);
            let value_base = if currency.eq_ignore_ascii_case(&base) {
                value
            } else {
                card_purchase_value(books, &cal, &base, payment)
            };
            let day = cal.date_of(kopek_base::time::secs_or_now(&payment.meta().timestamp));
            Some(row_of(
                doc,
                fact,
                payment,
                day,
                Valued {
                    value,
                    currency: currency.clone(),
                    value_base,
                    refund: spending.refunds.contains(&payment.meta().id),
                },
            ))
        })
        .collect()
}

fn parse_day(raw: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d")
        .map_err(|_| Error::InvalidInput(format!("a date must look like YYYY-MM-DD: {raw}")))
}

fn wallet_scope(doc: &VaultDoc, store_id: Option<&str>) -> Result<Option<HashSet<String>>> {
    let Some(id) = store_id else {
        return Ok(None);
    };
    if !doc.stores.iter().any(|store| store.id == id) {
        return Err(Error::Missing(format!("store {id}")));
    }
    let mut scope: HashSet<String> = subtree_ids(doc, id).into_iter().collect();
    scope.insert(id.to_string());
    Ok(Some(scope))
}
