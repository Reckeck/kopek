//! Bank notifications in the vault (spec bank-push): what the phone captured becomes items of the inbox, and
//! an item becomes an operation only when the user confirms it.
//!
//! Nothing here logs a text. The text of a notification lives no longer than its item waits.

use kopek_bankpush::{BankRules, Capture, Outcome, names_sum, parse};
use kopek_model::{
    AccountRef, BANK_INBOX_DAYS, BankCard, BankInboxItem, BankItemState, BankMove,
    BankPushSettings, BankText, MAX_BANK_INBOX, Transaction, VaultDoc, iso_to_millis, unix_to_iso,
};
use sha2::{Digest, Sha256};

use crate::error::{Error, Result};
use crate::service::Session;
use crate::usecases::bank_rules;
use crate::usecases::money::transactions::{CreationRules, add_transaction_ruled};

const DAY_MS: i64 = 86_400_000;

/// How many of the latest payments to a shop say its category, and how many have to agree.
const SHOP_PAYMENTS: usize = 5;
const SHOP_AGREE: usize = 2;

/// A notification as the listener handed it over.
#[derive(Clone)]
pub struct Captured {
    pub package: String,
    /// The notification's own key on the phone.
    pub key: String,
    /// When it was posted, milliseconds since 1970.
    pub posted_ms: i64,
    pub capture: Capture,
}

/// What became of a batch. Counts only: it may be logged.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct IngestReport {
    /// Operations that wait for review.
    pub added: u32,
    /// Texts no rule reads; they wait too.
    pub unparsed: u32,
    /// Adverts, one-time codes, texts without a sum, apps that are off: nothing was stored.
    pub dropped: u32,
    /// Delivered before.
    pub repeated: u32,
}

/// The same delivery gives the same id, whenever it is read again.
fn capture_id(captured: &Captured) -> String {
    let mut digest = Sha256::new();
    for part in [captured.package.as_str(), captured.key.as_str()] {
        digest.update((part.len() as u64).to_le_bytes());
        digest.update(part.as_bytes());
    }
    digest.update(captured.posted_ms.to_le_bytes());
    digest.finalize()[..16]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn text_of(capture: &Capture) -> BankText {
    BankText {
        title: capture.title.clone(),
        text: capture.text.clone(),
        big_text: capture.big_text.clone(),
    }
}

pub fn capture_of(text: &BankText) -> Capture {
    Capture {
        title: text.title.clone(),
        text: text.text.clone(),
        big_text: text.big_text.clone(),
    }
}

/// Reads the waiting texts again, as the rules may have changed since: those no rule could read, and with `bank`
/// every one of that bank.
pub(super) fn reread(doc: &mut VaultDoc, rules: &[BankRules], bank: Option<&str>) {
    doc.bank_inbox.retain_mut(|item| {
        let again = match bank {
            Some(bank) => item.bank == bank,
            None => item.operation.is_none(),
        };
        if item.state != BankItemState::Pending || !again {
            return true;
        }
        let bank = rules.iter().find(|bank| bank.bank() == item.bank);
        let (Some(bank), Some(text)) = (bank, &item.text) else {
            return true;
        };
        item.operation = match parse(bank, &capture_of(text)) {
            Outcome::Operation(operation) => Some(*operation),
            Outcome::Unparsed => None,
            Outcome::Ignored | Outcome::Secret => return false,
        };
        true
    });
}

/// Drops what is past its time: a reviewed item is forgotten, a waiting one loses its text, and a waiting
/// one that was only a text goes with it.
fn expire(doc: &mut VaultDoc, now_ms: i64) {
    let oldest = now_ms - BANK_INBOX_DAYS * DAY_MS;
    doc.bank_inbox.retain_mut(|item| {
        if iso_to_millis(&item.posted_at) >= oldest {
            return true;
        }
        item.text = None;
        item.state == BankItemState::Pending && item.operation.is_some()
    });
    let mut extra = doc.bank_inbox.len().saturating_sub(MAX_BANK_INBOX);
    for waiting in [false, true] {
        doc.bank_inbox.retain(|item| {
            let goes = extra > 0 && (item.state == BankItemState::Pending) == waiting;
            extra -= usize::from(goes);
            !goes
        });
    }
}

/// Takes a batch from the phone into the inbox. `rules` are the apps it can read, of them only those switched on
/// count. A text no rule reads that names no sum is not kept: any app can be added, a chat too.
pub fn ingest(
    vault: &mut Session,
    captured: &[Captured],
    rules: &[BankRules],
    now_ms: i64,
) -> Result<IngestReport> {
    let mut report = IngestReport::default();
    if captured.is_empty() && vault.doc.bank_inbox.is_empty() {
        return Ok(report);
    }
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        reread(doc, rules, None);
        for one in captured {
            let bank = rules.iter().find(|bank| {
                bank.owns(&one.package) && doc.bank_push.banks.iter().any(|on| on == bank.bank())
            });
            let Some(bank) = bank.filter(|_| one.posted_ms >= now_ms - BANK_INBOX_DAYS * DAY_MS)
            else {
                report.dropped += 1;
                continue;
            };
            let id = capture_id(one);
            if doc.bank_inbox.iter().any(|item| item.id == id) {
                report.repeated += 1;
                continue;
            }
            let operation = match parse(bank, &one.capture) {
                Outcome::Operation(operation) => Some(*operation),
                Outcome::Unparsed if names_sum(&one.capture) => None,
                Outcome::Unparsed | Outcome::Ignored | Outcome::Secret => {
                    report.dropped += 1;
                    continue;
                }
            };
            match operation {
                Some(_) => report.added += 1,
                None => report.unparsed += 1,
            }
            doc.bank_inbox.push(BankInboxItem {
                id,
                bank: bank.bank().to_string(),
                posted_at: unix_to_iso(one.posted_ms.div_euclid(1000)),
                state: BankItemState::Pending,
                operation,
                text: Some(text_of(&one.capture)),
                tx_id: None,
            });
        }
        expire(doc, now_ms);
        Ok(())
    })?;
    Ok(report)
}

