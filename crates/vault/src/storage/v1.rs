//! The payload version 1 document, frozen.
//!
//! FROZEN: [`VaultDocV1`] is the `VaultDoc` of the last build that wrote payload 1 (container 2),
//! field by field with its serde attributes, and never changes once committed. Payload 2
//! (keys-in-vault, ADR-0001 of that task) adds the collections `crypto_exchange_keys` and
//! `crypto_networks`: the exchange keys and endpoints that used to live in the device file
//! `<vault>.secrets`. The change is additive in bytes, but the version moves on purpose: a build
//! that does not know the collections must refuse the file (`Unsupported`) and the sync
//! (`SYNC_VERSION_MISMATCH`) instead of writing the document back without the keys.
//!
//! Every nested type is reused from the live model, because payload 2 leaves them alone; a later
//! change of one of them copies it here first. Parsing only: nothing here is written back.
//!
//! The step itself ([`From<VaultDocV1>`]) loses nothing and adds the two collections empty. What
//! fills them is not in the payload: the device file is read and merged by the session after the
//! open (`Session::migrate_device_secrets`), which has the path and the key.

use serde::Deserialize;

use kopek_model::{
    Budget, CategorizationRule, Category, Contact, EnrichmentRecord, Exchanges, FxPoint, Goal,
    Holding, ImportRun, ManualPrice, MeterReading, PendingImport, PriceAlert, PricePoint, Reminder,
    Settings, Store, Transaction, TxProperty, UtilityItem, Valuation, VaultDoc,
};

/// The payload version this module reads.
pub const VERSION: u32 = 1;

