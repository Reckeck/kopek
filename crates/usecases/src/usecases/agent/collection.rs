//! The collections of the vault an agent's write may change, one per
//! `VaultDoc` field that holds records or a single setting object, and the
//! typed operations a batch needs on each: save a copy, diff by record key,
//! put the copy back, undo one record.
//!
//! Not here: the fields that never sync and are not the owner's data
//! (`registry::LOCAL`: identity, `holdings` re-derived from operations, sync
//! bookkeeping, exchange key index, crypto cursors, this history itself) and
//! the caches every device refreshes on its own (`price_cache`, `fx_cache`,
//! `crypto_prices`). A batch neither diffs nor checks them.

use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::error::{Error, Result};
use crate::model::vault::VaultDoc;
use kopek_model::RecordChange;

use kopek_model::ChangeCounts as Counter;

/// What undoing one record did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum UndoStep {
    /// The record was as the change left it and now holds its value before.
    Restored,
    /// The record changed since: left as it is.
    ChangedSince,
}

/// A saved copy of one collection, taken by [`Collection::save`].
pub(crate) trait Part: Send {
    fn collection(&self) -> Collection;
    /// Append the per-record difference between the copy and `doc`.
    fn diff(&self, doc: &VaultDoc, out: &mut Vec<RecordChange>, counts: &mut Counter)
    -> Result<()>;
    /// Put the copy back into `doc`.
    fn restore(self: Box<Self>, doc: &mut VaultDoc);
}

fn text<T: Serialize>(value: &T) -> Result<String> {
    serde_json::to_string(value).map_err(|error| Error::Serialize(format!("agent change: {error}")))
}

fn parse<T: DeserializeOwned>(value: &str) -> Result<T> {
    serde_json::from_str(value).map_err(|error| Error::Serialize(format!("agent change: {error}")))
}

/// How a batch reaches the records of one `Vec` field.
struct Records<T> {
    collection: Collection,
    view: fn(&VaultDoc) -> &Vec<T>,
    slot: fn(&mut VaultDoc) -> &mut Vec<T>,
    key: fn(&T) -> String,
}

struct SavedRecords<T> {
    access: Records<T>,
    saved: Vec<T>,
}

impl<T> Part for SavedRecords<T>
where
    T: Clone + PartialEq + Serialize + Send + 'static,
{
    fn collection(&self) -> Collection {
        self.access.collection
    }

    fn diff(
        &self,
        doc: &VaultDoc,
        out: &mut Vec<RecordChange>,
        counts: &mut Counter,
    ) -> Result<()> {
        let now = (self.access.view)(doc);
        if *now == self.saved {
            return Ok(());
        }
        let field = self.access.collection.field();
        let key = self.access.key;
        let before: std::collections::HashMap<String, &T> = self
            .saved
            .iter()
            .map(|record| (key(record), record))
            .collect();
        let mut seen = std::collections::HashSet::with_capacity(now.len());
        for record in now {
            let id = key(record);
            match before.get(&id) {
                Some(old) if *old == record => {}
                Some(old) => {
                    counts.changed += 1;
                    out.push(RecordChange {
                        collection: field.into(),
                        id: id.clone(),
                        before: Some(text(old)?),
                        after: Some(text(record)?),
                    });
                }
                None => {
                    counts.added += 1;
                    out.push(RecordChange {
                        collection: field.into(),
                        id: id.clone(),
                        before: None,
                        after: Some(text(record)?),
                    });
                }
            }
            seen.insert(id);
        }
        for record in &self.saved {
            let id = key(record);
            if !seen.contains(&id) {
                counts.removed += 1;
                out.push(RecordChange {
                    collection: field.into(),
                    id,
                    before: Some(text(record)?),
                    after: None,
                });
            }
        }
        Ok(())
    }

    fn restore(self: Box<Self>, doc: &mut VaultDoc) {
        *(self.access.slot)(doc) = self.saved;
    }
}

impl<T> Records<T>
where
    T: Clone + PartialEq + Serialize + DeserializeOwned + Send + 'static,
{
    fn save(self, doc: &VaultDoc) -> Box<dyn Part> {
        let saved = (self.view)(doc).clone();
        Box::new(SavedRecords {
            access: self,
            saved,
        })
    }

    fn holds_after(&self, doc: &VaultDoc, change: &RecordChange) -> Result<bool> {
        let key = self.key;
        let now = (self.view)(doc)
            .iter()
            .find(|record| key(record) == change.id);
        let expected: Option<T> = change.after.as_deref().map(parse).transpose()?;
        Ok(now == expected.as_ref())
    }

    fn undo(&self, doc: &mut VaultDoc, change: &RecordChange) -> Result<UndoStep> {
        let key = self.key;
        let records = (self.slot)(doc);
        let at = records.iter().position(|record| key(record) == change.id);
        let expected: Option<T> = change.after.as_deref().map(parse).transpose()?;
        if at.map(|index| &records[index]) != expected.as_ref() {
            return Ok(UndoStep::ChangedSince);
        }
        let before: Option<T> = change.before.as_deref().map(parse).transpose()?;
        match (at, before) {
            (Some(index), Some(value)) => records[index] = value,
            (Some(index), None) => {
                records.remove(index);
            }
            (None, Some(value)) => records.push(value),
            (None, None) => {}
        }
        Ok(UndoStep::Restored)
    }
}

