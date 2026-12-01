//! BQ8, ADR 06 (T113): a part of a distributed income may be promised instead of moved. A planned part has no
//! transfer yet; an `expected` item with source `distribution` waits for «Перевёл» (the transfer is booked and the part
//! is done), «Позже» (its date moves, `update_expected`) or «Не буду» (the part's money stays on the card).

use crate::Amount;
use crate::error::{Error, Result};
use crate::ipc_contract::{ExpectedInput, PlanDistributionPartInput, SettleExpectedInput};
use crate::money::transactions::ensure_fresh_id;
use crate::service::Session;
use crate::usecases::money::portfolio::recompute_holdings;
use crate::usecases::money::stores::rebase_and_commit;
use crate::usecases::money::transactions::prepare_transaction;
use crate::usecases::planning::expected::{create_expected, set_expected_state, settle_expected};
use kopek_model::{
    AccountRef, DistKind, DistTarget, DistributionPart, EffectRef, ExpectedItem, ExpectedKind,
    ExpectedSource, ExpectedState, PartStatus, PriceStamp, TopupTx, Transaction, TransferTx,
    TxMeta,
};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn income_tx<'doc>(vault: &'doc Session, income_id: &str) -> Result<&'doc TopupTx> {
    match vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == income_id)
    {
        Some(Transaction::Topup(topup)) if topup.distribution.is_some() => Ok(topup),
        Some(_) => Err(invalid("only a distributed income has parts")),
        None => Err(Error::NotFound(format!("income {income_id}"))),
    }
}

fn parts_mut<'doc>(
    vault: &'doc mut Session,
    income_id: &str,
) -> Option<&'doc mut Vec<DistributionPart>> {
    vault.doc.transactions.iter_mut().find_map(|tx| match tx {
        Transaction::Topup(topup) if topup.meta.id == income_id => topup.distribution.as_mut(),
        _ => None,
    })
}

fn source_of(item: &ExpectedItem) -> Result<(String, usize)> {
    match &item.source {
        Some(ExpectedSource::Distribution { income_id, part }) => Ok((
            income_id.clone(),
            usize::try_from(*part).unwrap_or(usize::MAX),
        )),
        _ => Err(invalid("the item is not a distribution part")),
    }
}

fn item(vault: &Session, id: &str) -> Result<ExpectedItem> {
    vault
        .doc
        .expected
        .iter()
        .find(|item| item.id == id)
        .cloned()
        .ok_or_else(|| Error::NotFound(format!("expected item {id}")))
}

/// «Переведу позже»: the part's transfer is taken back, the part is planned and an item reserves its money (v34-q3).
pub fn plan_distribution_part(
    vault: &mut Session,
    input: PlanDistributionPartInput,
) -> Result<ExpectedItem> {
    let topup = income_tx(vault, &input.income_id)?.clone();
    let index = usize::try_from(input.part).unwrap_or(usize::MAX);
    let part = topup
        .distribution
        .as_ref()
        .and_then(|parts| parts.get(index))
        .cloned()
        .ok_or_else(|| invalid("no such part"))?;
    let (DistTarget::Store { id: target }, Some(EffectRef::Transfer { tx_id }), PartStatus::Done) =
        (&part.target, &part.effect, part.status)
    else {
        return Err(invalid("only a done transfer to an account is planned"));
    };
    vault.doc.transactions.retain(|tx| &tx.meta().id != tx_id);
    if let Some(stored) = parts_mut(vault, &input.income_id).and_then(|parts| parts.get_mut(index))
    {
        stored.status = PartStatus::Planned;
        stored.effect = None;
    }
    recompute_holdings(vault);
    rebase_and_commit(vault)?;
    let made = create_expected(
        vault,
        ExpectedInput {
            purchase_tx_id: None,
            kind: ExpectedKind::Transfer,
            from: Some(AccountRef::Store(topup.store_id.clone())),
            to_store_id: target.clone(),
            asset: topup.asset.clone(),
            amount: part.amount,
            earliest: input.date.clone(),
            latest: input.date,
            state: Some(ExpectedState::Planned),
            reserve: Some(true),
            note: String::new(),
        },
    )?;
    let source = ExpectedSource::Distribution {
        income_id: input.income_id,
        part: input.part,
    };
    vault.transact(|tx| {
        tx.collection::<ExpectedItem>().update(&made.id, |stored| {
            stored.source = Some(source.clone());
            stored.clone()
        })
    })
}

/// «Перевёл»: the part's transfer is booked from the income (linked to it), the part is done and the item arrived.
pub fn complete_distribution_part(vault: &mut Session, item_id: &str) -> Result<ExpectedItem> {
    let waiting = item(vault, item_id)?;
    let (income_id, index) = source_of(&waiting)?;
    let topup = income_tx(vault, &income_id)?.clone();
    let mut meta = TxMeta::new("");
    meta.income_ref = Some(income_id.clone());
    // Booked as the distribution books its parts: only a distribution may link an operation to an income.
    let mut booked = Transaction::Transfer(TransferTx {
        meta,
        from: AccountRef::Store(topup.store_id.clone()),
        to: AccountRef::Store(waiting.to_store_id.clone()),
        asset: topup.asset.clone(),
        amount: waiting.amount,
        fee: None,
        network: None,
        tx_hash: None,
        debt: None,
        price: PriceStamp::default(),
    });
    prepare_transaction(vault, &mut booked)?;
    ensure_fresh_id(&vault.doc, &mut booked);
    vault.doc.transactions.push(booked.clone());
    recompute_holdings(vault);
    let tx_id = booked.meta().id.clone();
    if let Some(stored) = parts_mut(vault, &income_id).and_then(|parts| parts.get_mut(index)) {
        stored.status = PartStatus::Done;
        stored.effect = Some(EffectRef::Transfer {
            tx_id: tx_id.clone(),
        });
    }
    rebase_and_commit(vault)?;
    Ok(settle_expected(
        vault,
        SettleExpectedInput {
            id: item_id.into(),
            tx_id: Some(tx_id),
            ..Default::default()
        },
    )?
    .item)
}

