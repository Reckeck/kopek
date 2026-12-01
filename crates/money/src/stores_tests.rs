//! Tests of the stores area: the tree rules on a bare `VaultDoc`, and the
//! scenarios against the delegates they replace.

use super::stores::*;
use kopek_base::error::{Error, StoreTreeViolation, WalletRule};
use kopek_model::VaultDoc;
use kopek_model::{Store, StoreKind};

fn doc_with(stores: Vec<Store>) -> VaultDoc {
    VaultDoc {
        stores,
        ..VaultDoc::default()
    }
}

fn wallet(id: &str, name: &str, parent: Option<&str>) -> Store {
    let mut store = Store::new(name, StoreKind::Bank, "#000");
    store.id = id.into();
    store.parent_id = parent.map(str::to_string);
    store
}

#[test]
fn a_name_taken_among_siblings_is_refused_ignoring_case() {
    let doc = doc_with(vec![wallet("a", "Main", None)]);
    let taken = validate_placement(&doc, None, None, "  main ");
    assert!(matches!(
        taken,
        Err(Error::StoreTree(StoreTreeViolation::NameTaken))
    ));
    assert!(validate_placement(&doc, Some("a"), None, "Main").is_ok());
}

#[test]
fn a_node_cannot_move_under_its_own_subtree() {
    let doc = doc_with(vec![
        wallet("root", "Root", None),
        wallet("child", "Child", Some("root")),
    ]);
    let cycle = validate_placement(&doc, Some("root"), Some("child"), "Root");
    assert!(matches!(cycle, Err(Error::StoreTree(_))));
}

#[test]
fn a_free_name_gets_a_counter_among_siblings() {
    let doc = doc_with(vec![
        wallet("a", "Main", None),
        wallet("b", "Main (2)", None),
    ]);
    assert_eq!(free_name(&doc, "x", None, "Main"), "Main (3)");
    assert_eq!(free_name(&doc, "x", None, "Other"), "Other");
}

#[test]
fn extras_that_do_not_fit_the_kind_are_refused() {
    let doc = doc_with(Vec::new());
    let claims = ExtraClaims {
        custody: true,
        ..ExtraClaims::default()
    };
    let refused = check_store_extras(&doc, StoreKind::Bank, None, true, &claims);
    assert!(matches!(
        refused,
        Err(Error::WalletRule(WalletRule::NotApplicable))
    ));
    assert!(check_store_extras(&doc, StoreKind::Crypto, None, true, &claims).is_ok());
}

#[test]
fn archiving_reaches_the_subtree_and_a_wallet_with_a_child_cannot_be_deleted() {
    let doc = doc_with(vec![
        wallet("root", "Root", None),
        wallet("child", "Child", Some("root")),
    ]);
    let mut affected = plan_archive(&doc, "root", true).unwrap();
    affected.sort();
    assert_eq!(affected, ["child", "root"]);
    assert!(check_deletable(&doc, "root").is_err());
    assert!(check_deletable(&doc, "child").is_ok());
    assert!(matches!(
        check_deletable(&doc, "nope"),
        Err(Error::Missing(_))
    ));
}

#[test]
fn moving_to_the_same_parent_is_a_stay() {
    let doc = doc_with(vec![
        wallet("root", "Root", None),
        wallet("child", "Child", Some("root")),
    ]);
    assert!(matches!(
        plan_move(&doc, "child", Some("root")),
        Ok(StoreMove::Stay(_))
    ));
}

fn holding(store_id: &str, symbol: &str, quantity: &str) -> kopek_model::Holding {
    kopek_model::Holding {
        id: format!("{store_id}-{symbol}"),
        store_id: store_id.into(),
        asset: kopek_model::AssetRef::fiat(symbol, symbol),
        quantity: kopek_base::Amount::parse(quantity).unwrap(),
        avg_cost: None,
    }
}

fn rule_of(result: kopek_base::Result<()>) -> WalletRule {
    match result {
        Err(Error::WalletRule(rule)) => rule,
        other => panic!("expected a wallet rule, got {other:?}"),
    }
}

