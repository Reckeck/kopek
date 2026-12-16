//! What still holds a wallet: the list has no blocking link exactly when the delete passes.

use super::store_links::*;
use super::stores::{check_deletable, forget_deleted_store};
use kopek_base::error::Error;
use kopek_model::{Store, StoreKind, TxProperty, Valuation, VaultDoc};
use serde_json::{Value, json};

const ID: &str = "home";

fn wallet(id: &str, parent: Option<&str>) -> Store {
    let mut store = Store::new(id, StoreKind::Property, "#000");
    store.id = id.into();
    store.parent_id = parent.map(str::to_string);
    store
}

fn doc_with_home() -> VaultDoc {
    VaultDoc {
        stores: vec![wallet(ID, None)],
        ..VaultDoc::default()
    }
}

fn kinds(doc: &VaultDoc) -> Vec<LinkKind> {
    store_links(doc, ID)
        .unwrap()
        .into_iter()
        .map(|link| link.kind)
        .collect()
}

/// The law: for a deletable wallet the list holds no blocking link exactly when the delete passes.
fn assert_agrees(doc: &VaultDoc) {
    let links = store_links(doc, ID).unwrap();
    assert_eq!(
        !links.iter().any(StoreLink::blocks),
        check_deletable(doc, ID).is_ok(),
        "links {links:?}"
    );
}

fn valuation_of(store_id: &str) -> Valuation {
    Valuation {
        id: format!("val-{store_id}"),
        store_id: store_id.into(),
        asset_key: "asset".into(),
        date: "2026-01-01".into(),
        unit_price: kopek_base::Amount::ZERO,
        currency: "rub".into(),
        note: None,
    }
}

#[test]
fn a_bare_wallet_has_no_links_and_deletes() {
    let doc = doc_with_home();
    assert!(store_links(&doc, ID).unwrap().is_empty());
    assert_agrees(&doc);
}

#[test]
fn a_tied_operation_is_one_link_to_the_operation() {
    let mut doc = doc_with_home();
    doc.tx_properties = vec![
        TxProperty {
            tx_id: "t1".into(),
            property_id: ID.into(),
        },
        TxProperty {
            tx_id: "t2".into(),
            property_id: ID.into(),
        },
    ];
    let links = store_links(&doc, ID).unwrap();
    assert_eq!(links.len(), 2);
    assert!(links.iter().all(|link| link.kind == LinkKind::Operation));
    assert_eq!(links[0].link.as_deref(), Some("open:tx:t1"));
    assert_agrees(&doc);
}

#[test]
fn a_pledged_loan_and_a_sub_account_are_listed_by_name() {
    let mut doc = doc_with_home();
    let mut loan = wallet("loan", None);
    loan.name = "Mortgage".into();
    loan.secured_by = Some(ID.into());
    let mut sub = wallet("sub", Some(ID));
    sub.name = "Garage".into();
    doc.stores.extend([loan, sub]);
    let links = store_links(&doc, ID).unwrap();
    let named: Vec<_> = links
        .iter()
        .map(|link| (link.kind, link.title.as_str()))
        .collect();
    assert_eq!(
        named,
        [
            (LinkKind::SubAccount, "Garage"),
            (LinkKind::Account, "Mortgage")
        ]
    );
    assert_agrees(&doc);
}

#[test]
fn valuations_notices_and_finished_runs_do_not_block_and_valuations_go() {
    let mut doc = doc_with_home();
    doc.valuations = vec![valuation_of(ID), valuation_of("other")];
    doc.notification_log = vec![kopek_model::NoticeRecord {
        key: format!("rent:{ID}"),
        category: kopek_model::NoticeCategory::Rent,
        title: ID.into(),
        body: ID.into(),
        link: Some(format!("open:store:{ID}")),
        at: "2026-01-01T00:00:00Z".into(),
        delivered_at: "2026-01-01T00:00:00Z".into(),
        read: false,
    }];
    assert!(store_links(&doc, ID).unwrap().is_empty());
    assert_agrees(&doc);
    forget_deleted_store(&mut doc, ID);
    assert_eq!(doc.valuations.len(), 1);
    assert_eq!(doc.valuations[0].store_id, "other");
}

#[test]
fn the_other_wallets_own_records_are_left_alone() {
    let mut doc = doc_with_home();
    doc.stores.push(wallet("flat", None));
    doc.valuations = vec![valuation_of("flat")];
    forget_deleted_store(&mut doc, ID);
    assert_eq!(doc.valuations.len(), 1);
}

