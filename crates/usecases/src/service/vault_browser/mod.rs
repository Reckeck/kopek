//! The developer vault browser (debug builds only): what the open vault holds, read like a file
//! manager reads a disk. Read-only; every value passes [`mask`] before it leaves this module.
//!
//! - [`overview`]: the file card and one row per `VaultDoc` field,
//! - [`records`]: a page of a collection's rows, optionally filtered by a text,
//! - [`record`]: one record (or a whole single) as masked JSON.

use std::path::Path;

use kopek_contract::{
    DevCollection, DevRecordRow, DevRecordsInput, DevRecordsPage, DevVaultOverview,
};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::model::registry::{self, Rule};
use crate::model::vault::VaultDoc;

pub mod file_facts;
pub mod mask;
mod pick;

/// Rows of a page when the caller names no limit.
pub const DEFAULT_LIMIT: u32 = 200;
/// The most rows one page carries.
pub const MAX_LIMIT: u32 = 1000;

/// Record fields tried in order for a row's label.
const LABEL_FIELDS: &[&str] = &["name", "title", "label", "symbol", "description", "id"];
const LABEL_CHARS: usize = 80;

fn scope_of(name: &str) -> &'static str {
    if registry::LOCAL.contains(&name) {
        "device"
    } else if registry::find(name).is_some_and(|rule| rule.cache) {
        "derived"
    } else {
        "synced"
    }
}

fn rule_of(name: &str) -> Option<String> {
    registry::find(name).map(|collection| {
        match collection.rule {
            Rule::Records => "records",
            Rule::Log { .. } => "log",
            Rule::Union { .. } => "union",
            Rule::Single => "single",
        }
        .to_string()
    })
}

/// The file card and one row per top-level field of the document, in declaration order.
pub fn overview(doc: &VaultDoc, path: &Path) -> Result<DevVaultOverview> {
    let mut collections = Vec::new();
    let mut failed = None;
    pick::each_field(doc, &mut |name, value| {
        let approx_bytes = match serde_json::to_vec(&value) {
            Ok(bytes) => bytes.len() as u64,
            Err(err) => {
                failed = Some(err);
                0
            }
        };
        let (kind, count) = match &value {
            Value::Array(items) => ("list", items.len() as u32),
            _ => ("single", 1),
        };
        collections.push(DevCollection {
            name: name.to_string(),
            kind: kind.to_string(),
            count,
            approx_bytes,
            scope: scope_of(name).to_string(),
            rule: rule_of(name),
            masked: mask::masked_collection(name),
        });
    })?;
    if let Some(err) = failed {
        return Err(err.into());
    }
    Ok(DevVaultOverview {
        file: file_facts::read(path),
        payload_version: doc.version,
        doc_id: doc.id.clone(),
        created_at: doc.created_at.clone(),
        collections,
    })
}

fn collection_value(doc: &VaultDoc, collection: &str) -> Result<Value> {
    pick::field(doc, collection)?.ok_or_else(|| Error::NotFound(format!("collection {collection}")))
}

/// The value at a dotted path; `*` steps into the only field of an externally tagged enum.
fn at_path<'value>(record: &'value Value, path: &str) -> Option<&'value Value> {
    path.split('.').try_fold(record, |value, step| match step {
        "*" => value
            .as_object()
            .filter(|fields| fields.len() == 1)?
            .values()
            .next(),
        _ => value.get(step),
    })
}

