//! A property's rent and utility items follow it (owner 13.12): archived and restored with it, deleted
//! with it; payments already made stay ordinary operations.

use crate::household::utilities::*;
use crate::model::planning::{UtilityItem, UtilityKind};
use crate::model::store::StoreKind;
use crate::model::transaction::Transaction;
use crate::service::Session;
use crate::service::test_support::*;
use crate::storage::{SnapshotFormat, decode};
use crate::usecases::household::utilities as scenario;
use crate::usecases::money::stores::{archive_store, delete_store};
use kopek_model::PropertyArchive;
use pretty_assertions::assert_eq;

fn item(vault: &mut Session, flat: &str, name: &str, kind: UtilityKind) -> UtilityItem {
    scenario::create_utility_item(
        vault,
        UtilityDraft {
            name: name.into(),
            active: true,
            kind,
            currency: "rub".into(),
            property_id: flat.into(),
            store_id: None,
            category: "utilities".into(),
        },
    )
    .unwrap()
}

fn fixed(raw: &str) -> UtilityKind {
    UtilityKind::Static {
        amount: amount(raw),
    }
}

fn meter() -> UtilityKind {
    UtilityKind::Metered {
        unit: "kWh".into(),
        tariff: amount("5"),
        formula: None,
        zones: Vec::new(),
    }
}

fn stored<'doc>(vault: &'doc Session, id: &str) -> &'doc UtilityItem {
    vault
        .doc
        .utility_items
        .iter()
        .find(|item| item.id == id)
        .unwrap()
}

fn switch_off_by_hand(vault: &mut Session, id: &str) {
    let mut kept = stored(vault, id).clone();
    kept.active = false;
    scenario::update_utility_item(
        vault,
        &kept.id.clone(),
        UtilityDraft {
            name: kept.name.clone(),
            active: false,
            kind: kept.kind.clone(),
            currency: std::mem::take(&mut kept.currency),
            property_id: kept.property_id.clone(),
            store_id: kept.store_id.clone(),
            category: kept.category.clone(),
        },
    )
    .unwrap();
}

/// A flat with water, a meter and an internet line the owner switched off himself.
fn flat_with_items(vault: &mut Session) -> (String, [String; 3]) {
    let flat = store(vault, "Room", StoreKind::Property, None);
    let water = item(vault, &flat, "Water", fixed("300")).id;
    let power = item(vault, &flat, "Power", meter()).id;
    let internet = item(vault, &flat, "Internet", fixed("500")).id;
    switch_off_by_hand(vault, &internet);
    (flat, [water, power, internet])
}

#[test]
fn archive_switches_the_items_off_with_its_mark_and_restore_brings_back_only_those() {
    let (_dir, mut vault) = empty_vault();
    let (flat, [water, power, internet]) = flat_with_items(&mut vault);
    let other = store(&mut vault, "Other flat", StoreKind::Property, None);
    let theirs = item(&mut vault, &other, "Gas", fixed("100")).id;

    archive_store(&mut vault, &flat, true).unwrap();
    for id in [&water, &power] {
        assert!(!stored(&vault, id).active, "{id}");
        assert_eq!(
            stored(&vault, id).archived_with_property,
            Some(PropertyArchive::default())
        );
    }
    assert!(!stored(&vault, &internet).active);
    assert_eq!(stored(&vault, &internet).archived_with_property, None);
    assert!(stored(&vault, &theirs).active);

    archive_store(&mut vault, &flat, false).unwrap();
    for id in [&water, &power] {
        assert!(stored(&vault, id).active, "{id}");
        assert_eq!(stored(&vault, id).archived_with_property, None);
    }
    assert!(
        !stored(&vault, &internet).active,
        "switched off by hand, it stays off"
    );
}

fn draft_of(item: &UtilityItem, active: bool) -> UtilityDraft {
    UtilityDraft {
        name: item.name.clone(),
        active,
        kind: item.kind.clone(),
        currency: item.currency.clone(),
        property_id: item.property_id.clone(),
        store_id: item.store_id.clone(),
        category: item.category.clone(),
    }
}

