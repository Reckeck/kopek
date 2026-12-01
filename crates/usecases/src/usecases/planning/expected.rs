//! Planned and in-transit money (redesign v3.4, ADR 06): list, create, edit and move between the open states. Arrival
//! (`settle_expected`, booking the operation) is a later row; here an item is planned, in transit, cancelled or
//! reopened. Each write is one `vault.transact`.

use chrono::NaiveDate;

use crate::error::{Error, Result};
use crate::ipc_contract::{
    AssetAmount, ExpectedInput, ExpectedView, InTransitSummary, MatchExpectedInput,
    SettleExpectedInput, SettledExpected, StoreInTransit,
};
use crate::model::vault::now_iso;
use crate::service::Session;
use crate::usecases::money::cashback_booking::{
    CASHBACK_CATEGORY, link_to_purchase, set_cashback_link,
};
use crate::usecases::money::transactions::{add_transaction, delete_transaction};
use kopek_base::Amount;
use kopek_model::{
    AccountRef, ExpectedItem, ExpectedKind, ExpectedState, KindDetails, PriceStamp, TopupTx,
    Transaction, TransferTx, TxMeta,
};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn missing(id: &str) -> Error {
    Error::NotFound(format!("expected item {id}"))
}

/// Open items first by their last day, then the settled and cancelled ones, newest first.
pub fn list_expected(vault: &Session, today: NaiveDate) -> Vec<ExpectedView> {
    let day = today.format("%Y-%m-%d").to_string();
    let mut views: Vec<ExpectedView> = vault
        .doc
        .expected
        .iter()
        .map(|item| ExpectedView {
            overdue: item.overdue(&day),
            own_money: item.own_money(),
            item: item.clone(),
        })
        .collect();
    views.sort_by(|left, right| {
        right
            .item
            .state
            .open()
            .cmp(&left.item.state.open())
            .then_with(|| {
                if left.item.state.open() {
                    left.item.latest.cmp(&right.item.latest)
                } else {
                    right.item.latest.cmp(&left.item.latest)
                }
            })
    });
    views
}

fn date(raw: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d").map_err(|_| invalid("a date must be YYYY-MM-DD"))
}

/// The checks of a new or edited item: an own live target store, another source store, a positive sum, a window.
fn checked(vault: &Session, input: &ExpectedInput) -> Result<()> {
    let own = |id: &str| {
        vault
            .doc
            .stores
            .iter()
            .any(|store| store.id == id && !store.archived)
    };
    if !own(&input.to_store_id) {
        return Err(invalid("the money must arrive on one of your accounts"));
    }
    if let Some(AccountRef::Store(from)) = &input.from {
        if from == &input.to_store_id {
            return Err(invalid("the source and the target are the same account"));
        }
        if !own(from) {
            return Err(invalid("the source account is not one of yours"));
        }
    }
    if !input.amount.is_positive() {
        return Err(invalid("the amount must be above zero"));
    }
    if date(&input.earliest)? > date(&input.latest)? {
        return Err(invalid("the window ends before it starts"));
    }
    if let Some(purchase) = &input.purchase_tx_id
        && !vault
            .doc
            .transactions
            .iter()
            .any(|tx| &tx.meta().id == purchase && matches!(tx, Transaction::Payment(_)))
    {
        return Err(invalid(
            "the cashback must belong to a purchase that exists",
        ));
    }
    if matches!(
        input.state,
        Some(ExpectedState::Arrived | ExpectedState::Cancelled)
    ) {
        return Err(invalid("a new item is planned or in transit"));
    }
    Ok(())
}

fn apply(item: &mut ExpectedItem, input: ExpectedInput) {
    item.kind = input.kind;
    item.from = input.from;
    item.to_store_id = input.to_store_id;
    item.asset = input.asset;
    item.amount = input.amount;
    item.earliest = input.earliest;
    item.latest = input.latest;
    if let Some(state) = input.state {
        item.state = state;
    }
    if let Some(reserve) = input.reserve {
        item.reserve = reserve;
    }
    // An edit form has no field for the link: it never drops one.
    if input.purchase_tx_id.is_some() {
        item.purchase_tx_id = input.purchase_tx_id;
    }
    item.note = input.note;
}

