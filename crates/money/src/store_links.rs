//! What still holds a wallet: the records a delete would leave pointing at nothing.
//!
//! The reach is the one merging wallets re-points (`store_change::replace_id`): any string of the document equal
//! to the id. The document is read by its top-level collections; each known one has a kind, a title and a place
//! to open, and a collection added later is reported as [`LinkKind::Other`] with its name, so nothing blocks
//! without being shown. [`check_deletable`](crate::stores::check_deletable) is "no blocking link", so the list and
//! the refusal cannot disagree; a property's own items are listed as going with it (`goes_with`).
//!
//! History does not block: notices, finished automation runs, the sync log and the last health snapshot keep the
//! id, and their readers (a log of what happened, filtered by run or wallet id) do not look the wallet up. A run
//! that sleeps or waits for an answer, a waiting step and queued actions are not history.

use crate::store_change::mentions_id;
use crate::stores::forget_deleted_store;
use kopek_base::error::{Error, Result};
use kopek_base::routes;
use kopek_model::VaultDoc;
use serde_json::{Map, Value};
use std::collections::BTreeMap;

/// What kind of record holds the wallet.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize,
)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum LinkKind {
    SubAccount,
    /// Another wallet that names it, e.g. a loan it pledges.
    Account,
    Operation,
    Utility,
    Workflow,
    Template,
    Reminder,
    Goal,
    Budget,
    Document,
    Expected,
    Alert,
    Envelope,
    Contact,
    SharedEvent,
    Rule,
    Scenario,
    /// Staged exchange fills waiting for a confirmation (one link for all of them).
    PendingImport,
    /// A collection without a kind of its own: `title` is its name in the document, never shown as it is.
    Other,
}

/// One record that holds the wallet, or one collection for `Other`.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct StoreLink {
    pub kind: LinkKind,
    /// The record's id; the collection name for `Other`.
    pub id: String,
    /// The record's name; empty when it has none (the UI titles an operation by its own row helper).
    pub title: String,
    /// How many stored records stand behind this one link.
    pub count: u32,
    /// Where it opens: a card (`open:<kind>:<id>`) or a route of `kopek_base::routes`; `None` where it has none.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub link: Option<String>,
    /// The wallet's own record, deleted with it rather than holding it: a property's rent and
    /// utility items, their rent automations and the reminders kept for its bills. Never blocks.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub goes_with: bool,
}

impl StoreLink {
    /// Whether it keeps the wallet from being deleted.
    pub fn blocks(&self) -> bool {
        !self.goes_with
    }
}

/// Top-level fields that are not the user's data.
const BOOKKEEPING: &[&str] = &["sync"];

/// What `id` still holds once the delete has cleaned its own: holdings, exchange keys, the fund place, valuations.
pub fn store_links(doc: &VaultDoc, id: &str) -> Result<Vec<StoreLink>> {
    let mut rest = doc.clone();
    forget_deleted_store(&mut rest, id);
    rest.stores.retain(|store| store.id != id);
    let value = serde_json::to_value(&rest).map_err(|err| Error::Serialize(err.to_string()))?;
    Ok(links_in(&value, id))
}

/// The links over a document already serialized and cleaned.
pub(crate) fn links_in(document: &Value, id: &str) -> Vec<StoreLink> {
    let Some(fields) = document.as_object() else {
        return Vec::new();
    };
    let mut found: BTreeMap<(LinkKind, String), StoreLink> = BTreeMap::new();
    for (field, entry) in fields {
        if BOOKKEEPING.contains(&field.as_str()) {
            continue;
        }
        let records = match entry {
            Value::Array(records) => records.iter().collect(),
            single => vec![single],
        };
        for record in records.into_iter().filter(|record| mentions_id(record, id)) {
            if let Some(link) = link_of(field, record, id, fields) {
                let slot = found
                    .entry((link.kind, link.id.clone()))
                    .or_insert_with(|| StoreLink { count: 0, ..link });
                slot.count += 1;
            }
        }
    }
    let rents = rent_automations(fields, id);
    let mut links: Vec<StoreLink> = found
        .into_values()
        .map(|link| StoreLink {
            goes_with: link.goes_with
                || (link.kind == LinkKind::Workflow && rents.contains(&link.id.as_str())),
            ..link
        })
        .collect();
    links.sort_by(|left, right| {
        (left.kind, left.title.to_lowercase(), &left.id).cmp(&(
            right.kind,
            right.title.to_lowercase(),
            &right.id,
        ))
    });
    links
}

fn text<'a>(record: &'a Value, key: &str) -> &'a str {
    record.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn named(kind: LinkKind, id: &str, title: &str, link: Option<String>) -> StoreLink {
    StoreLink {
        kind,
        id: id.to_string(),
        title: title.to_string(),
        count: 1,
        link,
        goes_with: false,
    }
}

fn card(kind: &str, id: &str) -> Option<String> {
    Some(format!("open:{kind}:{id}"))
}

