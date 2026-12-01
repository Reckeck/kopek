//! The tax side of an operation (ADR 07, decision 5): the input carries it into `TxMeta.tax`, an empty one is not
//! stored, and an old operation reads none.

use serde_json::json;

use crate::ipc_contract::TransactionInput;
use crate::service::test_support::*;
use crate::usecases::money::transactions::add_transaction;
use kopek_model::{IncomeKind, StoreKind, Transaction, TxTax};

fn topup_input(store_id: &str, tax: serde_json::Value) -> TransactionInput {
    serde_json::from_value(json!({
        "type": "topup",
        "common": {
            "timestamp": "2026-03-01T08:00:00Z", "comment": "Акт 12", "categories": ["salary"], "flow_id": null,
            "contact_id": null, "price_usd": null, "fx_override": null, "tax": tax
        },
        "store_id": store_id,
        "asset": { "symbol": "USD", "name": "US Dollar", "coingecko_id": null, "chain": "fiat", "contract": null },
        "amount": "1000",
        "fee": null,
        "from": null,
        "details": { "cash_breakdown": null, "unit_price": null, "network": null, "tx_hash": null }
    }))
    .unwrap()
}

#[test]
fn tx_tax_fields_are_kept_from_the_input_and_an_empty_one_is_not_stored() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let marked = topup_input(
        &card,
        json!({ "business": true, "income_kind": "activity", "document_id": "att-1" }),
    );
    let saved = add_transaction(&mut vault, marked.to_transaction()).unwrap();
    assert_eq!(
        saved.meta().tax,
        Some(TxTax {
            business: Some(true),
            income_kind: Some(IncomeKind::Activity),
            document_id: Some("att-1".into()),
            ..TxTax::default()
        })
    );
    let plain =
        add_transaction(&mut vault, topup_input(&card, json!({})).to_transaction()).unwrap();
    assert_eq!(plain.meta().tax, None);
    let without = topup_input(&card, serde_json::Value::Null);
    assert_eq!(without.to_transaction().meta().tax, None);
}

#[test]
fn tx_tax_fields_an_old_operation_reads_none() {
    let income = income("card", "10", "salary");
    let mut stored = serde_json::to_value(&income).unwrap();
    let meta = stored.as_object_mut().unwrap().values_mut().next().unwrap()["meta"]
        .as_object_mut()
        .unwrap();
    assert!(
        !meta.contains_key("tax"),
        "an operation without tax data writes no field"
    );
    meta.remove("tax");
    let read: Transaction = serde_json::from_value(stored).unwrap();
    assert_eq!(read.meta().tax, None);
}
