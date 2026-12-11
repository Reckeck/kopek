//! Booking the accrual of a cashback against its purchase (receipt-tax-cashback D8, D9): an income in `cashback`
//! carrying `cashback_for` when it has arrived, an expected item carrying `purchase_tx_id` while it is awaited. A
//! purchase saved together with its cashback line is one action with one undo.

use crate::error::{Error, Result};
use crate::ipc_contract::{CashbackBooked, CashbackBooking, ExpectedInput, PurchaseWithCashback};
use crate::service::Session;
use crate::usecases::money::stores::rebase_and_commit;
use crate::usecases::money::transactions::{
    CreationRules, add_transaction, add_transaction_ruled, delete_transaction,
};
use crate::usecases::planning::expected::create_expected;
use kopek_model::{
    ExpectedItem, ExpectedKind, KindDetails, PriceStamp, TopupTx, Transaction, TxMeta,
};
use kopek_money::cashback::{expected_window, rule_owner};
use kopek_money::interest::calendar_of;

/// The category every accrual is booked in.
pub(crate) const CASHBACK_CATEGORY: &str = "cashback";
/// Days after the purchase an accrual is expected when neither the user nor the card rule says.
const DEFAULT_DELAY_DAYS: u32 = 14;

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn purchase_of(vault: &Session, id: &str) -> Result<Transaction> {
    vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == id && matches!(tx, Transaction::Payment(_)))
        .cloned()
        .ok_or_else(|| Error::NotFound(format!("purchase {id}")))
}

/// The refusals of a booking, before anything is written: a positive sum on an own live account that holds the asset.
fn check_booking(vault: &Session, booking: &CashbackBooking) -> Result<()> {
    if !booking.amount.is_positive() {
        return Err(invalid("the cashback must be above zero"));
    }
    let store = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == booking.store_id && !store.archived)
        .ok_or_else(|| invalid("the cashback must arrive on one of your accounts"))?;
    if !store.binding.admits(&booking.asset) {
        return Err(invalid("that account does not hold the cashback asset"));
    }
    Ok(())
}

/// The income an arrived accrual becomes: category `cashback`, linked to the purchase, attributed to the card.
pub(crate) fn link_to_purchase(tx: &mut Transaction, purchase: &Transaction) {
    let meta = tx.meta_mut();
    meta.cashback_for = Some(purchase.meta().id.clone());
    if meta.categories.is_empty() {
        meta.categories = vec![CASHBACK_CATEGORY.into()];
    }
    if let (Transaction::Topup(topup), Some(store_id)) = (tx, purchase.primary_store_id()) {
        topup.details.source_store_id = Some(store_id.to_string());
    }
}

fn arrived_income(
    purchase: &Transaction,
    booking: &CashbackBooking,
    at: Option<&str>,
) -> Transaction {
    let mut meta = TxMeta::new("");
    if let Some(moment) = at {
        meta.timestamp = moment.to_string();
    }
    let mut income = Transaction::Topup(TopupTx {
        meta,
        store_id: booking.store_id.clone(),
        asset: booking.asset.clone(),
        amount: booking.amount,
        fee: None,
        from: None,
        details: KindDetails::default(),
        price: PriceStamp::default(),
        parts: Vec::new(),
        distribution: None,
    });
    link_to_purchase(&mut income, purchase);
    income
}

/// The expected item of an accrual that has not arrived: the window the user gave, else the card rule's delay ± 5 days.
fn awaited_input(
    vault: &Session,
    purchase: &Transaction,
    booking: &CashbackBooking,
) -> Result<ExpectedInput> {
    let delay = purchase
        .primary_store_id()
        .and_then(|store| rule_owner(&vault.doc, store))
        .map_or(DEFAULT_DELAY_DAYS, |(_, rule)| rule.delay_days.max(1));
    let window = expected_window(&calendar_of(&vault.doc), &purchase.meta().timestamp, delay)
        .ok_or_else(|| invalid("the purchase has no date"))?;
    Ok(ExpectedInput {
        kind: ExpectedKind::Income,
        from: None,
        to_store_id: booking.store_id.clone(),
        asset: booking.asset.clone(),
        amount: booking.amount,
        earliest: booking.earliest.clone().unwrap_or(window.earliest),
        latest: booking.latest.clone().unwrap_or(window.latest),
        state: None,
        reserve: Some(false),
        purchase_tx_id: Some(purchase.meta().id.clone()),
        note: String::new(),
    })
}