pub fn settings(vault: &Session) -> &BankPushSettings {
    &vault.doc.bank_push
}

/// Switches banks on and off. An unknown bank is refused: nothing would read it.
pub fn set_settings(vault: &mut Session, settings: BankPushSettings) -> Result<()> {
    let apps = bank_rules::rules_of(&vault.doc);
    let known = |id: &String| apps.iter().any(|app| app.bank() == id);
    if let Some(unknown) = settings.banks.iter().find(|id| !known(id)) {
        return Err(Error::Missing(format!("bank {unknown}")));
    }
    vault.transact(|tx| {
        tx.doc_mut().bank_push = settings;
        Ok(())
    })
}

/// The inbox, newest first.
pub fn inbox(vault: &Session) -> Vec<BankInboxItem> {
    let mut items = vault.doc.bank_inbox.clone();
    items.sort_by(|left, right| right.posted_at.cmp(&left.posted_at));
    items
}

/// The digits of the item's card, empty when the notification names none.
fn mask_of(item: &BankInboxItem) -> &str {
    item.operation
        .as_ref()
        .and_then(|operation| operation.mask.as_deref())
        .unwrap_or_default()
}

/// The account of an item: its card's, else the bank's account for notifications without a card.
pub fn account_of<'doc>(doc: &'doc VaultDoc, item: &BankInboxItem) -> Option<&'doc str> {
    let mask = mask_of(item);
    doc.bank_cards
        .iter()
        .find(|card| card.bank == item.bank && card.mask == mask)
        .map(|card| card.store_id.as_str())
}

