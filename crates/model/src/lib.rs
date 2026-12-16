#![warn(unreachable_pub)]
//! `kopek-model`: the data model stored inside the encrypted vault (`VaultDoc` and
//! every type it holds), the record kinds, the sync registry table, the coin tables
//! and the typed ids. It depends on `kopek-base` only. Modules are private; this root
//! re-lists every public item, and nothing else is public.

mod agent;
mod agent_change;
mod app_level;
mod attachment;
mod automation_facts;
pub mod bank_inbox;
pub mod bank_rules;
mod bybit;
mod bybit_card;
mod bybit_staging;
mod cashback;
mod category;
mod category_tree;
mod chain;
mod coins;
mod contact;
mod contact_company;
mod contact_kinds;
mod crypto_history;
mod crypto_purchase;
mod cryptotrack;
mod datasource;
mod deposit;
mod device_secrets;
mod document;
mod document_template;
mod enrichment;
mod entity_ref;
mod expected;
mod foreign_spend;
mod ids;
mod inflation;
mod iso_date;
mod json_value;
mod llama_coin;
mod notify;
mod planning;
mod product;
mod purchase_item;
mod purchase_tax;
mod rate_index;
mod receipt;
mod record;
mod registry;
mod run_key;
mod schedule_moments;
mod shared_event;
mod store;
mod sync_state;
mod taxes;
mod template;
mod transaction;
mod vault;
mod withheld;
mod workflow;

