//! «Вернуть на вклад» (redesign v3.4, v34-q6, T112): an open closing of a deposit is cancelled and its money stays on
//! the deposit. The interest it earned while waiting is offered, never booked on its own.

use chrono::NaiveDate;

use crate::error::{Error, Result};
use crate::ipc_contract::{DepositReturnPreview, ReturnToDepositInput};
use crate::money::interest::{INTEREST_CATEGORY, deposit_asset, interest_between};
use crate::service::Session;
use crate::usecases::money::transactions::add_transaction;
use crate::usecases::planning::expected::set_expected_state;
use kopek_base::Amount;
use kopek_model::{
    ExpectedItem, ExpectedSource, ExpectedState, KindDetails, PriceStamp, TopupTx, Transaction,
    TxMeta,
};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn closing_of<'doc>(
    vault: &'doc Session,
    expected_id: &str,
) -> Result<(&'doc ExpectedItem, String)> {
    let item = vault
        .doc
        .expected
        .iter()
        .find(|item| item.id == expected_id)
        .ok_or_else(|| Error::NotFound(format!("expected {expected_id}")))?;
    let Some(ExpectedSource::Deposit { store_id }) = &item.source else {
        return Err(invalid("only a deposit closing goes back to the deposit"));
    };
    if !item.state.open() {
        return Err(invalid("the closing is no longer open"));
    }
    Ok((item, store_id.clone()))
}

/// What going back to the deposit on `today` offers: the deposit's interest from the closing day to yesterday.
pub fn preview_return_to_deposit(
    vault: &Session,
    expected_id: &str,
    today: NaiveDate,
) -> Result<DepositReturnPreview> {
    let (item, store_id) = closing_of(vault, expected_id)?;
    let store = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == store_id)
        .ok_or_else(|| Error::NotFound(format!("store {store_id}")))?;
    let terms = store
        .deposit
        .as_ref()
        .ok_or_else(|| invalid("only a deposit is closed"))?;
    let books = vault.books();
    let since = item
        .created_at
        .get(..10)
        .and_then(|raw| NaiveDate::parse_from_str(raw, "%Y-%m-%d").ok())
        .unwrap_or(today);
    let yesterday = today.pred_opt().unwrap_or(today);
    Ok(DepositReturnPreview {
        expected_id: item.id.clone(),
        store_id: store.id.clone(),
        asset: deposit_asset(&books, store),
        since: since.format("%Y-%m-%d").to_string(),
        waiting_interest: interest_between(&books, store, terms, since, yesterday),
    })
}

/// Cancel the closing; a positive `interest` (what the user accepted of the offer) is booked as the deposit's interest
/// on `today`.
pub fn return_to_deposit(
    vault: &mut Session,
    input: ReturnToDepositInput,
    today: NaiveDate,
) -> Result<ExpectedItem> {
    let preview = preview_return_to_deposit(vault, &input.expected_id, today)?;
    let interest = input.interest.unwrap_or(Amount::ZERO);
    if interest < Amount::ZERO {
        return Err(invalid("the interest cannot be negative"));
    }
    if interest.is_positive() {
        let mut meta = TxMeta::new("% за ожидание");
        meta.categories = vec![INTEREST_CATEGORY.to_string()];
        meta.timestamp = format!("{}T09:00:00Z", today.format("%Y-%m-%d"));
        add_transaction(
            vault,
            Transaction::Topup(TopupTx {
                parts: Vec::new(),
                distribution: None,
                meta,
                store_id: preview.store_id.clone(),
                asset: preview.asset.clone(),
                amount: interest,
                fee: None,
                from: None,
                details: KindDetails::default(),
                price: PriceStamp::default(),
            }),
        )?;
    }
    set_expected_state(vault, &input.expected_id, ExpectedState::Cancelled)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::service::test_support::*;
    use crate::usecases::planning::deposit_close::close_deposit;
    use crate::usecases::planning::deposit_close::tests::{day, input, sber};

    #[test]
    fn return_to_deposit_offers_the_waiting_interest_and_books_only_what_is_accepted() {
        let (_dir, mut vault) = empty_vault();
        let (card, deposit) = sber(&mut vault);
        let item =
            close_deposit(&mut vault, input(&card, &deposit, true), day("2026-11-22")).unwrap();
        vault.doc.expected[0].created_at = "2026-11-22T10:00:00Z".into();
        let offer = preview_return_to_deposit(&vault, &item.id, day("2026-12-01")).unwrap();
        assert_eq!(offer.since, "2026-11-22");
        assert_eq!(offer.store_id, deposit);
        // 9 days at 16 % on 250 000: 250 000 × 0.16 × 9 / 365.
        assert_eq!(offer.waiting_interest, amount("986.30"));

        let before = vault.doc.transactions.len();
        let back = return_to_deposit(
            &mut vault,
            ReturnToDepositInput {
                expected_id: item.id.clone(),
                interest: Some(amount("900")),
            },
            day("2026-12-01"),
        )
        .unwrap();
        assert_eq!(back.state, ExpectedState::Cancelled);
        assert_eq!(vault.doc.transactions.len(), before + 1);
        assert!(
            preview_return_to_deposit(&vault, &item.id, day("2026-12-01")).is_err(),
            "once"
        );
    }

    #[test]
    fn return_to_deposit_without_the_offer_books_nothing() {
        let (_dir, mut vault) = empty_vault();
        let (card, deposit) = sber(&mut vault);
        let item =
            close_deposit(&mut vault, input(&card, &deposit, true), day("2026-11-22")).unwrap();
        let before = vault.doc.transactions.len();
        return_to_deposit(
            &mut vault,
            ReturnToDepositInput {
                expected_id: item.id,
                interest: None,
            },
            day("2026-12-01"),
        )
        .unwrap();
        assert_eq!(vault.doc.transactions.len(), before);
    }
}