#[test]
fn cash_and_a_missing_wallet_keep_their_own_refusals() {
    let doc = doc_with_home();
    assert!(matches!(
        check_deletable(&doc, "nope"),
        Err(Error::Missing(_))
    ));
}

/// Fields that never block: the sync bookkeeping, history readers survive without the wallet, and what the
/// delete cleans itself. Written out here on purpose: a new collection is not on it, so it must show as `other`.
const NEVER_BLOCKS: &[&str] = &[
    "sync",
    "notification_log",
    "import_runs",
    "health_last",
    "workflow_runs",
    "holdings",
    "exchanges",
    "emergency_fund",
    "valuations",
    "deposit_rate_sources",
    "bank_cards",
    "attachments",
    "settings",
];

/// Collections with a kind of their own.
const NAMED: &[(&str, LinkKind)] = &[
    ("stores", LinkKind::Account),
    ("transactions", LinkKind::Operation),
    ("tx_properties", LinkKind::Operation),
    ("utility_items", LinkKind::Utility),
    ("operation_templates", LinkKind::Template),
    ("reminders", LinkKind::Reminder),
    ("goals", LinkKind::Goal),
    ("budgets", LinkKind::Budget),
    ("documents", LinkKind::Document),
    ("expected", LinkKind::Expected),
    ("workflows", LinkKind::Workflow),
    ("workflow_waits", LinkKind::Workflow),
    ("workflow_queue", LinkKind::Workflow),
    ("workflow_state", LinkKind::Workflow),
    ("workflow_vars", LinkKind::Other),
    ("price_alerts", LinkKind::Alert),
    ("envelopes", LinkKind::Envelope),
    ("contacts", LinkKind::Contact),
    ("shared_events", LinkKind::SharedEvent),
    ("categorization_rules", LinkKind::Rule),
    ("calc_scenarios", LinkKind::Scenario),
    ("pending_imports", LinkKind::PendingImport),
];

/// The document as `store_links` reads it: the wallet itself is already out of `stores`.
fn bare_value() -> Value {
    let mut value = serde_json::to_value(doc_with_home()).unwrap();
    value["stores"] = json!([]);
    value
}

fn planted(field: &str) -> Value {
    let mut value = bare_value();
    let record = json!({ "id": "r1", "workflow_id": "w1", "tx_id": "r1", "ref": ID });
    let slot = value.get_mut(field).unwrap();
    match slot {
        Value::Array(items) => items.push(record),
        other => *other = record,
    }
    value
}

#[test]
fn an_id_planted_in_any_field_of_the_document_is_found_or_named_as_history() {
    let base = bare_value();
    for field in base.as_object().unwrap().keys() {
        let found = links_in(&planted(field), ID);
        if NEVER_BLOCKS.contains(&field.as_str()) {
            continue;
        }
        let expected = NAMED
            .iter()
            .find(|(name, _)| name == field)
            .map_or(LinkKind::Other, |(_, kind)| *kind);
        let in_field: Vec<_> = found.iter().filter(|link| link.kind == expected).collect();
        assert!(
            !in_field.is_empty(),
            "{field}: a planted id is not reported as {expected:?}: {found:?}"
        );
        if expected == LinkKind::Other {
            assert!(
                found.iter().any(|link| &link.title == field),
                "{field}: other must carry the collection name: {found:?}"
            );
        }
    }
}

#[test]
fn history_in_the_never_blocks_fields_stays_silent() {
    for field in ["sync", "notification_log", "import_runs", "health_last"] {
        let mut value = planted(field);
        if field == "sync" {
            value = bare_value();
            value["sync"] = json!({ "ref": ID });
        }
        assert!(links_in(&value, ID).is_empty(), "{field}");
    }
}

#[test]
fn a_finished_run_is_history_a_waiting_or_asking_one_is_not() {
    for (outcome, blocks) in [
        (json!("done"), false),
        (json!({ "failed": { "message": ID } }), false),
        (json!({ "stopped": { "reason": ID } }), false),
        (
            json!({ "waiting": { "until": "2026-01-01T00:00:00Z" } }),
            true,
        ),
        (
            json!({ "asking": { "node_id": "n", "question": ID } }),
            true,
        ),
    ] {
        let mut value = bare_value();
        value["workflows"] = json!([{ "id": "w1", "name": "Rent run" }]);
        value["workflow_runs"] =
            json!([{ "id": "r1", "workflow_id": "w1", "outcome": outcome, "note": ID }]);
        let found = links_in(&value, ID);
        assert_eq!(!found.is_empty(), blocks, "{outcome}");
        if blocks {
            assert_eq!(found[0].kind, LinkKind::Workflow);
            assert_eq!(found[0].title, "Rent run");
            assert_eq!(found[0].link.as_deref(), Some("open:workflow:w1"));
        }
    }
}