pub fn create_expected(vault: &mut Session, input: ExpectedInput) -> Result<ExpectedItem> {
    checked(vault, &input)?;
    let mut item = ExpectedItem {
        id: uuid::Uuid::new_v4().to_string(),
        kind: input.kind,
        from: None,
        to_store_id: String::new(),
        asset: input.asset.clone(),
        amount: input.amount,
        earliest: String::new(),
        latest: String::new(),
        state: ExpectedState::Planned,
        reserve: false,
        settled_tx_id: None,
        source: None,
        purchase_tx_id: None,
        note: String::new(),
        created_at: now_iso(),
    };
    apply(&mut item, input);
    vault.transact(|tx| {
        tx.collection::<ExpectedItem>().insert(item.clone())?;
        Ok(item)
    })
}

/// Edit an open item; an arrived or cancelled one is reopened first (`set_expected_state`).
pub fn update_expected(
    vault: &mut Session,
    id: &str,
    input: ExpectedInput,
) -> Result<ExpectedItem> {
    let stored = vault
        .doc
        .expected
        .iter()
        .find(|item| item.id == id)
        .ok_or_else(|| missing(id))?;
    if !stored.state.open() {
        return Err(invalid("only a planned or in-transit item is edited"));
    }
    checked(vault, &input)?;
    vault.transact(|tx| {
        tx.collection::<ExpectedItem>().update(id, |item| {
            apply(item, input);
            item.clone()
        })
    })
}

/// Planned ↔ in transit, open → cancelled, cancelled → planned (reopen). Arrival is `settle_expected`. The result
/// carries the state before, for an undo.
pub fn set_expected_state(
    vault: &mut Session,
    id: &str,
    state: ExpectedState,
) -> Result<ExpectedItem> {
    let stored = vault
        .doc
        .expected
        .iter()
        .find(|item| item.id == id)
        .ok_or_else(|| missing(id))?;
    let allowed = match (stored.state, state) {
        (ExpectedState::Arrived, _) | (_, ExpectedState::Arrived) => false,
        (ExpectedState::Cancelled, next) => next == ExpectedState::Planned,
        (_, _) => true,
    };
    if !allowed {
        return Err(invalid(
            "an arrived item stays arrived; a cancelled one is reopened as planned",
        ));
    }
    vault.transact(|tx| {
        tx.collection::<ExpectedItem>().update(id, |item| {
            item.state = state;
            item.clone()
        })
    })
}

/// The match tolerance of an arriving sum (v34-q5): ±2 % of the expected one.
const MATCH_PERCENT: u32 = 2;
/// The category of an outside arrival when the user gives none.
const OTHER_INCOME: &str = "income_other";
/// Days an arrival may fall outside the window and still match.
const MATCH_SLACK_DAYS: i64 = 3;

fn within_tolerance(expected: Amount, actual: Amount) -> bool {
    (actual - expected).abs() * Amount::from(100u32) <= expected * Amount::from(MATCH_PERCENT)
}

fn find(vault: &Session, id: &str) -> Result<ExpectedItem> {
    vault
        .doc
        .expected
        .iter()
        .find(|item| item.id == id)
        .cloned()
        .ok_or_else(|| missing(id))
}

/// The operation an item becomes: a transfer from an own store or a person, an income or a refund from outside.
fn booking(
    item: &ExpectedItem,
    amount: Amount,
    timestamp: Option<String>,
    categories: Vec<String>,
) -> Transaction {
    let mut meta = TxMeta::new(&item.note);
    if let Some(moment) = timestamp {
        meta.timestamp = moment;
    }
    let to = AccountRef::Store(item.to_store_id.clone());
    match (&item.from, item.kind) {
        (Some(from @ AccountRef::Store(_)), _) | (Some(from), ExpectedKind::Transfer) => {
            Transaction::Transfer(TransferTx {
                meta,
                from: from.clone(),
                to,
                asset: item.asset.clone(),
                amount,
                fee: None,
                network: None,
                tx_hash: None,
                debt: None,
                price: PriceStamp::default(),
            })
        }
        (from, _) => Transaction::Topup(TopupTx {
            meta: TxMeta {
                categories: if categories.is_empty() {
                    vec![OTHER_INCOME.into()]
                } else {
                    categories
                },
                ..meta
            },
            store_id: item.to_store_id.clone(),
            asset: item.asset.clone(),
            amount,
            fee: None,
            from: from.clone(),
            details: KindDetails::default(),
            price: PriceStamp::default(),
            parts: Vec::new(),
            distribution: None,
        }),
    }
}