/// How a batch reaches a single object field (settings and the like): the
/// whole value is one record, keyed by the field's name.
struct Single<T> {
    collection: Collection,
    view: fn(&VaultDoc) -> &T,
    slot: fn(&mut VaultDoc) -> &mut T,
}

struct SavedSingle<T> {
    access: Single<T>,
    saved: T,
}

impl<T> Part for SavedSingle<T>
where
    T: Clone + PartialEq + Serialize + Send + 'static,
{
    fn collection(&self) -> Collection {
        self.access.collection
    }

    fn diff(
        &self,
        doc: &VaultDoc,
        out: &mut Vec<RecordChange>,
        counts: &mut Counter,
    ) -> Result<()> {
        let now = (self.access.view)(doc);
        if *now != self.saved {
            counts.changed += 1;
            let field = self.access.collection.field();
            out.push(RecordChange {
                collection: field.into(),
                id: field.into(),
                before: Some(text(&self.saved)?),
                after: Some(text(now)?),
            });
        }
        Ok(())
    }

    fn restore(self: Box<Self>, doc: &mut VaultDoc) {
        *(self.access.slot)(doc) = self.saved;
    }
}

impl<T> Single<T>
where
    T: Clone + PartialEq + Serialize + DeserializeOwned + Send + 'static,
{
    fn save(self, doc: &VaultDoc) -> Box<dyn Part> {
        let saved = (self.view)(doc).clone();
        Box::new(SavedSingle {
            access: self,
            saved,
        })
    }

    fn holds_after(&self, doc: &VaultDoc, change: &RecordChange) -> Result<bool> {
        let Some(after) = change.after.as_deref() else {
            return Ok(false);
        };
        Ok(*(self.view)(doc) == parse::<T>(after)?)
    }

    fn undo(&self, doc: &mut VaultDoc, change: &RecordChange) -> Result<UndoStep> {
        let (Some(after), Some(before)) = (change.after.as_deref(), change.before.as_deref())
        else {
            return Ok(UndoStep::ChangedSince);
        };
        let expected: T = parse(after)?;
        let slot = (self.slot)(doc);
        if *slot != expected {
            return Ok(UndoStep::ChangedSince);
        }
        *slot = parse(before)?;
        Ok(UndoStep::Restored)
    }
}

macro_rules! collections {
    (
        records { $($record:ident => $rfield:ident by |$item:ident| $key:expr;)* }
        singles { $($single:ident => $sfield:ident;)* }
    ) => {
        /// A field of `VaultDoc` an agent's write may change. The variant
        /// names the field ([`Collection::field`]).
        #[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
        pub enum Collection {
            $($record,)*
            $($single,)*
        }

        impl Collection {
            /// Every collection, records first.
            pub const ALL: &'static [Collection] = &[$(Collection::$record,)* $(Collection::$single,)*];

            /// The `VaultDoc` field.
            pub const fn field(self) -> &'static str {
                match self {
                    $(Collection::$record => stringify!($rfield),)*
                    $(Collection::$single => stringify!($sfield),)*
                }
            }

            /// The collection of a `VaultDoc` field.
            pub fn from_field(name: &str) -> Option<Self> {
                Self::ALL.iter().copied().find(|collection| collection.field() == name)
            }

            /// Whether the field is one object rather than a list of records.
            pub const fn is_single(self) -> bool {
                match self {
                    $(Collection::$record => false,)*
                    $(Collection::$single => true,)*
                }
            }

            /// Records in the collection (a single object counts as one).
            pub(crate) fn len(self, doc: &VaultDoc) -> usize {
                match self {
                    $(Collection::$record => doc.$rfield.len(),)*
                    $(Collection::$single => 1,)*
                }
            }

            /// A copy of the collection as it is in `doc`.
            pub(crate) fn save(self, doc: &VaultDoc) -> Box<dyn Part> {
                match self {
                    $(Collection::$record => Records {
                        collection: self,
                        view: |doc| &doc.$rfield,
                        slot: |doc| &mut doc.$rfield,
                        key: |$item| $key,
                    }
                    .save(doc),)*
                    $(Collection::$single => Single {
                        collection: self,
                        view: |doc| &doc.$sfield,
                        slot: |doc| &mut doc.$sfield,
                    }
                    .save(doc),)*
                }
            }

            /// Whether the record still holds `change.after`.
            pub(crate) fn holds_after(self, doc: &VaultDoc, change: &RecordChange) -> Result<bool> {
                match self {
                    $(Collection::$record => Records {
                        collection: self,
                        view: |doc| &doc.$rfield,
                        slot: |doc| &mut doc.$rfield,
                        key: |$item| $key,
                    }
                    .holds_after(doc, change),)*
                    $(Collection::$single => Single {
                        collection: self,
                        view: |doc| &doc.$sfield,
                        slot: |doc| &mut doc.$sfield,
                    }
                    .holds_after(doc, change),)*
                }
            }

            /// Put `change.before` back unless the record changed since.
            pub(crate) fn undo(self, doc: &mut VaultDoc, change: &RecordChange) -> Result<UndoStep> {
                match self {
                    $(Collection::$record => Records {
                        collection: self,
                        view: |doc| &doc.$rfield,
                        slot: |doc| &mut doc.$rfield,
                        key: |$item| $key,
                    }
                    .undo(doc, change),)*
                    $(Collection::$single => Single {
                        collection: self,
                        view: |doc| &doc.$sfield,
                        slot: |doc| &mut doc.$sfield,
                    }
                    .undo(doc, change),)*
                }
            }
        }
    };
}