#[test]
fn an_edit_that_keeps_an_archived_item_off_keeps_the_mark() {
    let (_dir, mut vault) = empty_vault();
    let (flat, [water, ..]) = flat_with_items(&mut vault);
    archive_store(&mut vault, &flat, true).unwrap();
    let kept = stored(&vault, &water).clone();
    scenario::update_utility_item(&mut vault, &water, draft_of(&kept, false)).unwrap();
    assert!(
        stored(&vault, &water).archived_with_property.is_some(),
        "an edit of an off item keeps the mark"
    );
}

#[test]
fn switching_an_item_on_while_its_property_is_archived_is_refused() {
    let (_dir, mut vault) = empty_vault();
    let (flat, [water, ..]) = flat_with_items(&mut vault);
    archive_store(&mut vault, &flat, true).unwrap();
    let kept = stored(&vault, &water).clone();
    let refused = scenario::update_utility_item(&mut vault, &water, draft_of(&kept, true));
    assert_eq!(refused.unwrap_err().code(), "PROPERTY_ARCHIVED");
    assert!(!stored(&vault, &water).active);
    let added = scenario::create_utility_item(&mut vault, draft_of(&kept, true));
    assert_eq!(added.unwrap_err().code(), "PROPERTY_ARCHIVED");

    archive_store(&mut vault, &flat, false).unwrap();
    switch_off_by_hand(&mut vault, &water);
    let kept = stored(&vault, &water).clone();
    scenario::update_utility_item(&mut vault, &water, draft_of(&kept, true)).unwrap();
    assert!(stored(&vault, &water).active);
    assert_eq!(stored(&vault, &water).archived_with_property, None);
}

/// A monthly rent automation from `card`, made for `property` (or for none).
fn rent_automation(vault: &mut Session, card: &str, property: Option<&str>, name: &str) -> String {
    use crate::model::planning::{Schedule, TransactionDraft};
    use crate::planning::automations::AutomationDraft;
    let Transaction::Payment(rent) = payment(card, "18000", name) else {
        unreachable!()
    };
    crate::usecases::planning::automations::create_automation(
        vault,
        AutomationDraft {
            time: None,
            asks: false,
            for_month_offset: None,
            operation_template_id: None,
            mandatory: None,
            optional: false,
            name: name.into(),
            active: true,
            preset: None,
            schedule: Schedule::Monthly { day: 17 },
            starts_at: "2026-01-01T00:00:00Z".into(),
            template: TransactionDraft::Payment(rent),
            amount_mode: Default::default(),
            workday_shift: Default::default(),
            property_id: property.map(str::to_string),
        },
    )
    .unwrap()
    .id
}

fn rent_kind(automation: &str) -> UtilityKind {
    UtilityKind::Housing {
        amount: amount("18000"),
        deposit: None,
        due_day: 17,
        automation_id: Some(automation.into()),
        contract_from: None,
        contract_to: None,
        remind_days: 30,
        contact_id: None,
        deposit_settled: false,
    }
}

fn running(vault: &Session, automation: &str) -> Option<bool> {
    vault
        .doc
        .workflows
        .iter()
        .find(|workflow| workflow.id == automation)
        .map(|workflow| workflow.active)
}

