//! The card purchases of the crypto module as spending (card-fx D13-D17). Each purchase becomes a payment value the
//! pure functions of spending already read (`classify_flow`, `flow_value`, `payment_cost`): built on first use by
//! `Books`, never stored, never fed to holdings, the ledger, taxes on coins or any list that edits
//! `doc.transactions`. Works from the model types, so this crate does not depend on the crypto module.
//!
//! * What it cost (D14): the coins that left, valued in USD at the market of the moment, minus the card's fee, which
//!   is the payment's fee; a purchase with an unpriced coin is valued by the card's `charged` instead.
//! * Category (D15): the user's own, else the last the user gave a purchase of the same shop, else a guess by MCC.
//! * Counted once (D16): a hidden purchase, and one the user pointed at a hand-made payment, are left out.
//! * A refund (D17) is a payment value too, listed in `refunds`: the reader subtracts it from the month it came back.

use std::collections::{HashMap, HashSet};

use kopek_base::Amount;
use kopek_base::time::secs_or_now;
use kopek_model::{
    AssetRef, CategoryGroup, Chain, CryptoAsset, CryptoDirection, CryptoOverride, CryptoPurchase,
    CryptoTx, Fee, KindDetails, PaymentTx, PriceStamp, PurchaseState, ReceiptAmount, Store,
    StoreKind, Transaction, TxMeta, VaultDoc,
};
use serde::{Deserialize, Serialize};

use crate::crypto_attach::{EffectivePurchase, PurchaseLens};
use crate::mcc::category_of_mcc;
use crate::rates::RateBook;

const USD: &str = "USD";

/// Whether a purchase of the module is counted as spending, and why not when it is not.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Counted {
    Yes,
    /// The user hid the operation.
    Hidden,
    /// The user pointed it at a hand-made payment: that payment is the one counted (D16).
    LinkedToPayment,
    /// No wallet shows the account.
    NoWallet,
    /// Neither the coins nor the card's charge have a value.
    NoValue,
    /// A business wallet: its purchases follow what its hand-made payments do, outside the household budget.
    BusinessWallet,
}

/// What is known about the purchase of one event, counted or not.
#[derive(Debug, Clone, PartialEq)]
pub struct PurchaseFact {
    /// The purchase as it stands: the source's with the user's price and shop laid over it.
    pub purchase: CryptoPurchase,
    pub price_from_user: bool,
    pub shop_from_user: bool,
    pub counted: Counted,
    /// The categories the budget uses for it (D15), none when none could be named.
    pub categories: Vec<String>,
    /// They were guessed (the shop's last one, the MCC), not given by the user.
    pub categories_guessed: bool,
}

/// The purchases of the module as spending, with what the reader needs to tell about them.
#[derive(Debug, Default, Clone)]
pub struct PurchaseSpending {
    /// The derived payments, oldest first; the id is the event's id.
    pub payments: Vec<Transaction>,
    /// Ids of the payments that are a refund: they lower spending instead of adding to it.
    pub refunds: HashSet<String>,
    /// Ids of the payments whose category was guessed (the shop's last one or the MCC), not given by the user.
    pub guessed: HashSet<String>,
    /// Ids of the purchases whose wallet is outside the budget (set aside, invested): the goods were bought, so they
    /// are spending all the same, and the same value comes back into the budget (D19). A business wallet or a loan
    /// is not here: its purchases follow what its hand-made payments do.
    pub outside_budget: HashSet<String>,
    /// Purchases left out because no wallet shows their account.
    pub unplaced: usize,
    /// Purchases left out because neither the coins nor the card's charge have a value.
    pub unvalued: usize,
    /// Every event that is a purchase, by event id, counted or not: what a row or a card of the operation reads.
    pub facts: HashMap<String, PurchaseFact>,
}

impl PurchaseSpending {
    /// The derived payment of an event, by id.
    pub fn payment(&self, id: &str) -> Option<&Transaction> {
        self.payments.iter().find(|tx| tx.meta().id == id)
    }
}

/// Whether the vault can hold a purchase at all: a source described one, or the user attached one. A vault without
/// them never builds the projection for a list of operations.
pub fn holds_purchases(doc: &VaultDoc) -> bool {
    doc.crypto_events
        .iter()
        .any(|event| event.purchase.is_some())
        || doc
            .crypto_overrides
            .iter()
            .any(|correction| correction.attached.is_some())
}

