//! A property's rent and utility items follow the property (owner 13.12): its archive switches them off
//! with a mark, its restore switches back exactly the marked ones, its delete takes them along. Payments
//! already made are never touched beyond losing the link to an item that is gone.
//!
//! An item may name any automation, and one automation may pay the rent of several homes: an automation
//! is paused only when no live item outside the archived properties uses it, and it goes with a deleted
//! property only when it is that property's own (see [`own_automations`]).
//!
//! Pure part: the document changes and the reads behind them. Switching a rent automation back on needs
//! the workflow crate (it is armed from now, so the archived months are not booked), and removing one
//! goes through the sync-aware collection API, so the scenario in `usecases` does those with the ids
//! returned here.

use kopek_model::{EntityKind, PropertyArchive, UtilityItem, UtilityKind, VaultDoc};

/// The rent automation of an item, if any.
fn automation_of(item: &UtilityItem) -> Option<&str> {
    match &item.kind {
        UtilityKind::Housing { automation_id, .. } => automation_id.as_deref(),
        _ => None,
    }
}

fn belongs(item: &UtilityItem, property_ids: &[String]) -> bool {
    property_ids.contains(&item.property_id)
}

fn is_archived_property(doc: &VaultDoc, id: &str) -> bool {
    doc.stores
        .iter()
        .any(|store| store.id == id && store.archived)
}

/// An item bills only while it is on and its property is not archived. An older vault may hold an
/// archived property whose items were left on: they bill nothing either.
pub fn item_is_live(doc: &VaultDoc, item: &UtilityItem) -> bool {
    item.active && !is_archived_property(doc, &item.property_id)
}

/// Whether a live item outside these properties uses the automation.
fn used_elsewhere(doc: &VaultDoc, automation: &str, property_ids: &[String]) -> bool {
    doc.utility_items.iter().any(|item| {
        !belongs(item, property_ids)
            && item_is_live(doc, item)
            && automation_of(item) == Some(automation)
    })
}

fn is_running(doc: &VaultDoc, automation: &str) -> bool {
    doc.workflows
        .iter()
        .any(|workflow| workflow.id == automation && workflow.active)
}

/// An automation that books only for archived properties: every item naming it belongs to an archived
/// property, and at least one does. Before the archive followed its items (an older vault), such an
/// automation kept running; it must not book while its homes are archived.
pub fn held_only_by_archived(doc: &VaultDoc, automation: &str) -> bool {
    let mut users = doc
        .utility_items
        .iter()
        .filter(|item| automation_of(item) == Some(automation))
        .peekable();
    users.peek().is_some() && users.all(|item| is_archived_property(doc, &item.property_id))
}

/// Switch off the live items of these properties with the archive's mark and pause the rent
/// automations that were running, unless a live item elsewhere still uses one. Items the owner
/// switched off earlier stay as they are.
pub fn archive_property_items(doc: &mut VaultDoc, property_ids: &[String]) {
    let targets: Vec<(usize, bool)> = doc
        .utility_items
        .iter()
        .enumerate()
        .filter(|(_, item)| item.active && belongs(item, property_ids))
        .map(|(index, item)| {
            let pause = automation_of(item)
                .is_some_and(|id| is_running(doc, id) && !used_elsewhere(doc, id, property_ids));
            (index, pause)
        })
        .collect();
    let mut paused = Vec::new();
    for (index, pause) in targets {
        let item = &mut doc.utility_items[index];
        if pause && let Some(id) = automation_of(item) {
            paused.push(id.to_string());
        }
        item.active = false;
        item.archived_with_property = Some(PropertyArchive {
            automation_paused: pause,
        });
    }
    for workflow in &mut doc.workflows {
        if paused.contains(&workflow.id) {
            workflow.active = false;
        }
    }
}

/// What a restore asks of the automations.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Resumed {
    /// Paused with the archive: switch on, armed from now.
    pub paused: Vec<String>,
    /// Left running by an older vault while only archived homes used them: armed from now, so the
    /// archived months are not caught up.
    pub legacy: Vec<String>,
}

/// Switch back on the items these properties' archive switched off, and say which rent automations to
/// switch on or re-arm. Call it while the properties are still archived. An item still on from an older
/// vault simply stays on.
pub fn restore_property_items(doc: &mut VaultDoc, property_ids: &[String]) -> Resumed {
    let mut resumed = Resumed::default();
    for item in doc
        .utility_items
        .iter()
        .filter(|item| belongs(item, property_ids) && item.active)
    {
        if let Some(id) = automation_of(item)
            && item.archived_with_property.is_none()
            && is_running(doc, id)
            && held_only_by_archived(doc, id)
            && !resumed.legacy.iter().any(|kept| kept == id)
        {
            resumed.legacy.push(id.to_string());
        }
    }
    for item in doc
        .utility_items
        .iter_mut()
        .filter(|item| belongs(item, property_ids))
    {
        let Some(mark) = item.archived_with_property.take() else {
            continue;
        };
        item.active = true;
        if mark.automation_paused
            && let Some(id) = automation_of(item)
            && !resumed.paused.iter().any(|kept| kept == id)
        {
            resumed.paused.push(id.to_string());
        }
    }
    resumed
}

/// The rent automations that are the property's own and go with it: named by its items, by no item of
/// another property, and made for this property (`AutomationSpec::property_id`). An automation without a
/// property, or shared with another home, stays; it only loses the link of the items that go.
pub fn own_automations(doc: &VaultDoc, property_id: &str) -> Vec<String> {
    let mut own: Vec<String> = Vec::new();
    for id in doc
        .utility_items
        .iter()
        .filter(|item| item.property_id == property_id)
        .filter_map(automation_of)
    {
        let shared = doc
            .utility_items
            .iter()
            .any(|item| item.property_id != property_id && automation_of(item) == Some(id));
        let made_for_it = doc.workflows.iter().any(|workflow| {
            workflow.id == id
                && workflow
                    .automation
                    .as_ref()
                    .and_then(|spec| spec.property_id.as_deref())
                    == Some(property_id)
        });
        if !shared && made_for_it && !own.iter().any(|kept| kept == id) {
            own.push(id.to_string());
        }
    }
    own
}

/// Remove the property's items with their readings, their attachments (contract pages) and the reminders
/// kept for them or for the property's bills. A payment made for an item stays an ordinary operation:
/// only its link to the item goes; money, category, date and comment stay. Returns the removed items.
pub fn forget_property_items(doc: &mut VaultDoc, property_id: &str) -> Vec<String> {
    let items: Vec<String> = doc
        .utility_items
        .iter()
        .filter(|item| item.property_id == property_id)
        .map(|item| item.id.clone())
        .collect();
    let own = |id: &str| items.iter().any(|item| item == id);
    doc.utility_items.retain(|item| !own(&item.id));
    doc.meter_readings.retain(|reading| !own(&reading.item_id));
    let pages: Vec<String> = doc
        .attachments
        .iter()
        .filter(|page| page.owner.kind == EntityKind::UtilityItem && own(&page.owner.id))
        .map(|page| page.id.clone())
        .collect();
    doc.attachments.retain(|page| !pages.contains(&page.id));
    doc.attachment_keys.retain(|key| !pages.contains(&key.id));
    doc.reminders.retain(|reminder| {
        reminder
            .source
            .as_ref()
            .is_none_or(|source| source.id != property_id && !own(&source.id))
    });
    for tx in &mut doc.transactions {
        let meta = tx.meta_mut();
        if meta.utility_item_id.as_deref().is_some_and(own) {
            meta.utility_item_id = None;
        }
    }
    items
}