/// Whether a stored operation can be the arrival of `item`: it reaches the item's store in its asset, within ±2 %.
fn arrival_of(item: &ExpectedItem, tx: &Transaction) -> Option<Amount> {
    let (store, asset, amount) = match tx {
        Transaction::Transfer(transfer) => {
            (transfer.to.store_id()?, &transfer.asset, transfer.amount)
        }
        Transaction::Topup(topup) => (topup.store_id.as_str(), &topup.asset, topup.amount),
        _ => return None,
    };
    (store == item.to_store_id
        && asset.symbol == item.asset.symbol
        && within_tolerance(item.amount, amount))
    .then_some(amount)
}

/// «Пришло»: book the operation or link a stored one, and mark the item arrived (v34-q5). An item that is the
/// cashback of a purchase books category `cashback` linked to it, in the asset that really arrived.
pub fn settle_expected(vault: &mut Session, input: SettleExpectedInput) -> Result<SettledExpected> {
    let item = find(vault, &input.id)?;
    if !item.state.open() {
        return Err(invalid("only a planned or in-transit item arrives"));
    }
    let purchase = item
        .purchase_tx_id
        .as_deref()
        .and_then(|id| vault.doc.transactions.iter().find(|tx| tx.meta().id == id))
        .cloned();
    let (transaction, booked) = match &input.tx_id {
        Some(tx_id) => {
            let tx = vault
                .doc
                .transactions
                .iter()
                .find(|tx| &tx.meta().id == tx_id)
                .cloned()
                .ok_or_else(|| Error::NotFound(format!("transaction {tx_id}")))?;
            if arrival_of(&item, &tx).is_none() {
                return Err(invalid(
                    "the operation does not reach this account in this asset within 2 %",
                ));
            }
            let linked = match &purchase {
                Some(purchase) => {
                    set_cashback_link(vault, tx_id, Some(purchase.meta().id.clone()))?
                }
                None => tx,
            };
            (linked, false)
        }
        None => {
            let amount = input.amount.unwrap_or(item.amount);
            if !amount.is_positive() {
                return Err(invalid("the amount must be above zero"));
            }
            let arrived = ExpectedItem {
                asset: input.asset.clone().unwrap_or_else(|| item.asset.clone()),
                ..item.clone()
            };
            let categories = match (&purchase, input.categories.is_empty()) {
                (Some(_), true) => vec![CASHBACK_CATEGORY.to_string()],
                _ => input.categories,
            };
            let mut tx = booking(&arrived, amount, input.timestamp, categories);
            if let Some(purchase) = &purchase {
                link_to_purchase(&mut tx, purchase);
            }
            (add_transaction(vault, tx)?, true)
        }
    };
    let tx_id = transaction.meta().id.clone();
    let arrived = vault.transact(|tx| {
        tx.collection::<ExpectedItem>().update(&item.id, |stored| {
            stored.state = ExpectedState::Arrived;
            stored.settled_tx_id = Some(tx_id);
            stored.clone()
        })
    })?;
    Ok(SettledExpected {
        item: arrived,
        transaction,
        booked,
        before: item.state,
    })
}

/// The undo of [`settle_expected`]: the booked operation goes (a linked one is only unlinked), the item is open again
/// in its state before.
pub fn unsettle_expected(vault: &mut Session, settled: &SettledExpected) -> Result<ExpectedItem> {
    if settled.booked {
        delete_transaction(vault, &settled.transaction.meta().id)?;
    } else if settled.item.purchase_tx_id.is_some() {
        set_cashback_link(vault, &settled.transaction.meta().id, None)?;
    }
    let before = settled.before;
    vault.transact(|tx| {
        tx.collection::<ExpectedItem>()
            .update(&settled.item.id, |stored| {
                stored.state = before;
                stored.settled_tx_id = None;
                stored.clone()
            })
    })
}

