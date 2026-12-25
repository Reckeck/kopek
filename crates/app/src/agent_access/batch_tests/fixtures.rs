//! Invented records for the touches tests, made through the owner's own
//! commands (no batch) so each test starts from a vault the way the app
//! builds it.

use kopek_base::{Amount, Result};
use kopek_model::Transaction;
use kopek_usecases::ipc_contract::{AssetIdent, TransactionInput, TxCommonInput};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::money::transactions::CreationRules;
use kopek_usecases::usecases::money::{rates, transactions};
use serde_json::json;

use super::Harness;

pub(super) fn amount(raw: &str) -> Amount {
    Amount::parse(raw).expect("an amount")
}

fn usd() -> AssetIdent {
    AssetIdent {
        symbol: "USD".into(),
        name: "US Dollar".into(),
        chain: Some(kopek_model::Chain::Fiat),
        ..AssetIdent::default()
    }
}

fn common(comment: &str, categories: &[&str]) -> TxCommonInput {
    TxCommonInput {
        comment: comment.into(),
        categories: categories.iter().map(|key| key.to_string()).collect(),
        price_usd: Some(amount("1")),
        ..TxCommonInput::default()
    }
}

/// An income of `raw` USD on `store`.
pub(super) fn income(store: &str, raw: &str) -> TransactionInput {
    TransactionInput::Topup {
        common: common("invented salary", &["salary"]),
        store_id: store.into(),
        asset: usd(),
        amount: amount(raw),
        fee: None,
        from: None,
        details: Default::default(),
        parts: Vec::new(),
    }
}

/// A payment of `raw` USD from `store` in `categories`.
pub(super) fn payment(store: &str, raw: &str, categories: &[&str]) -> TransactionInput {
    TransactionInput::Payment {
        common: common("invented shop", categories),
        store_id: store.into(),
        asset: usd(),
        amount: amount(raw),
        fee: None,
        to: None,
        details: Default::default(),
    }
}

/// The vault step of `add_transaction`, as its handler runs it.
pub(super) fn add(vault: &mut Session, mut input: TransactionInput) -> Result<Transaction> {
    rates::resolve_input_price(vault, &mut input)?;
    let rules = CreationRules {
        no_period_rule: input.common().no_period_rule,
        ..CreationRules::default()
    };
    transactions::add_transaction_ruled(
        vault,
        input.to_transaction(),
        input.property_id().as_deref(),
        &rules,
    )
}

/// The vault step of `update_transaction`, as its handler runs it.
pub(super) fn update(
    vault: &mut Session,
    id: &str,
    mut draft: TransactionInput,
) -> Result<Transaction> {
    rates::resolve_input_price(vault, &mut draft)?;
    let edited =
        kopek_money::rebase::rebase_transaction(&vault.doc, id, None, draft.to_transaction())?;
    transactions::update_transaction_for(vault, id, edited, draft.property_id().as_deref())
}

impl Harness {
    /// A bank account of the owner's.
    pub(super) fn bank(&self, name: &str) -> String {
        let store = self.owner(
            "create_store",
            json!({ "input": { "name": name, "kind": "bank", "color": "#123456", "note": "" } }),
        );
        store["id"].as_str().expect("id").to_string()
    }

    /// An operation the owner booked (the vault step of `add_transaction`).
    pub(super) fn booked(&self, transaction: &TransactionInput) -> String {
        let transaction = transaction.clone();
        self.seed(|vault| add(vault, transaction)).meta().id.clone()
    }

    /// A bank with an income of 1000 USD and two payments on it.
    pub(super) fn bank_with_payments(&self) -> (String, Vec<String>) {
        let bank = self.bank("Invented Bank");
        self.booked(&income(&bank, "1000"));
        let first = self.booked(&payment(&bank, "10", &["groceries"]));
        let second = self.booked(&payment(&bank, "20", &["groceries"]));
        (bank, vec![first, second])
    }
}

/// The operation an automation books, from a booking input.
fn draft_of(input: &TransactionInput) -> kopek_model::TransactionDraft {
    match input.to_transaction() {
        Transaction::Topup(inner) => kopek_model::TransactionDraft::Topup(inner),
        Transaction::Payment(inner) => kopek_model::TransactionDraft::Payment(inner),
        other => panic!("no draft for {other:?}"),
    }
}

impl Harness {
    /// A monthly automation paying `raw` USD from `store`, starting `starts_at`.
    pub(super) fn automation(&self, store: &str, raw: &str, starts_at: &str) -> String {
        let draft = kopek_usecases::planning::automations::AutomationDraft {
            name: "Invented rent".into(),
            active: true,
            preset: None,
            schedule: kopek_model::Schedule::Monthly { day: 1 },
            starts_at: starts_at.into(),
            template: draft_of(&payment(store, raw, &["groceries"])),
            amount_mode: kopek_model::AmountMode::Fixed,
            workday_shift: kopek_model::WorkdayShift::Back,
            property_id: None,
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
        };
        self.seed(|vault| {
            kopek_usecases::usecases::planning::automations::create_automation(vault, draft)
        })
        .id
    }
}