/// The one link a record makes, `None` for history.
fn link_of(
    field: &str,
    record: &Value,
    id: &str,
    fields: &Map<String, Value>,
) -> Option<StoreLink> {
    let own = text(record, "id");
    let name = text(record, "name");
    Some(match field {
        "notification_log" | "import_runs" | "health_last" => return None,
        "workflow_runs" if !is_asleep(record) => return None,
        "stores" if text(record, "parent_id") == id => {
            named(LinkKind::SubAccount, own, name, card("store", own))
        }
        "stores" => named(LinkKind::Account, own, name, card("store", own)),
        "transactions" => named(LinkKind::Operation, own, "", card("tx", own)),
        "tx_properties" => {
            let tx_id = text(record, "tx_id");
            named(LinkKind::Operation, tx_id, "", card("tx", tx_id))
        }
        "utility_items" => StoreLink {
            goes_with: text(record, "property_id") == id,
            ..named(
                LinkKind::Utility,
                own,
                name,
                Some(format!(
                    "{}&item={own}&property={}",
                    routes::UPCOMING_UTILITIES,
                    text(record, "property_id")
                )),
            )
        },
        "operation_templates" => named(
            LinkKind::Template,
            own,
            name,
            Some(routes::AUTOMATIONS.into()),
        ),
        "reminders" => StoreLink {
            goes_with: is_property_bills(record, id),
            ..named(
                LinkKind::Reminder,
                own,
                &title_of(record),
                card("reminder", own),
            )
        },
        "goals" => named(LinkKind::Goal, own, name, card("goal", own)),
        "budgets" => named(LinkKind::Budget, own, name, card("budget", own)),
        "documents" => named(
            LinkKind::Document,
            own,
            &title_of(record),
            card("document", own),
        ),
        "expected" => named(LinkKind::Expected, own, "", Some(routes::CAPITAL.into())),
        "workflows" => named(LinkKind::Workflow, own, name, card("workflow", own)),
        "price_alerts" => {
            let symbol = record.pointer("/asset/symbol").and_then(Value::as_str);
            named(
                LinkKind::Alert,
                own,
                symbol.unwrap_or_default(),
                card("alert", own),
            )
        }
        "envelopes" => named(
            LinkKind::Envelope,
            own,
            name,
            card("store", text(record, "store_id")),
        ),
        "contacts" => named(LinkKind::Contact, own, name, card("contact", own)),
        "shared_events" => named(
            LinkKind::SharedEvent,
            own,
            &title_of(record),
            Some(format!("{}:{own}", routes::SHARED_EVENT)),
        ),
        "categorization_rules" => named(
            LinkKind::Rule,
            own,
            text(record, "pattern"),
            Some(routes::CATEGORIES.into()),
        ),
        "calc_scenarios" => named(LinkKind::Scenario, own, name, card("scenario", own)),
        "pending_imports" => named(
            LinkKind::PendingImport,
            "pending_imports",
            "",
            card("store", text(record, "store_id")),
        ),
        "workflow_vars" => match record.pointer("/scope/workflow").and_then(Value::as_str) {
            Some(workflow_id) => named(
                LinkKind::Workflow,
                workflow_id,
                &workflow_name(fields, workflow_id),
                card("workflow", workflow_id),
            ),
            None => named(LinkKind::Other, field, field, None),
        },
        "workflow_runs" | "workflow_waits" | "workflow_queue" | "workflow_state" => {
            let workflow_id = text(record, "workflow_id");
            named(
                LinkKind::Workflow,
                workflow_id,
                &workflow_name(fields, workflow_id),
                card("workflow", workflow_id),
            )
        }
        _ => named(LinkKind::Other, field, field, None),
    })
}

/// A reminder the app keeps for a property's bills or tax («Оплатить ЖКХ», meter readings): it goes with
/// the property.
fn is_property_bills(record: &Value, id: &str) -> bool {
    const KINDS: &[&str] = &["utilities", "meter_readings", "property_tax"];
    record.pointer("/source/id").and_then(Value::as_str) == Some(id)
        && record
            .pointer("/source/kind")
            .and_then(Value::as_str)
            .is_some_and(|kind| KINDS.contains(&kind))
}

/// The automations that go with the property, by the rule of `household::utilities::own_automations`:
/// named by its items, by no item of another property, and made for this property. A shared or
/// property-less automation stays and is not listed as going.
fn rent_automations<'doc>(fields: &'doc Map<String, Value>, id: &str) -> Vec<&'doc str> {
    let records = |field: &str| {
        fields
            .get(field)
            .and_then(Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or_default()
    };
    let automation_of = |item: &'doc Value| {
        item.pointer("/kind/housing/automation_id")
            .and_then(Value::as_str)
    };
    let items = records("utility_items");
    let workflows = records("workflows");
    let mut own: Vec<&str> = Vec::new();
    for automation in items
        .iter()
        .filter(|item| text(item, "property_id") == id)
        .filter_map(automation_of)
    {
        let shared = items
            .iter()
            .any(|item| text(item, "property_id") != id && automation_of(item) == Some(automation));
        let made_for_it = workflows.iter().any(|workflow| {
            text(workflow, "id") == automation
                && workflow
                    .pointer("/automation/property_id")
                    .and_then(Value::as_str)
                    == Some(id)
        });
        if !shared && made_for_it && !own.contains(&automation) {
            own.push(automation);
        }
    }
    own
}

/// A run that sleeps at a wait or waits for an answer still has a future.
fn is_asleep(run: &Value) -> bool {
    run.get("outcome")
        .and_then(Value::as_object)
        .is_some_and(|outcome| outcome.contains_key("waiting") || outcome.contains_key("asking"))
}

fn title_of(record: &Value) -> String {
    ["title", "name", "text", "number"]
        .iter()
        .map(|key| text(record, key))
        .find(|candidate| !candidate.is_empty())
        .unwrap_or_default()
        .to_string()
}

fn workflow_name(fields: &Map<String, Value>, workflow_id: &str) -> String {
    fields
        .get("workflows")
        .and_then(Value::as_array)
        .and_then(|workflows| {
            workflows
                .iter()
                .find(|workflow| text(workflow, "id") == workflow_id)
        })
        .map(|workflow| text(workflow, "name").to_string())
        .unwrap_or_default()
}