/// «Не буду»: the part leaves the distribution — its money joins the remainder on the card — and the item is cancelled.
pub fn drop_distribution_part(vault: &mut Session, item_id: &str) -> Result<ExpectedItem> {
    let waiting = item(vault, item_id)?;
    let (income_id, index) = source_of(&waiting)?;
    income_tx(vault, &income_id)?;
    if let Some(parts) = parts_mut(vault, &income_id) {
        if index >= parts.len() || parts[index].status != PartStatus::Planned {
            return Err(invalid("only a planned part is dropped"));
        }
        let gone = parts.remove(index);
        match parts
            .iter_mut()
            .find(|part| matches!(part.kind, DistKind::Remainder))
        {
            Some(rest) => rest.amount += gone.amount,
            None => parts.push(DistributionPart {
                kind: DistKind::Remainder,
                target: DistTarget::None,
                amount: gone.amount.max(Amount::ZERO),
                status: PartStatus::Done,
                effect: None,
            }),
        }
    }
    rebase_and_commit(vault)?;
    set_expected_state(vault, item_id, ExpectedState::Cancelled)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::store::StoreKind;
    use crate::service::test_support::*;
    use crate::usecases::money::transactions::add_transaction;
    use kopek_model::DistributionRow;

    /// A card with a salary of 100 000 whose rule sends 20 000 to a deposit, the rest stays.
    fn distributed(vault: &mut Session) -> (String, String, String) {
        let card = store(vault, "Card", StoreKind::Bank, None);
        let deposit = store(vault, "Deposit", StoreKind::Bank, None);
        let salary = add_transaction(vault, income(&card, "100000", "salary")).unwrap();
        let id = salary.meta().id.clone();
        crate::usecases::planning::distribution::apply_distribution(
            vault,
            &id,
            &[
                DistributionRow {
                    kind: DistKind::Sum {
                        amount: amount("20000"),
                    },
                    target: DistTarget::Store {
                        id: deposit.clone(),
                    },
                },
                DistributionRow {
                    kind: DistKind::Remainder,
                    target: DistTarget::None,
                },
            ],
        )
        .unwrap();
        (card, deposit, id)
    }

    fn parts(vault: &Session, id: &str) -> Vec<DistributionPart> {
        match vault.doc.transactions.iter().find(|tx| tx.meta().id == id) {
            Some(Transaction::Topup(topup)) => topup.distribution.clone().unwrap_or_default(),
            _ => Vec::new(),
        }
    }

    fn plan(vault: &mut Session, id: &str) -> ExpectedItem {
        plan_distribution_part(
            vault,
            PlanDistributionPartInput {
                income_id: id.into(),
                part: 0,
                date: "2026-12-05".into(),
            },
        )
        .unwrap()
    }

    #[test]
    fn distribution_part_planned_then_moved_books_its_transfer_once() {
        let (_dir, mut vault) = empty_vault();
        let (card, deposit, id) = distributed(&mut vault);
        let before = vault.doc.transactions.len();
        let waiting = plan(&mut vault, &id);
        assert_eq!(
            vault.doc.transactions.len(),
            before - 1,
            "the transfer is taken back"
        );
        assert_eq!(parts(&vault, &id)[0].status, PartStatus::Planned);
        assert!(
            waiting.reserve && waiting.to_store_id == deposit && waiting.amount == amount("20000")
        );
        assert_eq!(holding_of(&vault, &card, &usd()), amount("100000"));
        assert!(crate::money::distribution::verify_distribution(&vault.books(), &id).is_empty());

        let done = complete_distribution_part(&mut vault, &waiting.id).unwrap();
        assert_eq!(done.state, ExpectedState::Arrived);
        let part = &parts(&vault, &id)[0];
        assert_eq!(part.status, PartStatus::Done);
        assert!(part.effect.is_some());
        assert_eq!(holding_of(&vault, &deposit, &usd()), amount("20000"));
        assert!(crate::money::distribution::verify_distribution(&vault.books(), &id).is_empty());
    }

    #[test]
    fn distribution_part_dropped_leaves_its_money_on_the_card() {
        let (_dir, mut vault) = empty_vault();
        let (_card, _deposit, id) = distributed(&mut vault);
        let waiting = plan(&mut vault, &id);
        let cancelled = drop_distribution_part(&mut vault, &waiting.id).unwrap();
        assert_eq!(cancelled.state, ExpectedState::Cancelled);
        let left = parts(&vault, &id);
        assert_eq!(left.len(), 1);
        assert!(matches!(left[0].kind, DistKind::Remainder));
        assert_eq!(left[0].amount, amount("100000"));
        assert!(crate::money::distribution::verify_distribution(&vault.books(), &id).is_empty());
    }
}