pub use agent::{AccessLevel, AgentAccessSettings, AgentArea, AgentRights, PairedAgent};
pub use agent_change::{
    AGENT_CALL_FOLD_SECS, AGENT_CHANGE_DAYS, AgentCallLine, AgentChange, CallKind, ChangeAuthor,
    ChangeCounts, ChangeResult, MAX_AGENT_CALLS, MAX_AGENT_CHANGES, RecordChange,
};
pub use app_level::{ModuleData, module_data, settle_app_level};
pub use attachment::{Attachment, AttachmentKey, AttachmentKind, MAX_ATTACHMENT_BYTES};
pub use automation_facts::{
    ESTIMATE_OF, TRIGGER_NODE, When, fire_time, made_by, main_leg, parse_time, read_trigger_params,
    recent_average, schedule_key, schedule_params, start_mark, when_params, workflow_mark,
};
pub use bank_inbox::{
    BANK_INBOX_DAYS, BankCard, BankInboxItem, BankItemState, BankMove, BankOperation,
    BankPushSettings, BankText, MAX_BANK_INBOX,
};
pub use bank_rules::{
    BankField, BankPiece, BankRule, BankRuleDraft, BankRuleKind, BankRulePreview, BankRuleProblem,
    BankSource, MAX_BANK_RULES,
};
pub use bybit::{BybitCategory, EarnYield, Execution, InterTransfer, TradePrefill};
pub use bybit_card::{
    CardPoint, CardRecord, CardSide, CardTradeStatus, FundingDirection, FundingRow,
};
pub use bybit_staging::PendingImportExt;
pub use cashback::{CashbackCap, CashbackProposal, CashbackRule, CashbackWindow};
pub use category::{
    CATEGORIES_REV, CATEGORY_ADDITIONS, CATEGORY_COLORS, Category, CategoryGroup, CategoryIcon,
    CategoryIconKind, ChildrenOnDelete, DEFAULT_ESSENTIAL, DEFAULT_PASSIVE,
    EXCHANGE_IMPORT_CATEGORY, default_categories, is_passive_key,
};
pub use category_tree::CategoryTree;
pub use chain::{ALL_CHAINS, Chain, ChainInfo, asset_key_chain, canonical_asset_key};
pub use coins::{is_usd_stablecoin, well_known_coin, well_known_coins};
pub use contact::{Contact, ContactAccount, ContactKind, DebtTerms, DetailKind};
pub use contact_company::{
    BankRequisites, CompanyProfile, CompanyRequisites, DocumentDefaults, RequisitesVersion,
};
pub use contact_kinds::{ExchangerProfile, PersonProfile};
pub use crypto_history::{CoveredWallet, CryptoHistory};
pub use crypto_purchase::{AttachedPurchase, CryptoPurchase, PurchaseState};
pub use cryptotrack::{
    CryptoAccount, CryptoAsset, CryptoCursor, CryptoDirection, CryptoFee, CryptoLeg,
    CryptoOverride, CryptoPosition, CryptoPricePoint, CryptoSnapshot, CryptoToken, CryptoTx,
    CryptoTxKind, CryptoWipe, OPENING_ID_PREFIX, RECONCILED_ID_PREFIX, SpeaksFor, TokenId,
    TokenVerdict, TrackingRef, chain_slug, is_adjustment_id, is_evm, normalize_address,
};
pub use datasource::{
    AssetPriceSource, BROKEN_AFTER, DataSource, DepositRateSource, Extracted, FileFormat,
    JUMP_FACTOR, MAX_SOURCE_HISTORY, NumberFormat, SeriesPoint, SourceInterval, SourceMethod,
    SourceOutput, SourceStatus, SourceValue, TableRow,
};
pub use deposit::{
    Capitalization, DepositTerms, IncomeBracket, InterestCheck, InterestDay, KeyRatePoint,
    PdsTerms, RatePeriod,
};
pub use device_secrets::{BlockscoutKey, DeviceKey, DeviceSecrets, NetworkEndpoints};
pub use document::{
    Document, DocumentIssue, DocumentKind, DocumentLine, DocumentSeries, DocumentSettings,
    DocumentState, PartySnapshot, Signer, SigningSettings, TemplateRef, format_number,
};
pub use document_template::{
    BlockCondition, BlockKind, DocumentTemplate, TemplateBlock, TemplateVersion,
};
pub use enrichment::{EnrichmentData, EnrichmentRecord, EnrichmentSource, EnrichmentStatus};
pub use entity_ref::{EntityKind, EntityRef, Pinned};
pub use expected::{ExpectedItem, ExpectedKind, ExpectedSource, ExpectedState};
pub use foreign_spend::ForeignSpend;
pub use ids::StoreId;
pub use inflation::{InflationMode, InflationReading, InflationSource};
pub use json_value::{json_field, json_number, json_text};
pub use llama_coin::llama_coin;
pub use notify::{
    MAX_NOTICE_LOG, NoticeCategory, NoticeCategoryCfg, NoticeRecord, NotificationSettings, notice,
    notice_at, notice_title,
};
pub use planning::{
    AlertCondition, AmountMode, AssetClass, AssetClassLink, Automation, AutomationOutcome,
    AutomationPreset, AutomationRun, AutomationSpec, Budget, BudgetPeriod, BudgetTarget,
    CalcScenario, CategorizationRule, EmergencyFund, Envelope, EnvelopeMove, Goal, GoalPart,
    HealthColor, HealthReasonCode, HealthSnapshot, MeterReading, MoveCredit, PotShare, PriceAlert,
    PropertyArchive, PutAsideRule, RejectReason, Reminder, ReminderPay, ReminderRepeat,
    ReminderSource, ReminderSourceKind, RepeatUnit, ScenarioSource, Schedule, TransactionDraft,
    UtilityItem, UtilityKind, UtilityRate, WorkdayShift, describe_reject, draft_to_transaction,
};
pub use product::Product;
pub use purchase_item::PurchaseItem;
pub use purchase_tax::{PurchaseTax, PurchaseTaxKind, TaxBasis};
pub use rate_index::RateIndex;
pub use receipt::ReceiptAmount;
pub use record::{Record, RecordKind, level3_collections, record_kinds};
pub use registry::{
    COLLECTIONS, Collection, DEVICE_SETTINGS, InnerEntry, LOCAL, Rule, SETTINGS_SCOPE, Scope,
    UNION_DAYS, find, is_secret, is_secret_field,
};
pub use run_key::RunKey;
pub use schedule_moments::schedule_moments_limited;
pub use shared_event::{
    EventItem, GuestDetails, ItemPlan, ItemSplit, ME, Participant, PriceMode, Purchase,
    ROUNDING_STEPS, RemovedWithPayment, SettleDirection, Settlement, SettlementKind, ShareOverride,
    SharedEvent, SharedEventStatus, SharedLink,
};
pub use store::{
    AssetRef, Binding, BindingShape, CarInfo, Custody, ExchangeProfile, ExchangeProvider, Holding,
    ImportAccountRoute, ImportCategories, ImportSettings, IndicatorCfg, LiabilityKind,
    LiabilityTerms, LoyaltyInfo, LoyaltyUnit, MAX_DRAWINGS_JSON, MAX_STORE_DEPTH, MarketKind,
    Osago, PropertyCategory, PropertyInfo, Purpose, RevalueFloor, RevalueRule, ServiceEntry, Store,
    StoreKind, StoreScope, SubType, TerminalLayout, TerminalState,
};
pub use sync_state::{
    BATCH_DAYS, BatchEntry, ChangeItem, ChangeKind, CollectionChanges, CutBy, DEVICE_TAG_LEN,
    FieldChange, MAX_BATCHES, MAX_FUTURE_MS, MAX_TRANSFERS, OverwrittenField, REVOKED_GATE_DAYS,
    RecordStamps, RecordState, Stamp, SyncBatch, SyncCutReason, SyncJournalCount, SyncJournalEntry,
    SyncJournalOutcome, SyncState, SyncSummary, TOMBSTONE_DAYS, TransferRecord, TrustedPeer,
    acked_through, device_tag, is_own_device,
};
pub use taxes::{
    BankDetails, CryptoMethod, IncomeKind, OPENING_BALANCE_CATEGORY, PersonalTaxes, Requisites,
    TaxDate, TaxExport, TaxExportKind, TaxPayment, TaxPaymentKind, TaxRegime, TaxReserve,
    TaxSettings, TaxYear, TxTax, is_opening_balance,
};
pub use template::{
    DistributionRow, DistributionRule, OnOtherAmount, OperationTemplate, PeriodRule, RuleHalf,
    TemplateKind,
};
pub use transaction::{
    AccountRef, AdjustmentLine, AdjustmentTx, AssetSellTx, CashNote, ConvertSide, ConvertTx,
    DebtEffect, DefiAction, DefiTx, DistKind, DistTarget, DistributionPart, EffectRef, Fee,
    FuturesAction, FuturesCategory, FuturesDirection, KindDetails, Leg, LegRole, Liquidity,
    MonthShare, OpPeriod, PartStatus, PaymentTx, PeriodKind, PriceStamp, ReceivedPart, Spread,
    SpreadMode, TopupTx, TradeFuturesTx, TradeSide, TradeSpotTx, Transaction, TransferTx, TxKind,
    TxMeta, TxOrigin, allowed_kinds, default_kind,
};
#[cfg(feature = "schema")]
pub use vault::json_schema;
pub use vault::{
    ACCOUNT_EARN, ACCOUNT_FUND, ACCOUNT_UNIFIED, DailyBudgetMode, DashPeriod, DashboardWidgetCfg,
    ExchangeKeys, Exchanges, FxPoint, ImportHistory, ImportKind, ImportNotRead, ImportRun,
    ImportSource, MAX_DISCARDED_IMPORTS, MAX_IMPORT_RUNS, ManualPrice, PendingImport, PricePoint,
    ReportBasis, Settings, TxProperty, UiLevel, VAULT_FORMAT_VERSION, Valuation, VaultDoc,
    bybit_key_for, default_fx_interval, default_minimize_to_tray, iso_to_millis, now_iso,
    unix_to_iso,
};
pub use withheld::{Withheld, WithheldKind};
pub use workflow::{
    GraphVersion, MAX_GRAPH_VERSIONS, MAX_WORKFLOW_RUNS, QueuedActions, RunOutcome, StepStatus,
    TestExpect, TraceStep, VarScope, WaitKind, Workflow, WorkflowRun, WorkflowState, WorkflowTest,
    WorkflowVar, WorkflowWait,
};
