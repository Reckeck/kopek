//! The cashback rule of a card and what it says about a purchase (receipt-tax-cashback, module 2): set the rule,
//! ask for the proposal, read the cashback of a list of purchases. The booking of an accrual is `cashback_booking`.

use crate::error::{Error, Result};
use crate::ipc_contract::{
    CashbackIncome, ExpectedView, ProposeCashbackInput, PurchaseCashbackView, SetCashbackRuleInput,
};
use crate::model::vault::now_iso;
use crate::service::Session;
use kopek_model::{CashbackProposal, Store, Transaction};
use kopek_money::cashback::{PurchaseQuery, check_rule, propose_cashback};
use kopek_planning::flows::flow_value_in;
use kopek_planning::flows_cashback::purchase_net;

use kopek_model::ExpectedState;

/// Set or remove the cashback rule of an account. The rule is validated (V17) before anything is written.
pub fn set_cashback_rule(vault: &mut Session, input: SetCashbackRuleInput) -> Result<Store> {
    if let Some(rule) = &input.rule {
        check_rule(&vault.doc, rule)?;
    }
    if !vault
        .doc
        .stores
        .iter()
        .any(|store| store.id == input.store_id)
    {
        return Err(Error::Missing(format!("store {}", input.store_id)));
    }
    vault.transact(|tx| {
        tx.collection::<Store>().update(&input.store_id, |store| {
            store.cashback = input.rule;
            store.clone()
        })
    })
}

/// What the rule of the paying account proposes for this purchase; `None` without a rule or under its limits.
pub fn propose(vault: &Session, input: &ProposeCashbackInput) -> Option<CashbackProposal> {
    let now = now_iso();
    let timestamp = input.timestamp.as_deref().unwrap_or(&now);
    let books = vault.books();
    propose_cashback(
        &vault.doc,
        books.rate_book(),
        &input.store_id,
        &PurchaseQuery {
            asset: &input.asset,
            amount: input.amount,
            categories: &input.categories,
            timestamp,
            editing_tx: input.editing_tx_id.as_deref(),
        },
    )
}

/// The cashback of each purchase asked for, in the base currency: one call per visible page of the list. An id that
/// is not a payment of the vault is left out.
pub fn purchase_cashback(vault: &Session, tx_ids: &[String]) -> Vec<PurchaseCashbackView> {
    let books = vault.books();
    let currency = books.base().to_uppercase();
    let links = books.cashback_links();
    tx_ids
        .iter()
        .filter_map(|id| {
            let purchase = vault
                .doc
                .transactions
                .iter()
                .find(|tx| &tx.meta().id == id && matches!(tx, Transaction::Payment(_)))?;
            let numbers = purchase_net(&books, purchase, &currency);
            let linked = links.of(id);
            let confirmed = linked
                .confirmed
                .iter()
                .filter_map(|income| match income {
                    Transaction::Topup(topup) => Some(CashbackIncome {
                        tx_id: topup.meta.id.clone(),
                        amount: topup.amount,
                        asset: topup.asset.clone(),
                        value: flow_value_in(books.rate_book(), income, &currency),
                    }),
                    _ => None,
                })
                .collect();
            let expected = linked
                .expected
                .iter()
                .map(|item| ExpectedView {
                    overdue: item.overdue(&now_iso()[..10]),
                    own_money: item.own_money(),
                    item: (*item).clone(),
                })
                .filter(|view| view.item.state != ExpectedState::Cancelled)
                .collect();
            Some(PurchaseCashbackView {
                tx_id: id.clone(),
                currency: currency.clone(),
                spent: numbers.spent,
                back: numbers.back,
                net: numbers.net,
                confirmed,
                expected,
            })
        })
        .collect()
}