/// Builds the purchases of `doc`, valued with `book`.
pub fn project(doc: &VaultDoc, book: &RateBook) -> PurchaseSpending {
    let mut out = PurchaseSpending::default();
    let lens = PurchaseLens::new(doc);
    let mut events: Vec<(&CryptoTx, EffectivePurchase)> = doc
        .crypto_events
        .iter()
        .filter_map(|event| Some((event, lens.purchase_of(event)?)))
        .collect();
    events.sort_by_key(|(event, _)| (secs_or_now(&event.time), event.id.clone()));
    let shop_categories = last_category_by_shop(&events, &lens);
    for (event, effective) in events {
        let purchase = &effective.purchase;
        let record = lens.correction(&event.id);
        let (categories, guessed) = categories_of(doc, purchase, record, &shop_categories);
        let mut fact = PurchaseFact {
            purchase: purchase.clone(),
            price_from_user: effective.price_from_user,
            shop_from_user: effective.shop_from_user,
            counted: Counted::Yes,
            categories: categories.clone(),
            categories_guessed: guessed,
        };
        if let Some(reason) = counted_elsewhere(doc, record) {
            fact.counted = reason;
            out.facts.insert(event.id.clone(), fact);
            continue;
        }
        let Some(store) = wallet_of(doc, &event.account_id) else {
            out.unplaced += 1;
            fact.counted = Counted::NoWallet;
            out.facts.insert(event.id.clone(), fact);
            continue;
        };
        let store_id = store.id.as_str();
        let refund = purchase.state == PurchaseState::Refund;
        let Some(value) = value_of(book, event, purchase, refund) else {
            out.unvalued += 1;
            fact.counted = Counted::NoValue;
            out.facts.insert(event.id.clone(), fact);
            continue;
        };
        if store.business {
            fact.counted = Counted::BusinessWallet;
        }
        if guessed {
            out.guessed.insert(event.id.clone());
        }
        if refund {
            out.refunds.insert(event.id.clone());
        }
        if !store.in_budget() && !store.business && store.kind != StoreKind::Liability {
            out.outside_budget.insert(event.id.clone());
        }
        out.facts.insert(event.id.clone(), fact);
        out.payments.push(Transaction::Payment(payment_of(
            event, purchase, record, store_id, value, categories,
        )));
    }
    out
}

/// Why a purchase is left to something else: hidden, or pointed at a payment that exists (that payment is the one
/// counted, D16).
fn counted_elsewhere(doc: &VaultDoc, record: Option<&CryptoOverride>) -> Option<Counted> {
    let record = record?;
    if record.hidden {
        return Some(Counted::Hidden);
    }
    record
        .fiat_tx_id
        .as_deref()
        .is_some_and(|id| {
            doc.transactions
                .iter()
                .any(|tx| matches!(tx, Transaction::Payment(_)) && tx.meta().id == id)
        })
        .then_some(Counted::LinkedToPayment)
}

fn wallet_of<'doc>(doc: &'doc VaultDoc, account_id: &str) -> Option<&'doc Store> {
    doc.stores
        .iter()
        .find(|store| store.crypto_account_id.as_deref() == Some(account_id))
}

/// What the purchase cost: the paid asset, the principal amount (the fee not in it) and the card's fee.
struct Value {
    asset: AssetRef,
    amount: Amount,
    fee: Option<Fee>,
}

fn value_of(
    book: &RateBook,
    event: &CryptoTx,
    purchase: &CryptoPurchase,
    refund: bool,
) -> Option<Value> {
    let fee = purchase.fee.filter(|fee| fee.is_positive() && !refund);
    let fee_asset = fiat_asset(purchase.charged_currency.as_deref().unwrap_or(USD));
    let secs = secs_or_now(&event.time);
    let coins = coins_in_usd(book, event, refund, secs);
    if let Some(total) = coins.filter(|total| total.is_positive()) {
        let fee_usd = fee.and_then(|fee| book.convert(fee, &fee_asset.symbol, USD, secs));
        let amount = fee_usd.map_or(total, |fee| (total - fee).max(Amount::ZERO));
        let fee = fee_usd.map(|fee| paid_fee(fiat_asset(USD), fee));
        return Some(Value {
            asset: fiat_asset(USD),
            amount,
            fee,
        });
    }
    let charged = purchase
        .charged
        .or_else(|| Some(purchase.network_amount? + fee.unwrap_or(Amount::ZERO)))
        .filter(|charged| charged.is_positive())?;
    Some(Value {
        amount: (charged - fee.unwrap_or(Amount::ZERO)).max(Amount::ZERO),
        fee: fee.map(|fee| paid_fee(fee_asset.clone(), fee)),
        asset: fee_asset,
    })
}

fn paid_fee(asset: AssetRef, amount: Amount) -> Fee {
    Fee {
        asset,
        amount,
        price: PriceStamp::default(),
    }
}

fn fiat_asset(code: &str) -> AssetRef {
    let code = code.trim().to_uppercase();
    AssetRef::fiat(&code, &code)
}

