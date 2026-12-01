//! «Закрыть вклад» (redesign v3.4, ADR 06, T112): the deposit's balance goes «в пути» as a `deposit_close` item,
//! never as a booked transfer; it arrives through `settle_expected`. An early closing says the interest it loses.

use chrono::NaiveDate;

use crate::error::{Error, Result};
use crate::ipc_contract::{CloseDepositInput, DepositClosePreview, ExpectedInput};
use crate::money::interest::{deposit_asset, interest_between};
use crate::service::Session;
use crate::usecases::planning::expected::create_expected;
use kopek_base::Amount;
use kopek_model::{AccountRef, ExpectedItem, ExpectedKind, ExpectedSource, ExpectedState, Store};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn day_of(raw: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(raw.get(..10)?, "%Y-%m-%d").ok()
}

fn deposit<'doc>(vault: &'doc Session, store_id: &str) -> Result<&'doc Store> {
    let store = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == store_id && !store.archived)
        .ok_or_else(|| Error::NotFound(format!("store {store_id}")))?;
    if store.deposit.is_none() {
        return Err(invalid("only a deposit is closed"));
    }
    Ok(store)
}

fn closing(vault: &Session, store_id: &str) -> Option<String> {
    vault
        .doc
        .expected
        .iter()
        .find(|item| {
            item.state.open()
                && matches!(&item.source, Some(ExpectedSource::Deposit { store_id: from }) if from == store_id)
        })
        .map(|item| item.id.clone())
}

/// What closing `store_id` on `today` gives: its balance, the interest an early closing loses (from the last payout,
/// else the opening, up to yesterday), what stays due to maturity, the maturity day.
pub fn preview_deposit_close(
    vault: &Session,
    store_id: &str,
    today: NaiveDate,
) -> Result<DepositClosePreview> {
    let store = deposit(vault, store_id)?;
    let Some(terms) = store.deposit.as_ref() else {
        return Err(invalid("only a deposit is closed"));
    };
    let books = vault.books();
    let asset = deposit_asset(&books, store);
    let amount = vault
        .doc
        .holdings
        .iter()
        .filter(|holding| holding.store_id == store.id && holding.asset.symbol == asset.symbol)
        .fold(Amount::ZERO, |sum, holding| sum + holding.quantity);
    let paid = crate::money::interest_payout::last_interest(&vault.doc, store)
        .and_then(|last| day_of(&last.timestamp));
    let since = paid
        .or_else(|| terms.opened_at.as_deref().and_then(day_of))
        .unwrap_or(today);
    let yesterday = today.pred_opt().unwrap_or(today);
    let maturity = terms
        .opened_at
        .as_deref()
        .and_then(day_of)
        .zip(terms.term_months)
        .and_then(|(opened, months)| opened.checked_add_months(chrono::Months::new(months)));
    let lost_interest = interest_between(&books, store, terms, since, yesterday);
    let at_term_interest = maturity.map_or(Amount::ZERO, |end| {
        interest_between(&books, store, terms, since, end.pred_opt().unwrap_or(end))
    });
    Ok(DepositClosePreview {
        store_id: store.id.clone(),
        asset,
        amount,
        lost_interest,
        at_term_interest,
        maturity: maturity.map(|day| day.format("%Y-%m-%d").to_string()),
        closing: closing(vault, store_id).is_some(),
        closing_id: closing(vault, store_id),
        partial_withdrawal: terms.partial_withdrawal,
    })
}