collections! {
    records {
        Stores => stores by |record| record.id.clone();
        Transactions => transactions by |record| record.meta().id.clone();
        Categories => categories by |record| record.key.clone();
        PendingImports => pending_imports by |record| record.exec_id.clone();
        Contacts => contacts by |record| record.id.clone();
        Budgets => budgets by |record| record.id.clone();
        Goals => goals by |record| record.id.clone();
        Reminders => reminders by |record| record.id.clone();
        PriceAlerts => price_alerts by |record| record.id.clone();
        CategorizationRules => categorization_rules by |record| record.id.clone();
        UtilityItems => utility_items by |record| record.id.clone();
        MeterReadings => meter_readings by |record| record.id.clone();
        Enrichments => enrichments by |record| record.id.clone();
        ManualPrices => manual_prices by |record| record.asset_key.clone();
        Envelopes => envelopes by |record| record.id.clone();
        DebtTerms => debt_terms by |record| record.id.clone();
        KeyRates => key_rates by |record| record.date.clone();
        NotificationLog => notification_log by |record| record.key.clone();
        Workflows => workflows by |record| record.id.clone();
        WorkflowRuns => workflow_runs by |record| record.id.clone();
        WorkflowVars => workflow_vars by |record| format!("{:?}|{}", record.scope, record.name);
        WorkflowQueue => workflow_queue by |record| record.id.clone();
        WorkflowState => workflow_state by |record| record.workflow_id.clone();
        WorkflowWaits => workflow_waits by |record| record.id.clone();
        OperationTemplates => operation_templates by |record| record.id.clone();
        Expected => expected by |record| record.id.clone();
        Documents => documents by |record| record.id.clone();
        DocumentTemplates => document_templates by |record| record.id.clone();
        TaxExports => tax_exports by |record| record.id.clone();
        ImportRuns => import_runs by |record| record.id.clone();
        DiscardedImports => discarded_imports by |record| record.clone();
        CalcScenarios => calc_scenarios by |record| record.id.clone();
        InflationPoints => inflation_points by |record| format!("{}|{}", record.currency, record.month);
        AssetClasses => asset_classes by |record| record.id.clone();
        AssetClassOf => asset_class_of by |record| record.asset_key.clone();
        Valuations => valuations by |record| record.id.clone();
        TxProperties => tx_properties by |record| record.tx_id.clone();
        DataSources => data_sources by |record| record.id.clone();
        AssetPriceSources => asset_price_sources by |record| record.asset_key.clone();
        DepositRateSources => deposit_rate_sources by |record| record.store_id.clone();
        Attachments => attachments by |record| record.id.clone();
        AttachmentKeys => attachment_keys by |record| record.id.clone();
        SharedEvents => shared_events by |record| record.id.clone();
        CryptoAccounts => crypto_accounts by |record| record.id.clone();
        CryptoEvents => crypto_events by |record| record.id.clone();
        CryptoOverrides => crypto_overrides by |record| record.id.clone();
        CryptoTokens => crypto_tokens by |record| format!("{:?}|{}", record.chain, record.contract);
        CryptoPositions => crypto_positions by |record| record.id.clone();
        CryptoSnapshots => crypto_snapshots by |record| record.id.clone();
        CryptoWipedAt => crypto_wiped_at by |record| record.id.clone();
    }
    singles {
        Settings => settings;
        DocumentSettings => document_settings;
        Taxes => taxes;
        EmergencyFund => emergency_fund;
        HealthLast => health_last;
    }
}

/// `VaultDoc` fields a batch leaves alone: local bookkeeping and caches.
pub const NOT_COLLECTIONS: &[&str] = &[
    "version",
    "id",
    "created_at",
    "holdings",
    "sync",
    "exchanges",
    "crypto_cursors",
    "agent_changes",
    "agent_calls",
    // Paired agents and the switch: never an agent's to change (C5, its own rights).
    "agents",
    "agent_access",
    "price_cache",
    "fx_cache",
    "crypto_prices",
];