/// The document as payload 1 stored it.
#[derive(Debug, Clone, Deserialize)]
pub struct VaultDocV1 {
    pub version: u32,
    pub id: String,
    pub created_at: String,
    pub settings: Settings,
    pub stores: Vec<Store>,
    pub holdings: Vec<Holding>,
    pub transactions: Vec<Transaction>,
    pub categories: Vec<Category>,
    pub price_cache: Vec<PricePoint>,
    pub fx_cache: Vec<FxPoint>,
    /// Exchange credentials, added in payload v1. Since H2 the keys live in
    /// the device file `<vault>.secrets` (`vault_io::device_secrets`): at level
    /// 3 this is an in-memory index of which stores have a key and where
    /// their fills land, with empty `api_key`/`api_secret`, and it is left
    /// out of every save, so the stored field stays empty. Keys found here
    /// in an older file move to the device file at the first level-3 open;
    /// below level 3 they are kept as they were and not used.
    #[serde(default)]
    pub exchanges: Exchanges,
    /// Staged Bybit fills awaiting user confirmation (D2.4).
    #[serde(default)]
    pub pending_imports: Vec<PendingImport>,
    pub contacts: Vec<Contact>,
    pub budgets: Vec<Budget>,
    pub goals: Vec<Goal>,
    pub reminders: Vec<Reminder>,
    pub price_alerts: Vec<PriceAlert>,
    pub categorization_rules: Vec<CategorizationRule>,
    pub utility_items: Vec<UtilityItem>,
    pub meter_readings: Vec<MeterReading>,
    pub enrichments: Vec<EnrichmentRecord>,
    pub manual_prices: Vec<ManualPrice>,
    /// Virtual envelopes: earmarked parts of a store's balance.
    #[serde(default)]
    pub envelopes: Vec<kopek_model::Envelope>,
    /// Due dates and notes of debts with contacts.
    #[serde(default)]
    pub debt_terms: Vec<kopek_model::DebtTerms>,
    /// Bank of Russia key rate history, for the deposit-interest tax limit.
    #[serde(default)]
    pub key_rates: Vec<kopek_model::KeyRatePoint>,
    /// Notices already shown, newest last (payload v2).
    #[serde(default)]
    pub notification_log: Vec<kopek_model::NoticeRecord>,
    /// Node workflows: their graphs, runs, variables, the operations waiting
    /// for confirmation and what their triggers last saw.
    #[serde(default)]
    pub workflows: Vec<kopek_model::Workflow>,
    #[serde(default)]
    pub workflow_runs: Vec<kopek_model::WorkflowRun>,
    #[serde(default)]
    pub workflow_vars: Vec<kopek_model::WorkflowVar>,
    #[serde(default)]
    pub workflow_queue: Vec<kopek_model::QueuedActions>,
    #[serde(default)]
    pub workflow_state: Vec<kopek_model::WorkflowState>,
    /// Runs asleep at a "Wait" node.
    #[serde(default)]
    pub workflow_waits: Vec<kopek_model::WorkflowWait>,
    /// Saved operation shapes with their period and distribution rules (spec T1).
    #[serde(default)]
    pub operation_templates: Vec<kopek_model::OperationTemplate>,
    /// Planned and in-transit money (redesign v3.4, ADR 06).
    #[serde(default)]
    pub expected: Vec<kopek_model::ExpectedItem>,
    /// acts and contracts (redesign v3.6, ADR 08).
    #[serde(default)]
    pub documents: Vec<kopek_model::Document>,
    /// Own document templates with their versions (ADR 08 §5).
    #[serde(default)]
    pub document_templates: Vec<kopek_model::DocumentTemplate>,
    /// Numbering and signing of documents (ADR 08 §3).
    #[serde(default)]
    pub document_settings: kopek_model::DocumentSettings,
    /// Taxes and reporting (redesign v3.5, ADR 07): off by default.
    #[serde(default)]
    pub taxes: kopek_model::TaxSettings,
    /// «История выгрузок» of the tax exports (ADR 07, decision 8).
    #[serde(default)]
    pub tax_exports: Vec<kopek_model::TaxExport>,
    /// Syncs with exchanges, newest last.
    #[serde(default)]
    pub import_runs: Vec<ImportRun>,
    /// Exchange ids the user discarded: a later sync does not stage them again.
    #[serde(default)]
    pub discarded_imports: Vec<String>,
    /// Saved investment calculator scenarios (plan A).
    #[serde(default)]
    pub calc_scenarios: Vec<kopek_model::CalcScenario>,
    /// Inflation by currency and month, fetched in the background (plan I1).
    #[serde(default)]
    pub inflation_points: Vec<kopek_model::InflationReading>,
    /// The emergency fund; an empty store list means none (plan C1).
    #[serde(default)]
    pub emergency_fund: kopek_model::EmergencyFund,
    /// The last monthly checkup notice, so the next one comes only on a change.
    #[serde(default)]
    pub health_last: Option<kopek_model::HealthSnapshot>,
    /// Portfolio baskets with target shares (plan F); empty = the preset.
    #[serde(default)]
    pub asset_classes: Vec<kopek_model::AssetClass>,
    /// Assets placed in a basket by hand, by `AssetRef::key()`.
    #[serde(default)]
    pub asset_class_of: Vec<kopek_model::AssetClassLink>,
    /// Dated valuations of property (plan G3).
    #[serde(default)]
    pub valuations: Vec<Valuation>,
    /// Operations linked to a property (plan G4).
    #[serde(default)]
    pub tx_properties: Vec<TxProperty>,
    /// The user's own data sources (plan I2).
    #[serde(default)]
    pub data_sources: Vec<kopek_model::DataSource>,
    /// Assets priced by a data source, by `AssetRef::key()`.
    #[serde(default)]
    pub asset_price_sources: Vec<kopek_model::AssetPriceSource>,
    /// Deposits whose rate a data source follows.
    #[serde(default)]
    pub deposit_rate_sources: Vec<kopek_model::DepositRateSource>,
    /// Device-to-device sync bookkeeping: change stamps, deletions, trusted
    /// devices, batches kept for undo (docs/sync.md). Managed by the vault
    /// itself; the JSON editor's copy is ignored on save.
    #[serde(default)]
    pub sync: kopek_model::SyncState,
    /// Files and links of operations and goals (Full-New-Attach).
    #[serde(default)]
    pub attachments: Vec<kopek_model::Attachment>,
    /// The keys the attachments' files are sealed with.
    #[serde(default)]
    pub attachment_keys: Vec<kopek_model::AttachmentKey>,
    /// Shared events: things bought together and split between people.
    #[serde(default)]
    pub shared_events: Vec<kopek_model::SharedEvent>,
    /// The product directory (purchase-items W2.1): names the lines of a purchase point at.
    #[serde(default)]
    pub products: Vec<kopek_model::Product>,
    // -- the crypto module (stage 2, decision P1 of 2026-11-10) ------------
    //
    // Sibling top-level fields instead of one nested object: a sync stamp, a
    // tombstone and an undo copy are per record, so editing one operation
    // sends one record and the 16 MiB message limit is never reached.
    // Nothing derived is stored (balances, average prices): it is computed
    // from the events. Each field serializes even when empty, so
    // `every_vault_field_has_a_sync_rule` sees it.
    /// Addresses the crypto module follows.
    #[serde(default)]
    pub crypto_accounts: Vec<kopek_model::CryptoAccount>,
    /// Operations the module read from its sources.
    #[serde(default)]
    pub crypto_events: Vec<kopek_model::CryptoTx>,
    /// The user's corrections over what a source reported.
    #[serde(default)]
    pub crypto_overrides: Vec<kopek_model::CryptoOverride>,
    /// Tokens the module has met, with what it takes to show and price them.
    #[serde(default)]
    pub crypto_tokens: Vec<kopek_model::CryptoToken>,
    /// Holdings inside protocols (the DeFi stage fills them).
    #[serde(default)]
    pub crypto_positions: Vec<kopek_model::CryptoPosition>,
    /// The module's value over time, so its history survives a refetch.
    #[serde(default)]
    pub crypto_snapshots: Vec<kopek_model::CryptoSnapshot>,
    /// How far each source has read each account: this device's own progress,
    /// never synced (`sync::registry::LOCAL`).
    #[serde(default)]
    pub crypto_cursors: Vec<kopek_model::CryptoCursor>,
    /// Cached token prices; a cache, so it unions silently between devices.
    #[serde(default)]
    pub crypto_prices: Vec<kopek_model::CryptoPricePoint>,
    /// Wipes of the module, so the other devices learn about one through an
    /// ordinary sync instead of sending the data back.
    #[serde(default)]
    pub crypto_wiped_at: Vec<kopek_model::CryptoWipe>,
    /// Changes agents made, with what undo puts back: this device's own,
    /// never synced (`registry::LOCAL`, spec `vault-cli` E6).
    #[serde(default)]
    pub agent_changes: Vec<kopek_model::AgentChange>,
    /// Agents' calls that changed nothing (reads, refusals) for the journal:
    /// this device's own, never synced (`registry::LOCAL`, spec `vault-cli` E11).
    #[serde(default)]
    pub agent_calls: Vec<kopek_model::AgentCallLine>,
    /// Agents paired on this device, with their keys and rights: this
    /// device's own, never synced (`registry::LOCAL`, spec `vault-cli` E4).
    #[serde(default)]
    pub agents: Vec<kopek_model::PairedAgent>,
    /// The owner's switch for agent access (Settings › Security); local too.
    #[serde(default)]
    pub agent_access: kopek_model::AgentAccessSettings,
}