/// The open items an arriving operation may be (v34-q5): same target store and asset, within ±2 %, its day inside
/// the window give or take three days. Closest sum first.
pub fn match_expected(vault: &Session, input: &MatchExpectedInput) -> Result<Vec<ExpectedItem>> {
    let day = date(&input.date)?;
    let near = |item: &ExpectedItem| -> bool {
        let (Ok(earliest), Ok(latest)) = (date(&item.earliest), date(&item.latest)) else {
            return false;
        };
        let slack = chrono::Duration::days(MATCH_SLACK_DAYS);
        day >= earliest - slack && day <= latest + slack
    };
    let mut found: Vec<ExpectedItem> = vault
        .doc
        .expected
        .iter()
        .filter(|item| {
            item.state.open()
                && item.to_store_id == input.store_id
                && item.asset.symbol == input.asset_symbol
                && within_tolerance(item.amount, input.amount)
                && near(item)
        })
        .cloned()
        .collect();
    found.sort_by_key(|item| (item.amount - input.amount).abs());
    Ok(found)
}

fn add_to(list: &mut Vec<AssetAmount>, item: &ExpectedItem) {
    match list
        .iter_mut()
        .find(|row| row.asset.symbol == item.asset.symbol)
    {
        Some(row) => row.amount += item.amount,
        None => list.push(AssetAmount {
            asset: item.asset.clone(),
            amount: item.amount,
        }),
    }
}

fn store_row<'rows>(
    rows: &'rows mut Vec<StoreInTransit>,
    store_id: &str,
    item: &ExpectedItem,
) -> &'rows mut StoreInTransit {
    let index = match rows
        .iter()
        .position(|row| row.store_id == store_id && row.asset.symbol == item.asset.symbol)
    {
        Some(index) => index,
        None => {
            rows.push(StoreInTransit {
                store_id: store_id.to_string(),
                asset: item.asset.clone(),
                incoming: Amount::ZERO,
                outgoing: Amount::ZERO,
                outgoing_base: Amount::ZERO,
            });
            rows.len() - 1
        }
    };
    &mut rows[index]
}

/// An item's sum in `currency` at `now` (unix seconds); zero when its asset has no rate.
fn base_value(vault: &Session, item: &ExpectedItem, currency: &str, now: i64) -> Amount {
    if item.asset.is_fiat() && item.asset.symbol.eq_ignore_ascii_case(currency) {
        return item.amount;
    }
    let books = vault.books();
    let book = books.rate_book();
    book.price_at(&item.asset.key(), now)
        .and_then(|usd| book.convert(item.amount * usd, "usd", currency, now))
        .unwrap_or(Amount::ZERO)
}

/// The open items summed (T106, v34-q2): own vs outside money, each account's incoming and outgoing, the reserve;
/// `now` (unix seconds) prices the base-currency sums.
pub fn in_transit_summary(vault: &Session, today: NaiveDate, now: i64) -> InTransitSummary {
    let day = today.format("%Y-%m-%d").to_string();
    let currency = vault.base_currency().to_string();
    let mut summary = InTransitSummary {
        own: Vec::new(),
        outside: Vec::new(),
        by_store: Vec::new(),
        reserved: Vec::new(),
        overdue: 0,
        currency: currency.clone(),
        own_base: Amount::ZERO,
        outside_base: Amount::ZERO,
        reserved_base: Amount::ZERO,
    };
    for item in vault.doc.expected.iter().filter(|item| item.state.open()) {
        let base = base_value(vault, item, &currency, now);
        if item.own_money() {
            add_to(&mut summary.own, item);
            summary.own_base += base;
        } else {
            add_to(&mut summary.outside, item);
            summary.outside_base += base;
        }
        if item.reserve {
            summary.reserved_base += base;
            add_to(&mut summary.reserved, item);
        }
        if item.overdue(&day) {
            summary.overdue += 1;
        }
        store_row(&mut summary.by_store, &item.to_store_id, item).incoming += item.amount;
        if let Some(AccountRef::Store(from)) = &item.from {
            let row = store_row(&mut summary.by_store, from, item);
            row.outgoing += item.amount;
            row.outgoing_base += base;
        }
    }
    summary
}

