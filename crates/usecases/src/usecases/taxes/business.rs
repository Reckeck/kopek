//! Business accounts (redesign v3.5, ADR 07, v35-q1): a store marked business keeps its money out of «Можно
//! потратить»; a transfer from it to a personal account («Вывод на личные») is income for the budget. Capital and
//! balances read every store as before.

use crate::error::{Error, Result};
use crate::service::Session;
use kopek_model::{Store, StoreKind};

/// Mark or unmark a business account. A loan is never one: it holds no money.
pub fn set_store_business(vault: &mut Session, id: &str, business: bool) -> Result<Store> {
    let store = vault
        .doc
        .stores
        .iter()
        .find(|store| store.id == id)
        .ok_or_else(|| Error::NotFound(format!("store {id}")))?;
    if business && store.kind == StoreKind::Liability {
        return Err(Error::InvalidInput(
            "a loan cannot be a business account".into(),
        ));
    }
    vault.transact(|tx| {
        tx.collection::<Store>().update(id, |store| {
            store.business = business;
            store.clone()
        })
    })
}

/// Where the account is kept (v35-q7): an ISO code, `None` for the user's own country. Another country than
/// `TaxSettings.country` makes it a foreign account.
pub fn set_store_country(vault: &mut Session, id: &str, country: Option<String>) -> Result<Store> {
    let country = country
        .map(|code| code.trim().to_uppercase())
        .filter(|code| !code.is_empty());
    if country
        .as_deref()
        .is_some_and(|code| code.len() != 2 || !code.chars().all(|char| char.is_ascii_alphabetic()))
    {
        return Err(Error::InvalidInput(
            "a country is a two-letter ISO code".into(),
        ));
    }
    if !vault.doc.stores.iter().any(|store| store.id == id) {
        return Err(Error::NotFound(format!("store {id}")));
    }
    vault.transact(|tx| {
        tx.collection::<Store>().update(id, |store| {
            store.country = country.clone();
            store.clone()
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Amount;
    use crate::model::transaction::{AccountRef, Transaction};
    use crate::model::vault::DailyBudgetMode;
    use crate::planning::daily_budget::daily_budget;
    use crate::service::test_support::*;
    use crate::time::unix_secs;
    use crate::usecases::money::transactions::add_transaction;

    fn dated(mut tx: Transaction, stamp: &str) -> Transaction {
        at(&mut tx, stamp);
        tx
    }

    fn budget_vault() -> (tempfile::TempDir, Session, String, String) {
        let (dir, mut vault) = empty_vault();
        vault.set_base_currency("usd");
        quote_usd(&mut vault);
        vault.doc.settings.savings_rate = Amount::ZERO;
        let card = store(&mut vault, "Card", StoreKind::Bank, None);
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        (dir, vault, card, business)
    }

    fn day(vault: &Session, stamp: &str) -> crate::planning::budget::DailyBudget {
        daily_budget(&vault.books(), unix_secs(stamp).unwrap(), "UTC")
    }

    #[test]
    fn business_account_money_is_out_of_spendable_until_it_is_withdrawn() {
        let (_dir, mut vault, card, business) = budget_vault();
        vault.doc.settings.daily_budget_mode = DailyBudgetMode::UntilIncome;
        add_transaction(
            &mut vault,
            dated(income(&card, "1100", "salary"), "2026-03-01T08:00:00Z"),
        )
        .unwrap();
        add_transaction(
            &mut vault,
            dated(income(&business, "2200", "salary"), "2026-03-02T08:00:00Z"),
        )
        .unwrap();
        // The 21st: 11 days left in March; both accounts count while the second is personal.
        assert_eq!(day(&vault, "2026-03-21T12:00:00Z").per_day, amount("300"));

        let marked = set_store_business(&mut vault, &business, true).unwrap();
        assert!(marked.business);
        assert_eq!(day(&vault, "2026-03-21T12:00:00Z").per_day, amount("100"));

        let withdraw = transfer_between(
            AccountRef::Store(business.clone()),
            AccountRef::Store(card.clone()),
            usd(),
            "1100",
        );
        add_transaction(&mut vault, dated(withdraw, "2026-03-21T09:00:00Z")).unwrap();
        assert_eq!(day(&vault, "2026-03-21T12:00:00Z").per_day, amount("200"));
    }

    #[test]
    fn business_account_income_is_not_the_months_income_but_a_withdrawal_is() {
        let (_dir, mut vault, card, business) = budget_vault();
        set_store_business(&mut vault, &business, true).unwrap();
        add_transaction(
            &mut vault,
            dated(income(&business, "6200", "salary"), "2026-03-01T08:00:00Z"),
        )
        .unwrap();
        assert_eq!(day(&vault, "2026-03-02T12:00:00Z").income, Amount::ZERO);
        let withdraw = transfer_between(
            AccountRef::Store(business),
            AccountRef::Store(card),
            usd(),
            "3100",
        );
        add_transaction(&mut vault, dated(withdraw, "2026-03-01T09:00:00Z")).unwrap();
        let month = day(&vault, "2026-03-02T12:00:00Z");
        assert_eq!(
            month.income,
            amount("3100"),
            "«Вывод на личные» is the person's income"
        );
        assert_eq!(month.per_day, amount("100"));
    }

    #[test]
    fn business_account_a_loan_cannot_be_one() {
        let (_dir, mut vault, _card, _business) = budget_vault();
        let loan = store(&mut vault, "Loan", StoreKind::Liability, None);
        assert!(set_store_business(&mut vault, &loan, true).is_err());
        assert!(set_store_business(&mut vault, "missing", true).is_err());
    }
}