/// The categories the user gives the item's shop: those of the latest payments to it, when there are at least
/// [`SHOP_AGREE`] and none of them differs. Nothing is stored for it, so it follows every edit of the operations.
pub fn usual_categories(doc: &VaultDoc, item: &BankInboxItem) -> Vec<String> {
    let shop = match &item.operation {
        Some(operation) if operation.kind == BankMove::Expense => operation.merchant.as_deref(),
        _ => None,
    };
    let Some(shop) = shop.map(shop_key).filter(|key| !key.is_empty()) else {
        return Vec::new();
    };
    let mut payments: Vec<_> = doc
        .transactions
        .iter()
        .filter_map(|tx| match tx {
            Transaction::Payment(payment) => match &payment.to {
                Some(AccountRef::Raw(name)) if shop_key(name) == shop => Some(&payment.meta),
                _ => None,
            },
            _ => None,
        })
        .collect();
    payments.sort_by(|left, right| right.timestamp.cmp(&left.timestamp));
    payments.truncate(SHOP_PAYMENTS);
    match payments.first() {
        Some(latest)
            if payments.len() >= SHOP_AGREE
                && payments
                    .iter()
                    .all(|one| one.categories == latest.categories) =>
        {
            latest.categories.clone()
        }
        _ => Vec::new(),
    }
}

fn shop_key(name: &str) -> String {
    name.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// The operation already in the vault that the item tells about: the same account, sum, currency and direction,
/// at most a day apart, and no other item's. Several that fit are none: which one is the user's to say.
pub fn recorded<'doc>(doc: &'doc VaultDoc, item: &BankInboxItem) -> Option<&'doc Transaction> {
    let operation = item.operation.as_ref()?;
    let store_id = account_of(doc, item)?;
    let incoming = is_incoming(operation.kind);
    let day = |iso: &str| iso_to_millis(iso).div_euclid(DAY_MS);
    let posted = day(&item.posted_at);
    let mut fitting = doc.transactions.iter().filter(|tx| {
        (day(&tx.meta().timestamp) - posted).abs() <= 1
            && tx.legs().iter().any(|leg| {
                leg.store_id == store_id
                    && leg.amount.abs() == operation.amount
                    && leg.amount.is_positive() == incoming
                    && leg.asset.symbol.eq_ignore_ascii_case(&operation.currency)
            })
            && !doc
                .bank_inbox
                .iter()
                .any(|other| other.tx_id.as_deref() == Some(tx.meta().id.as_str()))
    });
    let found = fitting.next()?;
    fitting.next().is_none().then_some(found)
}

fn is_incoming(kind: BankMove) -> bool {
    matches!(
        kind,
        BankMove::Income | BankMove::Refund | BankMove::TransferIn
    )
}

fn waiting<'doc>(doc: &'doc mut VaultDoc, id: &str) -> Result<&'doc mut BankInboxItem> {
    let item = doc
        .bank_inbox
        .iter_mut()
        .find(|item| item.id == id)
        .ok_or_else(|| Error::Missing("bank notification".into()))?;
    if item.state != BankItemState::Pending {
        return Err(Error::InvalidInput(
            "the bank notification is already reviewed".into(),
        ));
    }
    Ok(item)
}

/// Books the operation the user confirmed and deletes the notification's text.
pub fn confirm(
    vault: &mut Session,
    id: &str,
    tx: Transaction,
    property_id: Option<&str>,
    rules: &CreationRules,
) -> Result<Transaction> {
    waiting(&mut vault.doc, id)?;
    let booked = add_transaction_ruled(vault, tx, property_id, rules)?;
    settle(vault, id, &booked)?;
    Ok(booked)
}

/// Says that an operation already in the vault is the one the bank told about: it was typed by hand, or saved
/// together with its cashback or its distribution.
pub fn attach(vault: &mut Session, id: &str, tx_id: &str) -> Result<()> {
    let booked = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == tx_id)
        .cloned()
        .ok_or_else(|| Error::Missing(format!("transaction {tx_id}")))?;
    if vault
        .doc
        .bank_inbox
        .iter()
        .any(|item| item.id != id && item.tx_id.as_deref() == Some(tx_id))
    {
        return Err(Error::InvalidInput(
            "the operation belongs to another bank notification".into(),
        ));
    }
    settle(vault, id, &booked)
}