fn scalar_text(value: &Value) -> Option<String> {
    match value {
        Value::String(text) if !text.is_empty() && text != mask::MASK => Some(text.clone()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

/// The record's stable id: `id`, else the registry key paths joined by `|`, else its index.
fn key_of(collection: &str, record: &Value, index: usize) -> String {
    if let Some(id) = record.get("id").and_then(scalar_text) {
        return id;
    }
    let paths = registry::find(collection).map_or(&[][..], |rule| rule.key);
    let parts: Vec<String> = paths
        .iter()
        .filter_map(|path| at_path(record, path).and_then(scalar_text))
        .collect();
    if !paths.is_empty() && parts.len() == paths.len() {
        parts.join("|")
    } else if let Some(text) = scalar_text(record) {
        shorten(&text)
    } else {
        index.to_string()
    }
}

fn shorten(text: &str) -> String {
    if text.chars().count() <= LABEL_CHARS {
        text.to_string()
    } else {
        let head: String = text.chars().take(LABEL_CHARS).collect();
        format!("{head}…")
    }
}

fn label_in(record: &Value) -> Option<String> {
    LABEL_FIELDS
        .iter()
        .find_map(|field| record.get(field).and_then(scalar_text))
}

/// The label of a (masked) record: a naming field, the variant and naming field of an
/// externally tagged enum (`expense · Coffee`), the record itself when it is a plain value.
fn label_of(record: &Value, index: usize) -> String {
    let label = label_in(record)
        .or_else(|| {
            let fields = record.as_object().filter(|fields| fields.len() == 1)?;
            let (variant, inner) = fields.iter().next()?;
            let named = label_in(inner).or_else(|| {
                let meta = inner.get("meta")?;
                ["comment", "id"]
                    .iter()
                    .find_map(|field| meta.get(field).and_then(scalar_text))
            });
            Some(match named {
                Some(named) => format!("{variant} · {named}"),
                None => variant.clone(),
            })
        })
        .or_else(|| scalar_text(record));
    label.map_or_else(|| format!("#{index}"), |text| shorten(&text))
}

fn row_of(collection: &str, masked: &Value, index: usize) -> DevRecordRow {
    let hidden = mask::masked_collection(collection);
    DevRecordRow {
        index: index as u32,
        key: if hidden {
            index.to_string()
        } else {
            key_of(collection, masked, index)
        },
        label: if hidden {
            format!("#{index}")
        } else {
            label_of(masked, index)
        },
        masked: hidden,
    }
}

/// A page of the collection's rows. With a query: only the records whose masked JSON (keys and
/// values) contains it, case-insensitively; the mask itself never matches a secret.
pub fn records(doc: &VaultDoc, input: &DevRecordsInput) -> Result<DevRecordsPage> {
    let collection = input.collection.as_str();
    let items = match collection_value(doc, collection)? {
        Value::Array(items) => items,
        single => vec![single],
    };
    let limit = match input.limit {
        0 => DEFAULT_LIMIT,
        asked => asked.min(MAX_LIMIT),
    } as usize;
    let offset = input.offset as usize;
    let query = input
        .query
        .as_deref()
        .map(|text| text.trim().to_lowercase())
        .filter(|text| !text.is_empty());

    let mut rows = Vec::new();
    let mut total = 0usize;
    for (index, mut item) in items.into_iter().enumerate() {
        let Some(query) = &query else {
            if (offset..offset.saturating_add(limit)).contains(&index) {
                mask::mask_record(collection, &mut item);
                rows.push(row_of(collection, &item, index));
            }
            total += 1;
            continue;
        };
        mask::mask_record(collection, &mut item);
        if !item.to_string().to_lowercase().contains(query) {
            continue;
        }
        if total >= offset && rows.len() < limit {
            rows.push(row_of(collection, &item, index));
        }
        total += 1;
    }
    Ok(DevRecordsPage {
        total: total as u32,
        items: rows,
    })
}

/// One record of a list (or the single itself at index 0), masked.
pub fn record(doc: &VaultDoc, collection: &str, index: u32) -> Result<Value> {
    let missing = || Error::NotFound(format!("{collection}[{index}]"));
    let mut value = match collection_value(doc, collection)? {
        Value::Array(mut items) => {
            if index as usize >= items.len() {
                return Err(missing());
            }
            items.swap_remove(index as usize)
        }
        single if index == 0 => single,
        _ => return Err(missing()),
    };
    mask::mask_record(collection, &mut value);
    Ok(value)
}

#[cfg(test)]
mod tests;