impl From<VaultDocV1> for VaultDoc {
    /// Field by field, so a field added to either side fails to compile here.
    fn from(old: VaultDocV1) -> Self {
        let VaultDocV1 {
            version: _,
            id,
            created_at,
            settings,
            stores,
            holdings,
            transactions,
            categories,
            price_cache,
            fx_cache,
            exchanges,
            pending_imports,
            contacts,
            budgets,
            goals,
            reminders,
            price_alerts,
            categorization_rules,
            utility_items,
            meter_readings,
            enrichments,
            manual_prices,
            envelopes,
            debt_terms,
            key_rates,
            notification_log,
            workflows,
            workflow_runs,
            workflow_vars,
            workflow_queue,
            workflow_state,
            workflow_waits,
            operation_templates,
            expected,
            documents,
            document_templates,
            document_settings,
            taxes,
            tax_exports,
            import_runs,
            discarded_imports,
            calc_scenarios,
            inflation_points,
            emergency_fund,
            health_last,
            asset_classes,
            asset_class_of,
            valuations,
            tx_properties,
            data_sources,
            asset_price_sources,
            deposit_rate_sources,
            sync,
            attachments,
            attachment_keys,
            shared_events,
            products,
            crypto_accounts,
            crypto_events,
            crypto_overrides,
            crypto_tokens,
            crypto_positions,
            crypto_snapshots,
            crypto_cursors,
            crypto_prices,
            crypto_wiped_at,
            agent_changes,
            agent_calls,
            agents,
            agent_access,
        } = old;
        Self {
            version: kopek_model::VAULT_FORMAT_VERSION,
            id,
            created_at,
            settings,
            stores,
            holdings,
            transactions,
            categories,
            price_cache,
            fx_cache,
            exchanges,
            pending_imports,
            contacts,
            budgets,
            goals,
            reminders,
            price_alerts,
            categorization_rules,
            utility_items,
            meter_readings,
            enrichments,
            manual_prices,
            envelopes,
            debt_terms,
            key_rates,
            notification_log,
            workflows,
            workflow_runs,
            workflow_vars,
            workflow_queue,
            workflow_state,
            workflow_waits,
            operation_templates,
            expected,
            documents,
            document_templates,
            document_settings,
            taxes,
            tax_exports,
            import_runs,
            discarded_imports,
            calc_scenarios,
            inflation_points,
            emergency_fund,
            health_last,
            asset_classes,
            asset_class_of,
            valuations,
            tx_properties,
            data_sources,
            asset_price_sources,
            deposit_rate_sources,
            sync,
            attachments,
            attachment_keys,
            shared_events,
            products,
            crypto_accounts,
            crypto_events,
            crypto_overrides,
            crypto_tokens,
            crypto_positions,
            crypto_snapshots,
            crypto_cursors,
            crypto_prices,
            crypto_wiped_at,
            agent_changes,
            agent_calls,
            agents,
            agent_access,
            crypto_exchange_keys: Vec::new(),
            crypto_networks: Vec::new(),
        }
    }
}