/// Q61: a parent becomes a group of its sub-accounts only with nothing of its
/// own in any asset; turning its own balance back on is always allowed.
#[test]
fn the_own_balance_goes_off_only_when_it_is_zero_in_every_asset() {
    let mut doc = doc_with(vec![
        wallet("bank", "Bank", None),
        wallet("card", "Card", Some("bank")),
    ]);
    doc.holdings = vec![
        holding("bank", "RUB", "0"),
        holding("bank", "USD", "5"),
        holding("card", "RUB", "100"),
    ];
    assert_eq!(
        rule_of(check_group_only(&doc, "bank", true)),
        WalletRule::OwnBalanceNotEmpty
    );
    doc.holdings.retain(|entry| entry.asset.symbol != "USD");
    assert!(check_group_only(&doc, "bank", true).is_ok());
    assert!(check_group_only(&doc, "bank", false).is_ok());
}

#[test]
fn only_a_parent_with_a_live_sub_account_can_be_a_group() {
    let mut doc = doc_with(vec![
        wallet("bank", "Bank", None),
        wallet("card", "Card", Some("bank")),
        wallet("solo", "Solo", None),
    ]);
    assert_eq!(
        rule_of(check_group_only(&doc, "solo", true)),
        WalletRule::NotApplicable
    );
    assert_eq!(
        rule_of(check_group_only(&doc, "card", true)),
        WalletRule::NotApplicable
    );
    doc.stores[1].archived = true;
    assert_eq!(
        rule_of(check_group_only(&doc, "bank", true)),
        WalletRule::NotApplicable
    );
    assert!(matches!(
        check_group_only(&doc, "nope", true),
        Err(Error::Missing(_))
    ));
}

fn template_on(store_id: &str) -> kopek_model::OperationTemplate {
    kopek_model::OperationTemplate {
        id: "tpl".into(),
        name: "Salary".into(),
        archived: false,
        created_at: "2026-11-24T00:00:00Z".into(),
        kind: kopek_model::TemplateKind::Income,
        store_id: Some(store_id.into()),
        asset: None,
        amount: None,
        categories: Vec::new(),
        comment: String::new(),
        contact_id: None,
        period_rule: None,
        distribution: None,
    }
}

#[test]
fn a_wallet_that_a_template_still_names_cannot_be_deleted() {
    let mut doc = doc_with(vec![wallet("card", "Card", None)]);
    assert!(check_deletable(&doc, "card").is_ok());
    doc.operation_templates.push(template_on("card"));
    assert!(matches!(
        check_deletable(&doc, "card"),
        Err(Error::InvalidInput(_))
    ));
}

#[test]
fn exchange_keys_holdings_and_the_fund_do_not_block_a_delete_and_go_with_it() {
    let mut doc = doc_with(vec![
        wallet("card", "Card", None),
        wallet("sub", "Sub", None),
    ]);
    doc.exchanges.bybit.push(kopek_model::ExchangeKeys {
        store_id: "card".into(),
        api_key: "key".into(),
        api_secret: "secret".into(),
        spot_store_id: None,
        futures_store_id: None,
    });
    doc.exchanges.bybit.push(kopek_model::ExchangeKeys {
        store_id: "other".into(),
        api_key: "key".into(),
        api_secret: "secret".into(),
        spot_store_id: Some("sub".into()),
        futures_store_id: Some("card".into()),
    });
    doc.emergency_fund.scope.store_ids = vec!["card".into()];
    assert!(check_deletable(&doc, "card").is_ok());
    forget_deleted_store(&mut doc, "card");
    assert_eq!(doc.exchanges.bybit.len(), 1);
    assert_eq!(doc.exchanges.bybit[0].futures_store_id, None);
    assert_eq!(doc.exchanges.bybit[0].spot_store_id.as_deref(), Some("sub"));
    assert!(doc.emergency_fund.scope.store_ids.is_empty());
}