/// What a workflow action of planned and in-transit money asks (T114), done by the usecases a person uses.
pub fn apply_workflow_op(
    vault: &mut Session,
    op: kopek_workflow::host::ExpectedOp,
    now: i64,
) -> Result<ExpectedItem> {
    use kopek_workflow::host::ExpectedOp;
    let today = chrono::DateTime::from_timestamp(now, 0).map_or_else(
        || chrono::Utc::now().date_naive(),
        |moment| moment.date_naive(),
    );
    match op {
        ExpectedOp::Create {
            kind,
            from,
            to_store_id,
            asset,
            amount,
            earliest,
            latest,
            state,
            reserve,
        } => create_expected(
            vault,
            ExpectedInput {
                purchase_tx_id: None,
                kind,
                from,
                to_store_id,
                asset,
                amount,
                earliest,
                latest,
                state: Some(state),
                reserve: Some(reserve),
                note: String::new(),
            },
        ),
        ExpectedOp::CloseDeposit {
            store_id,
            to_store_id,
            earliest,
            latest,
        } => crate::usecases::planning::deposit_close::close_deposit(
            vault,
            crate::ipc_contract::CloseDepositInput {
                store_id,
                to_store_id,
                early: true,
                earliest,
                latest,
                reduced_interest: None,
                partial: None,
                note: String::new(),
            },
            today,
        ),
        ExpectedOp::Settle { id } => Ok(settle_expected(
            vault,
            SettleExpectedInput {
                id,
                ..Default::default()
            },
        )?
        .item),
        ExpectedOp::Shift { id, days } => {
            let stored = find(vault, &id)?;
            let moved = |raw: &str| -> Result<String> {
                Ok((date(raw)? + chrono::Duration::days(days))
                    .format("%Y-%m-%d")
                    .to_string())
            };
            update_expected(
                vault,
                &id,
                ExpectedInput {
                    purchase_tx_id: None,
                    kind: stored.kind,
                    from: stored.from.clone(),
                    to_store_id: stored.to_store_id.clone(),
                    asset: stored.asset.clone(),
                    amount: stored.amount,
                    earliest: moved(&stored.earliest)?,
                    latest: moved(&stored.latest)?,
                    state: None,
                    reserve: None,
                    note: stored.note.clone(),
                },
            )
        }
        ExpectedOp::Cancel { id } => set_expected_state(vault, &id, ExpectedState::Cancelled),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Amount;
    use crate::usecases::money::stores::create_store;
    use kopek_model::{AssetRef, ExpectedKind, StoreKind};

    fn store(vault: &mut Session, name: &str) -> String {
        create_store(vault, name, StoreKind::Bank, "", "", None)
            .unwrap()
            .id
    }

    fn input(from: &str, to: &str) -> ExpectedInput {
        ExpectedInput {
            purchase_tx_id: None,
            kind: ExpectedKind::DepositClose,
            from: Some(AccountRef::Store(from.into())),
            to_store_id: to.into(),
            asset: AssetRef::fiat("RUB", "Russian Ruble"),
            amount: Amount::parse("100000").unwrap(),
            earliest: "2026-12-02".into(),
            latest: "2026-12-05".into(),
            state: Some(ExpectedState::InTransit),
            reserve: None,
            note: "вклад".into(),
        }
    }

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn expected_create_list_and_overdue() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let deposit = store(&mut vault, "Вклад");
        let card = store(&mut vault, "Карта");
        let made = create_expected(&mut vault, input(&deposit, &card)).unwrap();
        assert_eq!(made.state, ExpectedState::InTransit);
        assert_eq!(made.note, "вклад");

        let listed = list_expected(&vault, day("2026-12-05"));
        assert_eq!(listed.len(), 1);
        assert!(listed[0].own_money && !listed[0].overdue);
        assert!(list_expected(&vault, day("2026-12-06"))[0].overdue);
    }

    #[test]
    fn expected_create_refuses_a_foreign_target_a_same_source_a_zero_sum_and_a_reversed_window() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let card = store(&mut vault, "Карта");
        let refused = |vault: &mut Session, input: ExpectedInput| {
            matches!(create_expected(vault, input), Err(Error::InvalidInput(_)))
        };
        assert!(refused(&mut vault, input("x", "nowhere")));
        assert!(refused(&mut vault, input(&card, &card)));
        assert!(refused(
            &mut vault,
            ExpectedInput {
                purchase_tx_id: None,
                amount: Amount::ZERO,
                from: None,
                ..input("", &card)
            }
        ));
        assert!(refused(
            &mut vault,
            ExpectedInput {
                purchase_tx_id: None,
                earliest: "2026-12-09".into(),
                from: None,
                ..input("", &card)
            }
        ));
        assert!(refused(
            &mut vault,
            ExpectedInput {
                purchase_tx_id: None,
                state: Some(ExpectedState::Arrived),
                from: None,
                ..input("", &card)
            }
        ));
        assert!(vault.doc.expected.is_empty());
    }

    #[test]
    fn expected_states_cancel_reopen_and_never_arrive_here() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let deposit = store(&mut vault, "Вклад");
        let card = store(&mut vault, "Карта");
        let id = create_expected(&mut vault, input(&deposit, &card))
            .unwrap()
            .id;

        assert_eq!(
            set_expected_state(&mut vault, &id, ExpectedState::Cancelled)
                .unwrap()
                .state,
            ExpectedState::Cancelled
        );
        assert!(
            set_expected_state(&mut vault, &id, ExpectedState::InTransit).is_err(),
            "reopen as planned first"
        );
        assert_eq!(
            set_expected_state(&mut vault, &id, ExpectedState::Planned)
                .unwrap()
                .state,
            ExpectedState::Planned
        );
        assert!(set_expected_state(&mut vault, &id, ExpectedState::Arrived).is_err());

        let edited = update_expected(
            &mut vault,
            &id,
            ExpectedInput {
                purchase_tx_id: None,
                amount: Amount::parse("90000").unwrap(),
                state: None,
                ..input(&deposit, &card)
            },
        )
        .unwrap();
        assert_eq!(edited.amount, Amount::parse("90000").unwrap());
        assert_eq!(
            edited.state,
            ExpectedState::Planned,
            "an edit without a state keeps it"
        );
    }

    #[test]
    fn expected_settle_books_a_transfer_from_an_own_store_and_undo_removes_it() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let deposit = store(&mut vault, "Вклад");
        let card = store(&mut vault, "Карта");
        let id = create_expected(&mut vault, input(&deposit, &card))
            .unwrap()
            .id;
        let before = vault.doc.transactions.len();

        let settled = settle_expected(
            &mut vault,
            SettleExpectedInput {
                id: id.clone(),
                ..Default::default()
            },
        )
        .unwrap();
        assert!(settled.booked);
        assert_eq!(settled.item.state, ExpectedState::Arrived);
        assert!(
            matches!(&settled.transaction, Transaction::Transfer(transfer) if transfer.amount == Amount::parse("100000").unwrap())
        );
        assert_eq!(vault.doc.transactions.len(), before + 1);
        assert!(
            settle_expected(
                &mut vault,
                SettleExpectedInput {
                    id: id.clone(),
                    ..Default::default()
                }
            )
            .is_err(),
            "once"
        );

        let reopened = unsettle_expected(&mut vault, &settled).unwrap();
        assert_eq!(reopened.state, ExpectedState::InTransit);
        assert!(reopened.settled_tx_id.is_none());
        assert_eq!(vault.doc.transactions.len(), before);
    }

    #[test]
    fn expected_outside_money_arrives_as_an_income_and_links_within_two_percent() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let card = store(&mut vault, "Карта");
        let refund = ExpectedInput {
            purchase_tx_id: None,
            kind: ExpectedKind::Refund,
            from: None,
            ..input("", &card)
        };
        let first = create_expected(&mut vault, refund.clone()).unwrap().id;
        let booked = settle_expected(
            &mut vault,
            SettleExpectedInput {
                id: first,
                ..Default::default()
            },
        )
        .unwrap();
        assert!(matches!(booked.transaction, Transaction::Topup(_)));

        let second = create_expected(&mut vault, refund).unwrap().id;
        let near = Amount::parse("98000").unwrap();
        let far = Amount::parse("97999").unwrap();
        let book = |vault: &mut Session, amount: Amount| {
            add_transaction(
                vault,
                booking(&vault.doc.expected[1].clone(), amount, None, Vec::new()),
            )
            .unwrap()
            .meta()
            .id
            .clone()
        };
        let far_id = book(&mut vault, far);
        let near_id = book(&mut vault, near);
        let link = |vault: &mut Session, tx_id: &str| {
            settle_expected(
                vault,
                SettleExpectedInput {
                    id: second.clone(),
                    tx_id: Some(tx_id.into()),
                    ..Default::default()
                },
            )
        };
        assert!(link(&mut vault, &far_id).is_err(), "2.001 % off is refused");
        let linked = link(&mut vault, &near_id).unwrap();
        assert!(!linked.booked);
        assert_eq!(linked.item.settled_tx_id.as_deref(), Some(near_id.as_str()));
    }

    #[test]
    fn expected_match_finds_open_items_of_the_store_and_asset_within_two_percent_and_three_days() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let deposit = store(&mut vault, "Вклад");
        let card = store(&mut vault, "Карта");
        create_expected(&mut vault, input(&deposit, &card)).unwrap();
        let ask = |amount: &str, date: &str| MatchExpectedInput {
            store_id: card.clone(),
            asset_symbol: "RUB".into(),
            amount: Amount::parse(amount).unwrap(),
            date: date.into(),
        };
        assert_eq!(
            match_expected(&vault, &ask("101500", "2026-12-08"))
                .unwrap()
                .len(),
            1
        );
        assert!(
            match_expected(&vault, &ask("102001", "2026-12-04"))
                .unwrap()
                .is_empty(),
            "over 2 %"
        );
        assert!(
            match_expected(&vault, &ask("100000", "2026-12-09"))
                .unwrap()
                .is_empty(),
            "four days late"
        );
        assert!(
            match_expected(&vault, &ask("100000", "2026-11-28"))
                .unwrap()
                .is_empty(),
            "four days early"
        );
    }

    #[test]
    fn in_transit_summary_splits_own_and_outside_money_and_bands_each_account() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let deposit = store(&mut vault, "Вклад");
        let card = store(&mut vault, "Карта");
        create_expected(&mut vault, input(&deposit, &card)).unwrap();
        create_expected(
            &mut vault,
            ExpectedInput {
                purchase_tx_id: None,
                kind: ExpectedKind::Income,
                from: None,
                reserve: Some(true),
                amount: Amount::parse("50000").unwrap(),
                ..input("", &card)
            },
        )
        .unwrap();
        let cancelled = create_expected(&mut vault, input(&deposit, &card))
            .unwrap()
            .id;
        set_expected_state(&mut vault, &cancelled, ExpectedState::Cancelled).unwrap();

        vault.set_base_currency("rub");
        let summary = in_transit_summary(&vault, day("2026-12-06"), 0);
        assert_eq!(summary.own_base, Amount::parse("100000").unwrap());
        assert_eq!(summary.outside_base, Amount::parse("50000").unwrap());
        assert_eq!(summary.own[0].amount, Amount::parse("100000").unwrap());
        assert_eq!(summary.outside[0].amount, Amount::parse("50000").unwrap());
        assert_eq!(summary.reserved[0].amount, Amount::parse("50000").unwrap());
        assert_eq!(summary.overdue, 2);
        let row = |id: &str| {
            summary
                .by_store
                .iter()
                .find(|row| row.store_id == id)
                .unwrap()
        };
        assert_eq!(row(&card).incoming, Amount::parse("150000").unwrap());
        assert_eq!(row(&deposit).outgoing, Amount::parse("100000").unwrap());
        assert_eq!(
            row(&deposit).outgoing_base,
            Amount::parse("100000").unwrap()
        );
    }
}