#[test]
fn the_rent_automation_pauses_with_the_property_and_runs_again_after_restore() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let flat = store(&mut vault, "Room", StoreKind::Property, None);
    let automation = rent_automation(&mut vault, &card, Some(&flat), "Rent");
    let rent_item = item(&mut vault, &flat, "Rent", rent_kind(&automation)).id;

    archive_store(&mut vault, &flat, true).unwrap();
    assert_eq!(running(&vault, &automation), Some(false));
    assert_eq!(
        stored(&vault, &rent_item).archived_with_property,
        Some(PropertyArchive {
            automation_paused: true
        })
    );
    archive_store(&mut vault, &flat, false).unwrap();
    assert_eq!(running(&vault, &automation), Some(true));
    assert!(stored(&vault, &rent_item).active);

    // Delete: the rent automation is the home's own and goes with it.
    let links = crate::usecases::money::stores::store_links(&vault, &flat).unwrap();
    assert!(links.iter().all(|link| link.goes_with), "{links:?}");
    delete_store(&mut vault, &flat).unwrap();
    assert_eq!(running(&vault, &automation), None);
}

#[test]
fn an_automation_another_live_home_uses_is_not_paused_by_the_archive() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let flat_a = store(&mut vault, "Flat A", StoreKind::Property, None);
    let flat_b = store(&mut vault, "Flat B", StoreKind::Property, None);
    let landlord = rent_automation(&mut vault, &card, None, "Pay landlord");
    let rent_a = item(&mut vault, &flat_a, "Rent A", rent_kind(&landlord)).id;
    item(&mut vault, &flat_b, "Rent B", rent_kind(&landlord));

    archive_store(&mut vault, &flat_a, true).unwrap();
    assert_eq!(
        running(&vault, &landlord),
        Some(true),
        "B still pays through it"
    );
    assert_eq!(
        stored(&vault, &rent_a).archived_with_property,
        Some(PropertyArchive::default())
    );
    archive_store(&mut vault, &flat_a, false).unwrap();
    assert_eq!(running(&vault, &landlord), Some(true));
}

#[test]
fn a_shared_automation_survives_deleting_one_home_and_still_books_the_others_rent() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let flat_a = store(&mut vault, "Flat A", StoreKind::Property, None);
    let flat_b = store(&mut vault, "Flat B", StoreKind::Property, None);
    let landlord = rent_automation(&mut vault, &card, None, "Pay landlord");
    item(&mut vault, &flat_a, "Rent A", rent_kind(&landlord));
    let rent_b = item(&mut vault, &flat_b, "Rent B", rent_kind(&landlord)).id;

    let links = crate::usecases::money::stores::store_links(&vault, &flat_a).unwrap();
    assert!(links.iter().all(|link| link.id != landlord), "{links:?}");
    delete_store(&mut vault, &flat_a).unwrap();
    assert_eq!(running(&vault, &landlord), Some(true));
    assert!(stored(&vault, &rent_b).active);
    let later = crate::calendar::now_secs() + 40 * 86_400;
    let pass =
        crate::usecases::workflow::runs::run_due_workflows(&mut vault, later, "UTC").unwrap();
    assert!(
        pass.runs.iter().any(|run| run.workflow_id == landlord),
        "B's rent still fires"
    );
}

#[test]
fn an_automation_made_for_two_homes_holds_the_delete_and_survives() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let flat_a = store(&mut vault, "Flat A", StoreKind::Property, None);
    let flat_b = store(&mut vault, "Flat B", StoreKind::Property, None);
    let landlord = rent_automation(&mut vault, &card, Some(&flat_a), "Pay landlord");
    item(&mut vault, &flat_a, "Rent A", rent_kind(&landlord));
    item(&mut vault, &flat_b, "Rent B", rent_kind(&landlord));
    let links = crate::usecases::money::stores::store_links(&vault, &flat_a).unwrap();
    assert!(
        links
            .iter()
            .any(|link| link.id == landlord && link.blocks()),
        "{links:?}"
    );
    let refused = delete_store(&mut vault, &flat_a);
    assert!(
        matches!(refused, Err(crate::error::Error::StoreInUse)),
        "{refused:?}"
    );
    assert_eq!(running(&vault, &landlord), Some(true));
}