/// Closes an item with its operation and remembers which account the card pays from, if nobody said it yet.
fn settle(vault: &mut Session, id: &str, booked: &Transaction) -> Result<()> {
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        let item = waiting(doc, id)?;
        item.state = BankItemState::Booked;
        item.text = None;
        item.tx_id = Some(booked.meta().id.clone());
        let item = item.clone();
        if account_of(doc, &item).is_none()
            && let Some(store_id) = own_store(&item, booked)
        {
            doc.bank_cards.push(BankCard {
                bank: item.bank.clone(),
                mask: mask_of(&item).into(),
                store_id,
            });
        }
        Ok(())
    })
}

/// The account the bank spoke about: where the money came to for an income, where it left for the rest.
fn own_store(item: &BankInboxItem, booked: &Transaction) -> Option<String> {
    let incoming = item
        .operation
        .as_ref()
        .is_some_and(|operation| is_incoming(operation.kind));
    let legs = booked.legs();
    let side = |positive: bool| {
        legs.iter()
            .find(|leg| {
                if positive {
                    leg.amount.is_positive()
                } else {
                    leg.amount.is_negative()
                }
            })
            .map(|leg| leg.store_id.clone())
    };
    match item.operation {
        Some(_) => side(incoming),
        None => side(false).or_else(|| side(true)),
    }
}

/// The user does not want the item; its text is deleted.
pub fn ignore(vault: &mut Session, id: &str) -> Result<()> {
    vault.transact(|tx| {
        let item = waiting(tx.doc_mut(), id)?;
        item.state = BankItemState::Ignored;
        item.text = None;
        Ok(())
    })
}

/// Puts a reviewed item back: undo of [`ignore`], of [`confirm`] once its operation is gone, and with `detach` of
/// [`attach`], whose operation was there before and stays. The text was deleted with the review, so the caller
/// gives back the one it still shows.
pub fn reopen(vault: &mut Session, id: &str, text: Option<BankText>, detach: bool) -> Result<()> {
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        let index = doc
            .bank_inbox
            .iter()
            .position(|item| item.id == id)
            .ok_or_else(|| Error::Missing("bank notification".into()))?;
        let booked = doc.bank_inbox[index]
            .tx_id
            .as_ref()
            .is_some_and(|tx_id| doc.transactions.iter().any(|tx| &tx.meta().id == tx_id));
        if booked && !detach {
            return Err(Error::InvalidInput(
                "the operation of the bank notification is still there".into(),
            ));
        }
        let item = &mut doc.bank_inbox[index];
        item.state = BankItemState::Pending;
        item.tx_id = None;
        item.text = text;
        Ok(())
    })
}

/// Says which account a card pays from; `None` forgets it. Booked operations stay as they are.
pub fn set_card(vault: &mut Session, bank: &str, mask: &str, store_id: Option<&str>) -> Result<()> {
    if let Some(store_id) = store_id
        && !vault.doc.stores.iter().any(|store| store.id == store_id)
    {
        return Err(Error::Missing(format!("store {store_id}")));
    }
    vault.transact(|tx| {
        let cards = &mut tx.doc_mut().bank_cards;
        cards.retain(|card| card.bank != bank || card.mask != mask);
        if let Some(store_id) = store_id {
            cards.push(BankCard {
                bank: bank.into(),
                mask: mask.into(),
                store_id: store_id.into(),
            });
        }
        Ok(())
    })
}

/// Deletes everything notifications brought: the inbox and the cards. The operations booked from them stay, and so
/// do the user's apps and rules.
pub fn wipe(vault: &mut Session) -> Result<()> {
    vault.transact(|tx| {
        let doc = tx.doc_mut();
        doc.bank_inbox.clear();
        doc.bank_cards.clear();
        Ok(())
    })
}

#[cfg(test)]
#[path = "bank_push_tests.rs"]
mod tests;