#[test]
fn records_of_one_thing_count_once_per_link() {
    let mut value = bare_value();
    value["workflows"] = json!([{ "id": "w1", "name": "Rent run", "ref": ID }]);
    value["workflow_waits"] = json!([{ "id": "x", "workflow_id": "w1", "ref": ID }]);
    value["reminders"] = json!([{ "id": "a", "ref": ID }, { "id": "b", "ref": ID }]);
    let found = links_in(&value, ID);
    let workflow = found.iter().find(|link| link.kind == LinkKind::Workflow);
    assert_eq!(workflow.map(|link| link.count), Some(2));
    assert_eq!(
        found
            .iter()
            .filter(|link| link.kind == LinkKind::Reminder)
            .count(),
        2
    );
}

#[test]
fn a_template_blocks_and_is_named() {
    let mut doc = doc_with_home();
    let mut template = kopek_model::OperationTemplate {
        id: "tpl".into(),
        name: "Rent".into(),
        archived: false,
        created_at: "2026-11-24T00:00:00Z".into(),
        kind: kopek_model::TemplateKind::Income,
        store_id: Some(ID.into()),
        asset: None,
        amount: None,
        categories: Vec::new(),
        comment: String::new(),
        contact_id: None,
        period_rule: None,
        distribution: None,
    };
    doc.operation_templates.push(template.clone());
    assert_eq!(kinds(&doc), [LinkKind::Template]);
    assert_agrees(&doc);
    template.store_id = None;
    doc.operation_templates = vec![template];
    assert_agrees(&doc);
}

#[test]
fn the_wallets_own_records_go_with_it_and_a_preference_is_cleared() {
    use kopek_model::{
        Attachment, AttachmentKey, AttachmentKind, DashboardWidgetCfg, EntityKind, EntityRef,
    };
    let attachment = |id: &str, owner: &str| Attachment {
        id: id.into(),
        owner: EntityRef {
            kind: EntityKind::Store,
            id: owner.into(),
        },
        kind: AttachmentKind::Link,
        title: id.into(),
        url: None,
        mime: None,
        size: 0,
        sha256: None,
        created_at: "2026-01-01T00:00:00Z".into(),
        removed_at: None,
    };
    let mut doc = doc_with_home();
    doc.attachments = vec![attachment("mine", ID), attachment("theirs", "other")];
    doc.attachment_keys = ["mine", "theirs"]
        .map(|id| AttachmentKey {
            id: id.into(),
            key: "k".into(),
        })
        .to_vec();
    doc.deposit_rate_sources = vec![kopek_model::DepositRateSource {
        store_id: ID.into(),
        source_id: "src".into(),
    }];
    doc.bank_cards = vec![kopek_model::BankCard {
        bank: "demo".into(),
        mask: "1111".into(),
        store_id: ID.into(),
    }];
    doc.settings.dashboard_widgets = vec![DashboardWidgetCfg {
        id: "w".into(),
        store_id: Some(ID.into()),
        ..DashboardWidgetCfg::default()
    }];
    assert!(store_links(&doc, ID).unwrap().is_empty());
    assert_agrees(&doc);
    forget_deleted_store(&mut doc, ID);
    assert_eq!(doc.attachments.len(), 1);
    assert_eq!(doc.attachments[0].id, "theirs");
    assert_eq!(doc.attachment_keys.len(), 1);
    assert!(doc.deposit_rate_sources.is_empty());
    assert!(doc.bank_cards.is_empty());
    assert_eq!(doc.settings.dashboard_widgets[0].store_id, None);
}

#[test]
fn records_the_user_can_open_are_named_and_a_service_collection_stays_other() {
    let mut value = bare_value();
    value["envelopes"] = json!([{ "id": "e", "name": "Trip", "store_id": ID }]);
    value["price_alerts"] = json!([{ "id": "a", "asset": { "symbol": "BTC" }, "store_id": ID }]);
    value["pending_imports"] =
        json!([{ "exec_id": "1", "store_id": ID }, { "exec_id": "2", "store_id": ID }]);
    value["workflow_vars"] = json!([{ "name": "v", "scope": "global", "value": ID }]);
    let found = links_in(&value, ID);
    let by = |kind| found.iter().find(|link| link.kind == kind).unwrap();
    assert_eq!(by(LinkKind::Envelope).title, "Trip");
    assert_eq!(by(LinkKind::Alert).title, "BTC");
    value["utility_items"] = json!([{ "id": "u", "name": "Rent", "property_id": ID }]);
    let rent = links_in(&value, ID);
    let rent = rent
        .iter()
        .find(|link| link.kind == LinkKind::Utility)
        .unwrap();
    assert_eq!(
        rent.link.as_deref(),
        Some("money-regular?view=utilities&item=u&property=home")
    );
    assert_eq!(by(LinkKind::Alert).link.as_deref(), Some("open:alert:a"));
    assert_eq!(by(LinkKind::PendingImport).count, 2);
    assert_eq!(by(LinkKind::Other).title, "workflow_vars");
}