/// Write the booking of `purchase`: the income now, or the expected item.
fn book_for(
    vault: &mut Session,
    purchase: &Transaction,
    booking: &CashbackBooking,
    arrived_at: Option<&str>,
    purchase_created: bool,
) -> Result<CashbackBooked> {
    check_booking(vault, booking)?;
    let purchase_id = purchase.meta().id.clone();
    if booking.arrived {
        let income = add_transaction(vault, arrived_income(purchase, booking, arrived_at))?;
        return Ok(CashbackBooked {
            purchase_id,
            purchase_created,
            transaction: Some(income),
            expected: None,
        });
    }
    let input = awaited_input(vault, purchase, booking)?;
    let item = create_expected(vault, input)?;
    Ok(CashbackBooked {
        purchase_id,
        purchase_created,
        transaction: None,
        expected: Some(item),
    })
}

/// The cashback of a purchase that is already saved (the card's «Добавить кэшбэк»).
pub fn book_cashback(
    vault: &mut Session,
    purchase_id: &str,
    booking: &CashbackBooking,
) -> Result<CashbackBooked> {
    let purchase = purchase_of(vault, purchase_id)?;
    book_for(vault, &purchase, booking, None, false)
}

/// A purchase and its cashback line in one action: when the line cannot be booked, the purchase is not kept. An
/// arrived cashback carries the purchase's own moment.
pub fn add_purchase_with_cashback(
    vault: &mut Session,
    tx: Transaction,
    property_id: Option<&str>,
    rules: &CreationRules,
    booking: Option<&CashbackBooking>,
) -> Result<PurchaseWithCashback> {
    if let Some(line) = booking {
        check_booking(vault, line)?;
    }
    let purchase = add_transaction_ruled(vault, tx, property_id, rules)?;
    let Some(line) = booking else {
        return Ok(PurchaseWithCashback {
            purchase,
            booked: None,
        });
    };
    let moment = purchase.meta().timestamp.clone();
    match book_for(vault, &purchase, line, Some(&moment), true) {
        Ok(booked) => Ok(PurchaseWithCashback {
            purchase,
            booked: Some(booked),
        }),
        Err(err) => {
            delete_transaction(vault, &purchase.meta().id)?;
            Err(err)
        }
    }
}

/// The undo of a booking: the income or the expected item goes, and the purchase too when the same action made it.
/// What is already gone is skipped.
pub fn undo_cashback_booking(vault: &mut Session, booked: &CashbackBooked) -> Result<()> {
    if let Some(income) = &booked.transaction
        && vault
            .doc
            .transactions
            .iter()
            .any(|tx| tx.meta().id == income.meta().id)
    {
        delete_transaction(vault, &income.meta().id)?;
    }
    if let Some(item) = &booked.expected
        && vault.doc.expected.iter().any(|stored| stored.id == item.id)
    {
        vault.transact(|tx| tx.collection::<ExpectedItem>().remove(&item.id).map(|_| ()))?;
    }
    if booked.purchase_created
        && vault
            .doc
            .transactions
            .iter()
            .any(|tx| tx.meta().id == booked.purchase_id)
    {
        delete_transaction(vault, &booked.purchase_id)?;
    }
    Ok(())
}

/// Set or clear the purchase an income is the cashback of, leaving everything else of it as it is.
pub(crate) fn set_cashback_link(
    vault: &mut Session,
    tx_id: &str,
    purchase_id: Option<String>,
) -> Result<Transaction> {
    let index = vault
        .doc
        .transactions
        .iter()
        .position(|tx| tx.meta().id == tx_id && matches!(tx, Transaction::Topup(_)))
        .ok_or_else(|| Error::NotFound(format!("income {tx_id}")))?;
    vault.run(|run| {
        run.doc_mut().transactions[index].meta_mut().cashback_for = purchase_id;
        Ok(())
    })?;
    rebase_and_commit(vault)?;
    Ok(vault.doc.transactions[index].clone())
}

/// «Отвязать»: the income stays as an ordinary cashback income, no longer netted against a purchase.
pub fn unlink_cashback(vault: &mut Session, tx_id: &str) -> Result<Transaction> {
    set_cashback_link(vault, tx_id, None)
}