#[test]
fn a_property_less_automation_of_the_rent_survives_and_is_not_listed_as_going() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let flat = store(&mut vault, "Room", StoreKind::Property, None);
    let landlord = rent_automation(&mut vault, &card, None, "Pay landlord");
    item(&mut vault, &flat, "Rent", rent_kind(&landlord));
    let links = crate::usecases::money::stores::store_links(&vault, &flat).unwrap();
    assert!(links.iter().all(|link| link.id != landlord), "{links:?}");
    assert!(links.iter().all(|link| link.goes_with), "{links:?}");
    delete_store(&mut vault, &flat).unwrap();
    assert_eq!(running(&vault, &landlord), Some(true));
}

#[test]
fn an_older_vault_with_an_archived_property_and_its_items_left_on_heals() {
    let (_dir, mut vault) = empty_vault();
    let (flat, [water, ..]) = flat_with_items(&mut vault);
    // What the app did before: the property archived, its items untouched.
    vault
        .doc
        .stores
        .iter_mut()
        .find(|store| store.id == flat)
        .unwrap()
        .archived = true;
    let doc = &vault.doc;
    assert!(
        !item_is_live(doc, stored(&vault, &water)),
        "they bill nothing while it is archived"
    );
    archive_store(&mut vault, &flat, false).unwrap();
    assert!(stored(&vault, &water).active);
    assert!(item_is_live(&vault.doc, stored(&vault, &water)));
}

#[test]
fn an_older_vaults_rent_automation_books_nothing_while_its_home_is_archived_and_restarts_from_the_restore()
 {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let flat = store(&mut vault, "Room", StoreKind::Property, None);
    let automation = rent_automation(&mut vault, &card, None, "Rent");
    item(&mut vault, &flat, "Rent", rent_kind(&automation));
    let runs = |vault: &Session| vault.doc.workflow_runs.len();
    // What the app did before: the home archived, its rent item and automation left on.
    vault
        .doc
        .stores
        .iter_mut()
        .find(|store| store.id == flat)
        .unwrap()
        .archived = true;
    assert!(held_only_by_archived(&vault.doc, &automation));
    let later = crate::calendar::now_secs() + 40 * 86_400;
    crate::usecases::workflow::runs::run_due_workflows(&mut vault, later, "UTC").unwrap();
    assert_eq!(runs(&vault), 0, "nothing booked for an archived home");

    // Restored, it fires again, but only from the restore on: the archived months are not caught up.
    let restored_at = crate::calendar::now_secs();
    archive_store(&mut vault, &flat, false).unwrap();
    assert!(!held_only_by_archived(&vault.doc, &automation));
    let pass =
        crate::usecases::workflow::runs::run_due_workflows(&mut vault, later, "UTC").unwrap();
    assert!(!pass.runs.is_empty());
    for run in &pass.runs {
        let planned = run.trigger.trim_start_matches("schedule ");
        assert!(secs(planned) >= restored_at, "caught up {planned}");
    }
}

/// A contract page of an item, with its key.
fn contract_page(vault: &mut Session, item: &str) -> String {
    use kopek_model::{Attachment, AttachmentKey, AttachmentKind, EntityKind, EntityRef};
    let id = format!("page-{item}");
    vault.doc.attachments.push(Attachment {
        id: id.clone(),
        owner: EntityRef {
            kind: EntityKind::UtilityItem,
            id: item.into(),
        },
        kind: AttachmentKind::Link,
        title: "Contract".into(),
        url: None,
        mime: None,
        size: 0,
        sha256: None,
        created_at: "2026-01-01T00:00:00Z".into(),
        removed_at: None,
    });
    vault.doc.attachment_keys.push(AttachmentKey {
        id: id.clone(),
        key: "k".into(),
    });
    id
}

/// An auto-reminder the app keeps for `source`.
fn auto_reminder(vault: &mut Session, kind: &str, source: &str) {
    let reminder: kopek_model::Reminder = serde_json::from_value(serde_json::json!({
        "id": format!("rem-{kind}-{source}"),
        "text": kind,
        "due_at": "2026-02-01T00:00:00Z",
        "done": false,
        "muted": true,
        "source": { "kind": kind, "id": source }
    }))
    .unwrap();
    vault.doc.reminders.push(reminder);
}