/// «Закрыть вклад»: a `deposit_close` item from the deposit to `to_store_id` — in transit at once on an early closing
/// (the balance plus what the bank pays at its reduced rate), planned for the maturity on a closing «в срок» (the
/// balance plus the interest due). One closing per deposit at a time.
pub fn close_deposit(
    vault: &mut Session,
    input: CloseDepositInput,
    today: NaiveDate,
) -> Result<ExpectedItem> {
    let preview = preview_deposit_close(vault, &input.store_id, today)?;
    if preview.closing {
        return Err(invalid("the deposit is already closing"));
    }
    if !preview.amount.is_positive() {
        return Err(invalid("the deposit holds nothing to return"));
    }
    let partial = input.partial.filter(|_| input.early);
    if let Some(part) = partial {
        if !preview.partial_withdrawal {
            return Err(invalid("the deposit does not allow a partial withdrawal"));
        }
        if !part.is_positive() || part >= preview.amount {
            return Err(invalid(
                "a partial withdrawal is above zero and below the balance",
            ));
        }
    }
    let interest = match (partial, input.early) {
        (Some(_), _) => Amount::ZERO,
        (None, true) => input.reduced_interest.unwrap_or(Amount::ZERO),
        (None, false) => preview.at_term_interest,
    };
    if interest < Amount::ZERO {
        return Err(invalid("the interest cannot be negative"));
    }
    let item = create_expected(
        vault,
        ExpectedInput {
            purchase_tx_id: None,
            kind: ExpectedKind::DepositClose,
            from: Some(AccountRef::Store(input.store_id.clone())),
            to_store_id: input.to_store_id,
            asset: preview.asset,
            amount: partial.unwrap_or(preview.amount) + interest,
            earliest: input.earliest,
            latest: input.latest,
            state: Some(if input.early {
                ExpectedState::InTransit
            } else {
                ExpectedState::Planned
            }),
            reserve: None,
            note: input.note,
        },
    )?;
    let source = ExpectedSource::Deposit {
        store_id: input.store_id,
    };
    vault.transact(|tx| {
        tx.collection::<ExpectedItem>().update(&item.id, |stored| {
            stored.source = Some(source.clone());
            stored.clone()
        })
    })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::model::deposit::{Capitalization, DepositTerms, RatePeriod};
    use crate::model::ids::StoreId;
    use crate::model::store::{AssetRef, StoreKind};
    use crate::service::test_support::*;
    use crate::usecases::money::transactions::add_transaction;

    pub(crate) fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    /// A card and a 6-month deposit of 250 000 ₽ at 16 %, interest at the end, opened on 6 September 2026.
    pub(crate) fn sber(vault: &mut Session) -> (String, String) {
        let rub = AssetRef::fiat("RUB", "RUB");
        let card = store(vault, "Сбер · Карта", StoreKind::Bank, None);
        let bank = store(vault, "Сбер", StoreKind::Bank, None);
        let deposit = crate::usecases::money::stores::create_store_with(
            vault,
            "Вклад Сбер",
            StoreKind::Bank,
            "#000",
            "",
            Some(bank),
            crate::service::StoreExtras {
                sub_type: Some(crate::model::store::SubType::Deposit),
                binding: Some(crate::model::store::Binding::Asset(rub.clone())),
                ..crate::service::StoreExtras::default()
            },
        )
        .unwrap()
        .id;
        crate::usecases::money::interest::set_deposit_terms(
            vault,
            &StoreId::from(deposit.as_str()),
            Some(DepositTerms {
                rates: vec![RatePeriod {
                    from: "2026-09-06".into(),
                    rate: amount("16"),
                }],
                capitalization: Capitalization::AtEnd,
                opened_at: Some("2026-09-06".into()),
                term_months: Some(6),
                topup_months: None,
                auto_accrue: false,
                interest_day: None,
                interest_check: None,
                pds: None,
                partial_withdrawal: false,
            }),
        )
        .unwrap();
        let mut seed = income_of(&deposit, rub, "250000", "0.01", "salary");
        if let kopek_model::Transaction::Topup(topup) = &mut seed {
            topup.meta.timestamp = "2026-09-06T09:00:00Z".into();
        }
        add_transaction(vault, seed).unwrap();
        (card, deposit)
    }

    pub(crate) fn input(card: &str, deposit: &str, early: bool) -> CloseDepositInput {
        CloseDepositInput {
            store_id: deposit.into(),
            to_store_id: card.into(),
            early,
            earliest: "2026-12-02".into(),
            latest: "2027-01-21".into(),
            reduced_interest: None,
            partial: None,
            note: String::new(),
        }
    }

    #[test]
    fn close_deposit_early_sends_the_balance_in_transit_and_names_the_lost_interest() {
        let (_dir, mut vault) = empty_vault();
        let (card, deposit) = sber(&mut vault);
        let preview = preview_deposit_close(&vault, &deposit, day("2026-11-22")).unwrap();
        assert_eq!(preview.amount, amount("250000"));
        assert_eq!(preview.maturity.as_deref(), Some("2027-03-06"));
        // 77 days at 16 %: 250 000 × 0.16 × 77 / 365.
        assert_eq!(preview.lost_interest, amount("8438.36"));
        assert!(preview.at_term_interest > preview.lost_interest);

        let before = vault.doc.transactions.len();
        let item =
            close_deposit(&mut vault, input(&card, &deposit, true), day("2026-11-22")).unwrap();
        assert_eq!(
            vault.doc.transactions.len(),
            before,
            "no transfer is booked"
        );
        assert_eq!(item.state, ExpectedState::InTransit);
        assert_eq!(item.kind, ExpectedKind::DepositClose);
        assert_eq!(item.amount, amount("250000"));
        assert_eq!(
            item.source,
            Some(ExpectedSource::Deposit {
                store_id: deposit.clone()
            })
        );
        assert!(
            preview_deposit_close(&vault, &deposit, day("2026-11-22"))
                .unwrap()
                .closing
        );
        assert!(
            close_deposit(&mut vault, input(&card, &deposit, true), day("2026-11-22")).is_err(),
            "once"
        );
    }

    #[test]
    fn close_deposit_at_term_plans_the_balance_with_its_interest() {
        let (_dir, mut vault) = empty_vault();
        let (card, deposit) = sber(&mut vault);
        let mut at_term = input(&card, &deposit, false);
        at_term.earliest = "2027-03-06".into();
        at_term.latest = "2027-03-09".into();
        let item = close_deposit(&mut vault, at_term, day("2026-11-22")).unwrap();
        assert_eq!(item.state, ExpectedState::Planned);
        assert!(item.amount > amount("250000"));
        let mut early = input(&card, &card, true);
        early.store_id = card.clone();
        assert!(
            close_deposit(&mut vault, early, day("2026-11-22")).is_err(),
            "a card is no deposit"
        );
    }

    /// v34-q7: part of the money goes «в пути» only when the deposit allows it, never all of it.
    #[test]
    fn close_deposit_partial_needs_the_setting_and_stays_below_the_balance() {
        let (_dir, mut vault) = empty_vault();
        let (card, deposit) = sber(&mut vault);
        let mut part = input(&card, &deposit, true);
        part.partial = Some(amount("50000"));
        part.reduced_interest = Some(amount("100"));
        assert!(
            close_deposit(&mut vault, part.clone(), day("2026-11-22")).is_err(),
            "the deposit does not allow it"
        );
        vault
            .doc
            .stores
            .iter_mut()
            .find(|store| store.id == deposit)
            .and_then(|store| store.deposit.as_mut())
            .unwrap()
            .partial_withdrawal = true;
        assert!(
            preview_deposit_close(&vault, &deposit, day("2026-11-22"))
                .unwrap()
                .partial_withdrawal
        );
        let mut all = part.clone();
        all.partial = Some(amount("250000"));
        assert!(
            close_deposit(&mut vault, all, day("2026-11-22")).is_err(),
            "all is a closing"
        );
        let item = close_deposit(&mut vault, part, day("2026-11-22")).unwrap();
        assert_eq!(item.amount, amount("50000"), "no interest is lost or paid");
        assert_eq!(item.state, ExpectedState::InTransit);
    }
}
