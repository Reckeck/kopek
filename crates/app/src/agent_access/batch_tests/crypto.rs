//! Crypto: a followed address forgotten, a correction laid over one of its
//! operations, staged exchange fills dropped and the hand-kept wallets
//! archived, each run as the agent with invented records. None of them books
//! or deletes an operation on an account the module reads.

use kopek_base::calendar::{iso, now_secs};
use kopek_crypto::kdf_profile::{KDF_MEM_KIB_MIN, KdfParams};
use kopek_model::{
    Chain, CryptoAccount, CryptoPosition, CryptoTx, CryptoTxKind, PendingImport, TrackingRef,
};
use kopek_usecases::ipc_contract::cryptotrack::operations::CryptoSetOverrideInput;
use kopek_usecases::usecases::cryptotrack::operations;
use serde_json::json;

use super::Harness;
use super::fixtures::{amount, income};

const ACCOUNT: &str = "invented-account";
const EVENT: &str = "invented-event";

/// A followed address with one open position, one operation sent to an
/// invented address and a wallet the module made for it; the wallet's id.
fn followed_address(harness: &Harness) -> String {
    let wallet = harness.bank("Invented followed wallet");
    let now = iso(now_secs());
    harness.seed(|vault| {
        let doc = &mut vault.doc;
        doc.crypto_accounts.push(CryptoAccount {
            id: ACCOUNT.into(),
            name: "Invented wallet".into(),
            chain: Chain::Ethereum,
            address: "0x00000000000000000000000000000000000000aa".into(),
            source: None,
            archived: false,
            note: String::new(),
            created_at: now.clone(),
            speaks_for: None,
        });
        doc.crypto_positions.push(CryptoPosition {
            id: "invented-position".into(),
            account_id: ACCOUNT.into(),
            chain: Chain::Ethereum,
            protocol: "aave-v3".into(),
            name: "Invented supply".into(),
            legs: Vec::new(),
            receipts: Vec::new(),
            updated_at: now.clone(),
        });
        doc.crypto_events.push(CryptoTx {
            id: EVENT.into(),
            chain: Chain::Ethereum,
            account_id: ACCOUNT.into(),
            time: now.clone(),
            block: None,
            from: "0x00000000000000000000000000000000000000aa".into(),
            to: "0x00000000000000000000000000000000000000bb".into(),
            legs: Vec::new(),
            gas: None,
            protocol: None,
            method: None,
            kind: CryptoTxKind::Transfer,
            raw: None,
            purchase: None,
            tracking: TrackingRef::ChainTx {
                chain: Chain::Ethereum,
                hash: "0xinvented".into(),
            },
        });
        if let Some(store) = doc.stores.iter_mut().find(|store| store.id == wallet) {
            store.crypto_account_id = Some(ACCOUNT.into());
        }
        Ok(())
    });
    wallet
}

#[test]
fn forgetting_an_address_drops_its_positions_and_archives_its_wallet() {
    let harness = Harness::new();
    followed_address(&harness);
    let (_, counts) = harness.applied(
        "crypto_forget_account",
        json!({ "input": { "account_id": ACCOUNT } }),
    );
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 1, 2),
        "the account and its position go, the wallet is archived"
    );
    assert!(
        harness
            .doc()
            .crypto_events
            .iter()
            .any(|event| event.id == EVENT),
        "its operations stay"
    );
}

#[test]
fn a_correction_annotates_the_operation_its_fiat_side_and_its_contact() {
    let harness = Harness::new();
    let bank = harness.bank("Invented Bank");
    let fiat = harness.booked(&income(&bank, "100"));
    followed_address(&harness);
    let contact = harness.owner(
        "create_contact",
        json!({ "input": { "name": "Invented Exchange Desk", "kind": "company", "note": "", "accounts": [] } }),
    );
    let contact = contact["id"].as_str().expect("id").to_string();
    let operations_before = harness.doc().transactions.len();
    let input = CryptoSetOverrideInput {
        event_id: EVENT.into(),
        comment: Some("Invented note".into()),
        contact_id: Some(contact),
        link_transaction_id: Some(fiat),
        ..CryptoSetOverrideInput::default()
    };
    let (_, counts) = harness.applied_body("crypto_set_override", |vault| {
        operations::crypto_set_override(vault, &input).map(|result| json!(result.applied))
    });
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (1, 2, 0),
        "the correction; the fiat operation joins its chain, the contact learns the address"
    );
    assert_eq!(harness.doc().transactions.len(), operations_before);
}

#[test]
fn dropping_staged_fills_remembers_them_and_books_nothing() {
    let harness = Harness::new();
    let exchange = harness.bank("Invented Exchange");
    harness.seed(|vault| {
        for exec in ["invented-fill-1", "invented-fill-2"] {
            vault.doc.pending_imports.push(PendingImport {
                exec_id: exec.into(),
                store_id: exchange.clone(),
                category: "spot".into(),
                symbol: "BTCUSDT".into(),
                side: "Buy".into(),
                asset_bought: "BTC".into(),
                qty_bought: amount("0.01"),
                asset_sold: "USDT".into(),
                qty_sold: amount("1000"),
                price: amount("100000"),
                fee: amount("1"),
                fee_asset: "USDT".into(),
                occurred_at: iso(now_secs()),
                comment: String::new(),
                is_maker: None,
                closed_size: None,
                ..PendingImport::default()
            });
        }
        Ok(())
    });
    let operations_before = harness.doc().transactions.len();
    let (_, counts) = harness.applied(
        "discard_pending_imports",
        json!({ "input": { "exec_ids": [] } }),
    );
    assert_eq!(counts.removed, 2, "both fills: {counts:?}");
    let doc = harness.doc();
    assert_eq!(doc.discarded_imports.len(), 2);
    assert_eq!(doc.transactions.len(), operations_before);
}

#[test]
fn archiving_hand_kept_wallets_at_level_three_only_flags_them() {
    let harness = Harness::new();
    harness.seed(|vault| {
        vault
            .raise_to_crypto(
                "",
                "Invented-Harbour-Lantern-2026!",
                KdfParams::hardened(KDF_MEM_KIB_MIN, 1, 1),
                |_| {},
            )
            .map(drop)
    });
    let wallet = harness.owner(
        "create_store",
        json!({ "input": { "name": "Invented cold wallet", "kind": "crypto", "color": "#123456", "note": "" } }),
    );
    let wallet = wallet["id"].as_str().expect("id").to_string();
    harness.booked(&income(&wallet, "50"));
    let operations_before = harness.doc().transactions.len();
    let (_, counts) = harness.applied("crypto_archive_manual_wallets", json!({}));
    assert_eq!(
        (counts.added, counts.changed, counts.removed),
        (0, 1, 0),
        "the wallet is archived"
    );
    let doc = harness.doc();
    assert_eq!(doc.transactions.len(), operations_before);
    assert!(
        doc.stores
            .iter()
            .any(|store| store.id == wallet && store.archived)
    );
}