#[test]
fn delete_takes_the_items_along_and_keeps_the_payments_as_plain_operations() {
    use crate::workflow::model::{VarScope, WorkflowRun, WorkflowVar};
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let other = store(&mut vault, "Other flat", StoreKind::Property, None);
    let theirs = item(&mut vault, &other, "Gas", fixed("100")).id;
    let (flat, [water, power, _internet]) = flat_with_items(&mut vault);
    let automation = rent_automation(&mut vault, &card, Some(&flat), "Rent");
    let rent = item(&mut vault, &flat, "Rent", rent_kind(&automation)).id;
    contract_page(&mut vault, &rent);
    let kept_page = contract_page(&mut vault, &theirs);
    for kind in ["utilities", "meter_readings", "property_tax"] {
        auto_reminder(&mut vault, kind, &flat);
    }
    for kind in ["rent", "rent_end"] {
        auto_reminder(&mut vault, kind, &rent);
    }
    auto_reminder(&mut vault, "utilities", &other);
    let run: WorkflowRun = serde_json::from_value(serde_json::json!({
        "id": "run-1",
        "workflow_id": automation,
        "trigger": "schedule",
        "started_at": "2026-01-17T00:00:00Z",
        "outcome": "done",
        "created": [],
        "queued": 0,
        "trace": []
    }))
    .unwrap();
    vault.doc.workflow_runs.push(run);
    vault.doc.workflow_vars.push(WorkflowVar {
        scope: VarScope::Workflow(automation.clone()),
        name: "paid".into(),
        value: "1".into(),
        updated_at: "2026-01-17T00:00:00Z".into(),
    });
    vault.persist().unwrap();
    scenario::add_meter_reading(&mut vault, &power, amount("100"), "2026-01", None, None).unwrap();
    scenario::pay_utility_bill(
        &mut vault,
        PayUtilityBillInput {
            property_id: flat.clone(),
            period: "2026-01".into(),
            store_id: card.clone(),
            timestamp: Some("2026-01-20T12:00:00Z".into()),
            lines: vec![PayUtilityLine {
                item_id: water.clone(),
                amount: amount("300"),
                reading: None,
                reading_day: None,
                zone_readings: Vec::new(),
                move_split: None,
                formula: None,
            }],
        },
        "UTC",
    )
    .unwrap();
    let paid = |vault: &Session| {
        vault
            .doc
            .transactions
            .iter()
            .find_map(|tx| match tx {
                Transaction::Payment(payment) if payment.amount == amount("300") => {
                    Some(payment.clone())
                }
                _ => None,
            })
            .unwrap()
    };
    let before_payment = paid(&vault);
    assert_eq!(
        before_payment.meta.utility_item_id.as_deref(),
        Some(water.as_str())
    );
    let before = vault.doc.clone();

    let links = crate::usecases::money::stores::store_links(&vault, &flat).unwrap();
    assert!(links.iter().all(|link| link.goes_with), "{links:?}");
    let token = delete_store(&mut vault, &flat).unwrap();

    assert!(vault.doc.stores.iter().all(|store| store.id != flat));
    let left: Vec<&str> = vault
        .doc
        .utility_items
        .iter()
        .map(|item| item.id.as_str())
        .collect();
    assert_eq!(left, [theirs.as_str()]);
    assert!(vault.doc.meter_readings.is_empty());
    let pages: Vec<&str> = vault
        .doc
        .attachments
        .iter()
        .map(|page| page.id.as_str())
        .collect();
    assert_eq!(pages, [kept_page.as_str()]);
    let keys: Vec<&str> = vault
        .doc
        .attachment_keys
        .iter()
        .map(|key| key.id.as_str())
        .collect();
    assert_eq!(keys, [kept_page.as_str()]);
    let reminders: Vec<&str> = vault
        .doc
        .reminders
        .iter()
        .map(|reminder| reminder.id.as_str())
        .collect();
    assert_eq!(reminders, [format!("rem-utilities-{other}")]);
    assert_eq!(running(&vault, &automation), None);
    assert!(
        vault
            .doc
            .workflow_runs
            .iter()
            .all(|run| run.workflow_id != automation)
    );
    assert!(vault.doc.workflow_vars.is_empty());
    assert!(
        vault
            .doc
            .sync
            .tombstones
            .contains_key("workflow_runs:run-1"),
        "the run's deletion reaches the other devices"
    );
    let after_payment = paid(&vault);
    assert_eq!(after_payment.meta.utility_item_id, None);
    assert_eq!(after_payment.amount, before_payment.amount);
    assert_eq!(
        after_payment.meta.categories,
        before_payment.meta.categories
    );
    assert_eq!(after_payment.meta.timestamp, before_payment.meta.timestamp);
    assert_eq!(after_payment.store_id, card);

    crate::usecases::money::store_change::undo_store_change(&mut vault, &token).unwrap();
    assert_eq!(vault.doc.utility_items, before.utility_items);
    assert_eq!(vault.doc.meter_readings, before.meter_readings);
    assert_eq!(vault.doc.transactions, before.transactions);
    assert_eq!(vault.doc.attachments, before.attachments);
    assert_eq!(vault.doc.attachment_keys, before.attachment_keys);
    assert_eq!(vault.doc.reminders, before.reminders);
    assert_eq!(vault.doc.workflows, before.workflows);
    assert_eq!(vault.doc.workflow_runs, before.workflow_runs);
    assert_eq!(vault.doc.workflow_vars, before.workflow_vars);
    assert!(vault.doc.stores.iter().any(|store| store.id == flat));
}