fn utility(id: &str, property: &str, paid_from: Option<&str>) -> kopek_model::UtilityItem {
    kopek_model::UtilityItem {
        id: id.into(),
        name: id.into(),
        active: true,
        kind: kopek_model::UtilityKind::Static {
            amount: kopek_base::Amount::ZERO,
        },
        currency: "RUB".into(),
        property_id: property.into(),
        store_id: paid_from.map(str::to_string),
        category: "utilities".into(),
        rates: Vec::new(),
        credit_formula: None,
        move_credit: None,
        archived_with_property: None,
    }
}

#[test]
fn a_propertys_own_items_and_bill_reminders_go_with_it_and_do_not_block() {
    let mut doc = doc_with_home();
    doc.utility_items = vec![
        utility("water", ID, None),
        utility("rent", ID, Some("card")),
    ];
    doc.reminders = vec![kopek_model::Reminder {
        source: Some(kopek_model::ReminderSource {
            kind: kopek_model::ReminderSourceKind::Utilities,
            id: ID.into(),
        }),
        muted: true,
        ..serde_json::from_value(
            json!({ "id": "pay", "text": "Pay", "due_at": "2026-01-01", "done": false }),
        )
        .unwrap()
    }];
    let links = store_links(&doc, ID).unwrap();
    assert_eq!(links.len(), 3, "{links:?}");
    assert!(links.iter().all(|link| link.goes_with), "{links:?}");
    assert!(check_deletable(&doc, ID).is_ok());
    assert_agrees(&doc);
}

#[test]
fn another_propertys_item_paid_from_the_wallet_still_blocks() {
    let mut doc = doc_with_home();
    doc.stores.push(wallet("flat", None));
    doc.utility_items = vec![utility("gas", "flat", Some(ID))];
    let links = store_links(&doc, ID).unwrap();
    assert_eq!(links.len(), 1);
    assert!(links[0].blocks());
    assert!(matches!(check_deletable(&doc, ID), Err(Error::StoreInUse)));
    assert_agrees(&doc);
}

#[test]
fn the_rent_automation_of_the_propertys_item_goes_with_it_another_workflow_blocks() {
    let mut value = bare_value();
    value["utility_items"] = json!([
        { "id": "rent", "property_id": ID, "kind": { "housing": { "automation_id": "w1" } } },
        { "id": "power", "property_id": ID, "kind": { "housing": { "automation_id": "w3" } } }
    ]);
    value["workflows"] = json!([
        { "id": "w1", "name": "Rent run", "automation": { "property_id": ID } },
        { "id": "w2", "name": "Other", "automation": { "property_id": ID } },
        { "id": "w3", "name": "Landlord", "automation": { "property_id": null } }
    ]);
    value["workflow_runs"] =
        json!([{ "id": "r1", "workflow_id": "w1", "outcome": { "waiting": {} }, "note": ID }]);
    let found = links_in(&value, ID);
    let goes = |id: &str| {
        found
            .iter()
            .find(|link| link.id == id)
            .map(|link| link.goes_with)
    };
    assert_eq!(goes("rent"), Some(true));
    assert_eq!(goes("w1"), Some(true));
    assert_eq!(goes("w2"), Some(false));
    assert_eq!(
        goes("w3"),
        None,
        "a property-less automation stays and does not name the home"
    );
}

#[test]
fn a_rent_automation_shared_with_another_home_stays_and_holds_the_delete() {
    let mut value = bare_value();
    value["utility_items"] = json!([
        { "id": "rent", "property_id": ID, "kind": { "housing": { "automation_id": "w1" } } },
        { "id": "rent-b", "property_id": "flat-b", "kind": { "housing": { "automation_id": "w1" } } }
    ]);
    value["workflows"] =
        json!([{ "id": "w1", "name": "Pay landlord", "automation": { "property_id": ID } }]);
    let found = links_in(&value, ID);
    let landlord = found.iter().find(|link| link.id == "w1").unwrap();
    assert!(landlord.blocks(), "{found:?}");
}