/// The legs that moved (out for a purchase, in for a refund) valued in USD at `secs`; `None` when there is none or a
/// coin has no price (the whole purchase then goes by the card's charge, D14).
fn coins_in_usd(book: &RateBook, event: &CryptoTx, refund: bool, secs: i64) -> Option<Amount> {
    let wanted = if refund {
        CryptoDirection::In
    } else {
        CryptoDirection::Out
    };
    let mut total = Amount::ZERO;
    let mut any = false;
    for leg in event.legs.iter().filter(|leg| leg.direction == wanted) {
        total += leg_usd(book, &leg.asset, leg.amount.abs(), secs)?;
        any = true;
    }
    any.then_some(total)
}

fn leg_usd(book: &RateBook, asset: &CryptoAsset, amount: Amount, secs: i64) -> Option<Amount> {
    if let CryptoAsset::Token(token) = asset
        && token.chain == Chain::Fiat
    {
        let ticker = token.contract.to_uppercase();
        if kopek_model::is_usd_stablecoin(&format!("asset:{ticker}")) {
            return Some(amount);
        }
        return book.convert(amount, &ticker, USD, secs);
    }
    let price = book.price_at(&asset.key(), secs)?;
    amount.checked_mul(price)
}

fn normal_shop(shop: &str) -> String {
    shop.trim().to_lowercase()
}

/// The categories the user gave the latest purchase of each shop.
fn last_category_by_shop(
    events: &[(&CryptoTx, EffectivePurchase)],
    lens: &PurchaseLens<'_>,
) -> HashMap<String, Vec<String>> {
    let mut latest: HashMap<String, (i64, Vec<String>)> = HashMap::new();
    for (event, effective) in events {
        let shop = effective
            .purchase
            .shop
            .as_deref()
            .map(normal_shop)
            .filter(|shop| !shop.is_empty());
        let given = lens
            .correction(&event.id)
            .map(|record| &record.categories)
            .filter(|categories| !categories.is_empty());
        let (Some(shop), Some(given)) = (shop, given) else {
            continue;
        };
        let secs = secs_or_now(&event.time);
        if latest.get(&shop).is_none_or(|(known, _)| secs >= *known) {
            latest.insert(shop, (secs, given.clone()));
        }
    }
    latest
        .into_iter()
        .map(|(shop, (_, categories))| (shop, categories))
        .collect()
}

/// A category key the vault has and that is an expense (daily or fixed).
fn is_expense_key(doc: &VaultDoc, key: &str) -> bool {
    doc.categories.iter().any(|category| {
        category.key == key && matches!(category.group, CategoryGroup::Daily | CategoryGroup::Fixed)
    })
}

/// The categories of a purchase and whether they were guessed (D15).
fn categories_of(
    doc: &VaultDoc,
    purchase: &CryptoPurchase,
    record: Option<&CryptoOverride>,
    by_shop: &HashMap<String, Vec<String>>,
) -> (Vec<String>, bool) {
    if let Some(own) = record
        .map(|record| &record.categories)
        .filter(|own| !own.is_empty())
    {
        return (own.clone(), false);
    }
    let from_shop = purchase
        .shop
        .as_deref()
        .map(normal_shop)
        .and_then(|shop| by_shop.get(&shop))
        .filter(|keys| keys.iter().any(|key| is_expense_key(doc, key)));
    if let Some(keys) = from_shop {
        return (keys.clone(), true);
    }
    let from_mcc = purchase
        .mcc
        .as_deref()
        .and_then(category_of_mcc)
        .filter(|key| is_expense_key(doc, key));
    match from_mcc {
        Some(key) => (vec![key.to_string()], true),
        None => (Vec::new(), false),
    }
}

fn payment_of(
    event: &CryptoTx,
    purchase: &CryptoPurchase,
    record: Option<&CryptoOverride>,
    store_id: &str,
    value: Value,
    categories: Vec<String>,
) -> PaymentTx {
    let mut meta = TxMeta::new(
        record
            .and_then(|record| record.comment.as_deref())
            .unwrap_or(""),
    );
    meta.id.clone_from(&event.id);
    meta.timestamp.clone_from(&event.time);
    meta.categories = categories;
    meta.contact_id = record.and_then(|record| record.contact_id.clone());
    meta.receipt = receipt_of(purchase, &value.asset);
    PaymentTx {
        meta,
        store_id: store_id.to_string(),
        asset: value.asset,
        amount: value.amount,
        fee: value.fee,
        to: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
    }
}

/// The shop's price as the receipt; none when it is in the paid currency (no conversion happened, the rule V16).
fn receipt_of(purchase: &CryptoPurchase, paid: &AssetRef) -> Option<ReceiptAmount> {
    let amount = purchase.price.filter(|price| price.is_positive())?;
    let currency = purchase.price_currency.as_deref()?.trim().to_lowercase();
    (!currency.is_empty() && !currency.eq_ignore_ascii_case(&paid.symbol)).then_some(
        ReceiptAmount {
            amount,
            currency,
            estimated: false,
        },
    )
}