#[test]
fn what_is_not_the_propertys_own_still_blocks_the_delete() {
    let (_dir, mut vault) = empty_vault();
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let (flat, _) = flat_with_items(&mut vault);
    // An operation tied to the property (rent received for it).
    let tx = income(&card, "100", "rent in");
    let id = tx.meta().id.clone();
    crate::usecases::money::transactions::add_transaction(&mut vault, tx).unwrap();
    vault.doc.tx_properties.push(kopek_model::TxProperty {
        tx_id: id,
        property_id: flat.clone(),
    });
    let refused = delete_store(&mut vault, &flat);
    assert!(
        matches!(refused, Err(crate::error::Error::StoreInUse)),
        "{refused:?}"
    );
    assert_eq!(vault.doc.utility_items.len(), 3, "nothing went");
}

#[test]
fn an_item_without_the_mark_reads_from_an_older_file_in_both_formats() {
    let doc = crate::model::fixtures::full_doc();
    assert!(!doc.utility_items.is_empty());
    let mut json = serde_json::to_value(&doc).unwrap();
    for item in json["utility_items"].as_array_mut().unwrap() {
        assert!(item.get("archived_with_property").is_none());
        item.as_object_mut()
            .unwrap()
            .remove("archived_with_property");
    }
    let payloads = [
        (SnapshotFormat::Json, serde_json::to_vec(&json).unwrap()),
        (
            SnapshotFormat::Pack,
            rmp_serde::to_vec_named(&json).unwrap(),
        ),
    ];
    for (fmt, bytes) in payloads {
        let out = decode(&bytes, fmt).unwrap();
        assert_eq!(out.utility_items, doc.utility_items, "{fmt:?}");
    }
    let mut marked = doc.utility_items[0].clone();
    marked.active = false;
    marked.archived_with_property = Some(PropertyArchive {
        automation_paused: true,
    });
    let bytes = rmp_serde::to_vec_named(&marked).unwrap();
    assert_eq!(
        rmp_serde::from_slice::<UtilityItem>(&bytes).unwrap(),
        marked
    );
}
