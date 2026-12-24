//! What was bought (purchase-items W1): the price tags are stored on an expense, measured against the price, replaced
//! and cleared by the whole-form update, trimmed on the way in, and they never move money.

use crate::ipc_contract::{AssetIdent, TransactionInput, TxCommonInput};
use crate::service::test_support::*;
use crate::usecases::money::transactions::{add_transaction, update_transaction};
use kopek_model::{PurchaseItem, ReceiptAmount, StoreKind, Transaction};

fn tag(title: &str, price: &str) -> PurchaseItem {
    PurchaseItem {
        title: title.into(),
        price: amount(price),
        quantity: None,
        product_id: None,
        discount: None,
    }
}

fn priced(mut tx: Transaction, receipt: Option<&str>, items: Vec<PurchaseItem>) -> Transaction {
    tx.meta_mut().receipt = receipt.map(|raw| ReceiptAmount {
        amount: amount(raw),
        currency: "thb".into(),
        estimated: false,
    });
    tx.meta_mut().items = items;
    tx
}

#[test]
fn items_the_owners_example_is_stored_and_the_balance_loses_only_the_charge() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let tags = vec![tag("", "800"), tag("Rice", "400")];
    let saved = add_transaction(
        &mut vault,
        priced(
            payment(&card, "36.80", "market"),
            Some("1200"),
            tags.clone(),
        ),
    )
    .unwrap();
    assert_eq!(saved.meta().items, tags);
    assert_eq!(holding_of(&vault, &card, &usd()), amount("63.20"));
}

#[test]
fn items_above_the_price_or_on_an_income_are_refused_and_nothing_is_written() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let over = priced(
        payment(&card, "36.80", "market"),
        Some("1200"),
        vec![tag("", "800"), tag("", "400.01")],
    );
    assert!(add_transaction(&mut vault, over).is_err());
    let without_receipt = priced(payment(&card, "36.80", "market"), None, vec![tag("", "40")]);
    assert!(add_transaction(&mut vault, without_receipt).is_err());
    let on_income = priced(income(&card, "10", "salary"), None, vec![tag("", "1")]);
    assert!(add_transaction(&mut vault, on_income).is_err());
    assert_eq!(vault.doc.transactions.len(), 1);
}

#[test]
fn items_update_changes_and_clears_them() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let saved = add_transaction(
        &mut vault,
        priced(
            payment(&card, "36.80", "market"),
            Some("1200"),
            vec![tag("", "800")],
        ),
    )
    .unwrap();
    let id = saved.meta().id.clone();
    let more = vec![tag("", "800"), tag("", "400")];
    let changed = update_transaction(
        &mut vault,
        &id,
        priced(saved.clone(), Some("1200"), more.clone()),
    )
    .unwrap();
    assert_eq!(changed.meta().items, more);
    let cleared =
        update_transaction(&mut vault, &id, priced(saved, Some("1200"), Vec::new())).unwrap();
    assert!(cleared.meta().items.is_empty());
}

#[test]
fn items_the_input_trims_the_names() {
    let card = "card".to_string();
    let Transaction::Payment(stored) = payment(&card, "36.80", "market") else {
        unreachable!()
    };
    let input = TransactionInput::Payment {
        common: TxCommonInput {
            comment: "market".into(),
            categories: vec!["groceries".into()],
            items: vec![tag("  Rice  ", "800")],
            ..TxCommonInput::default()
        },
        store_id: card,
        asset: AssetIdent {
            symbol: stored.asset.symbol,
            name: stored.asset.name,
            coingecko_id: stored.asset.coingecko_id,
            chain: stored.asset.chain,
            contract: stored.asset.contract,
        },
        amount: amount("36.80"),
        fee: None,
        to: None,
        details: Default::default(),
    };
    assert_eq!(
        input.to_transaction().meta().items,
        vec![tag("Rice", "800")]
    );
}

#[test]
fn items_discounts_are_stored_and_the_list_is_measured_after_them() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    add_transaction(&mut vault, income(&card, "100", "top up")).unwrap();
    let lines = vec![
        PurchaseItem {
            discount: Some(amount("10")),
            ..tag("Rice", "30")
        },
        tag("Milk", "20"),
    ];
    let mut full = priced(payment(&card, "35", "market"), None, lines.clone());
    assert!(
        add_transaction(&mut vault, full.clone()).is_err(),
        "40 of lines is above 35"
    );
    full.meta_mut().items_discount = Some(amount("5"));
    let saved = add_transaction(&mut vault, full).unwrap();
    assert_eq!(saved.meta().items, lines);
    assert_eq!(saved.meta().items_discount, Some(amount("5")));
    assert_eq!(holding_of(&vault, &card, &usd()), amount("65"));
}

#[test]
fn items_the_input_keeps_a_receipt_discount_only_beside_lines() {
    let card = "card".to_string();
    let Transaction::Payment(stored) = payment(&card, "36.80", "market") else {
        unreachable!()
    };
    let input = |items: Vec<PurchaseItem>| TransactionInput::Payment {
        common: TxCommonInput {
            items,
            items_discount: Some(amount("3")),
            ..TxCommonInput::default()
        },
        store_id: card.clone(),
        asset: AssetIdent {
            symbol: stored.asset.symbol.clone(),
            name: stored.asset.name.clone(),
            coingecko_id: stored.asset.coingecko_id.clone(),
            chain: stored.asset.chain,
            contract: stored.asset.contract.clone(),
        },
        amount: amount("36.80"),
        fee: None,
        to: None,
        details: Default::default(),
    };
    assert_eq!(
        input(vec![tag("Rice", "10")])
            .to_transaction()
            .meta()
            .items_discount,
        Some(amount("3"))
    );
    assert_eq!(
        input(Vec::new()).to_transaction().meta().items_discount,
        None
    );
}
