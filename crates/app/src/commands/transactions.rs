use crate::commands::State;
use tauri::AppHandle;

use kopek_model::StoreKind;
use kopek_model::Transaction;
use kopek_model::TxProperty;
use kopek_usecases::ipc_contract::{
    AddLinkedTransactionsInput, AdjustmentDraftInput, DistributeIncomeInput, DistributedIncome,
    DistributionPreview, IncomeTree, PreviewDistributionInput, PreviewTransactionInput,
    TransactionInput, TransactionKinds, TransactionsPdfInput, UpdateDistributionInput,
    UpdateTransactionInput,
};
use kopek_usecases::usecases::planning::{distribution, income_distribution};

use kopek_household::property_links::tx_property_links as property_link_reads;
use kopek_money::adjustments::AdjustmentDraft;
use kopek_money::ledger::{TxFilter, TxGraph};
use kopek_money::preview::TxPreview;
use kopek_money::{preview, rebase};
use kopek_usecases::ipc_contract::TxPage;
use kopek_usecases::usecases::household::{ledger, operations_report};
use kopek_usecases::usecases::money::adjustments::adjustment_draft;
use kopek_usecases::usecases::money::transactions::CreationRules;
use kopek_usecases::usecases::money::{rates, transactions};

use crate::commands::AppState;
use crate::commands::app_settings::current_zone;
use crate::commands::enrichment::enrich_in_background;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The operations list: every filter field is optional, `None` = everything.
#[tauri::command]
pub async fn list_transactions(
    filter: Option<TxFilter>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Transaction>, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        ledger::list_transactions(vault, &filter.unwrap_or_default(), &zone)
    })
}

/// The filtered operations as CSV through the native save dialog; `None`
/// when the user closed it.
#[tauri::command]
pub async fn export_transactions_csv(
    filter: Option<TxFilter>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let zone = current_zone(&app);
    let csv = {
        with_vault::<_, IpcError>(&state, |vault| {
            ledger::transactions_csv(vault, &filter.unwrap_or_default(), &zone)
        })?
    };
    crate::platform_fs::save_bytes_dialog(&app, "transactions.csv", "CSV", &["csv"], csv.as_bytes())
        .map_err(IpcError::from)
}

/// «Приложить файлы операций» (board 374518): the filtered operations' CSV and their files, opened, in one ZIP
/// through the save dialog; a file not on this device is listed in `missed.txt`. `None` when the dialog was closed.
#[tauri::command]
pub async fn export_transactions_zip(
    filter: Option<TxFilter>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let zone = current_zone(&app);
    let bundle = with_vault::<_, IpcError>(&state, |vault| {
        kopek_usecases::usecases::household::export_bundle::export_bundle(
            vault,
            &filter.unwrap_or_default(),
            &zone,
        )
    })?;
    let mut files = vec![("transactions.csv".to_string(), bundle.csv.into_bytes())];
    files.extend(bundle.files);
    if !bundle.missed.is_empty() {
        files.push(("missed.txt".into(), bundle.missed.join("\n").into_bytes()));
    }
    let zip = crate::tax_files::zip_pack(&files)
        .map_err(|why| IpcError::from(kopek_base::Error::Io(why)))?;
    crate::platform_fs::save_bytes_dialog(&app, "transactions.zip", "ZIP", &["zip"], &zip)
        .map_err(IpcError::from)
}

/// «Отчёт для печати» (board 374518): what the filter keeps as a PDF — totals in the base currency, spending by
/// category and the operations table — through the save dialog as `operations-<from>-<to>.pdf`; `None` when it was
/// closed. The bytes stay in memory until saved.
#[tauri::command]
pub async fn export_transactions_pdf(
    input: TransactionsPdfInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let zone = current_zone(&app);
    let (name, bytes) = with_vault::<_, IpcError>(&state, |vault| {
        operations_report::transactions_pdf(vault, &input, &zone)
    })?;
    crate::platform_fs::save_bytes_dialog(&app, &name, "PDF", &["pdf"], &bytes)
        .map_err(IpcError::from)
}

/// The picked operations as CSV through the save dialog (the bulk bar's «Экспорт»); `None` when it was closed.
#[tauri::command]
pub async fn export_selected_csv(
    ids: Vec<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let zone = current_zone(&app);
    let csv = with_vault::<_, IpcError>(&state, |vault| {
        ledger::selected_transactions_csv(vault, &ids, &zone)
    })?;
    crate::platform_fs::save_bytes_dialog(&app, "transactions.csv", "CSV", &["csv"], csv.as_bytes())
        .map_err(IpcError::from)
}

/// One page of the operations list (newest first) and the total that match; `limit` left out: to the end.
/// `purchases`: the card purchases of the crypto module under the same filter join the page in their places.
#[tauri::command]
pub async fn list_transactions_page(
    filter: Option<TxFilter>,
    offset: u32,
    limit: Option<u32>,
    purchases: Option<bool>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<TxPage, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        ledger::journal_page(
            vault,
            &filter.unwrap_or_default(),
            offset,
            limit,
            purchases.unwrap_or(false),
            &zone,
        )
    })
}

/// The same operations as lanes and edges; `collapsed` folds a store's
/// sub-accounts into its own lane. More than 2000 nodes is `TOO_LARGE`.
#[tauri::command]
pub async fn get_tx_graph(
    filter: Option<TxFilter>,
    collapsed: Option<Vec<String>>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<TxGraph, IpcError> {
    let zone = current_zone(&app);
    with_vault(&state, |vault| {
        ledger::tx_graph(
            vault,
            &filter.unwrap_or_default(),
            &collapsed.unwrap_or_default(),
            &zone,
        )
    })
}

/// Every kind of transaction goes through here: build, auto-categorize,
/// give a period without one by the rules (`no_period_rule` opts out), validate, append, re-derive holdings, persist.
#[tauri::command]
pub async fn add_transaction(
    input: TransactionInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Transaction, IpcError> {
    let saved = {
        let mut input = input;
        with_vault_mut::<_, IpcError>(&state, |vault| {
            rates::resolve_input_price(vault, &mut input)?;
            let rules = CreationRules {
                no_period_rule: input.common().no_period_rule,
                ..CreationRules::default()
            };
            transactions::add_transaction_ruled(
                vault,
                input.to_transaction(),
                input.property_id().as_deref(),
                &rules,
            )
        })?
    };
    enrich_in_background(&app, saved.meta().id.clone());
    Ok(saved)
}

/// What a draft would do to every touched position; writes nothing. A draft
/// that would be refused still previews, with the refusal in `error`.
#[tauri::command]
pub async fn preview_transaction(
    input: PreviewTransactionInput,
    state: State<'_, AppState>,
) -> Result<TxPreview, IpcError> {
    with_vault(&state, |vault| {
        let mut draft = input.transaction;
        // A missing rate is not a preview error: the draft previews unpriced.
        if rates::resolve_input_price(vault, &mut draft).is_err() {
            draft.common_mut().price = None;
        }
        let mut tx = draft.to_transaction();
        transactions::settle_for_preview(
            vault,
            &mut tx,
            input.replaces.as_deref(),
            draft.common().no_period_rule,
        );
        Ok(preview::preview_transaction(
            &vault.books(),
            tx,
            input.replaces.as_deref(),
        ))
    })
}

/// Replace a transaction with an edited version; its id and origin are kept.
#[tauri::command]
pub async fn update_transaction(
    input: UpdateTransactionInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Transaction, IpcError> {
    let saved = {
        let mut draft = input.transaction;
        with_vault_mut::<_, IpcError>(&state, |vault| {
            rates::resolve_input_price(vault, &mut draft)?;
            let edited = rebase::rebase_transaction(
                &vault.doc,
                &input.id,
                input.base.as_ref(),
                draft.to_transaction(),
            )?;
            transactions::update_transaction_for(
                vault,
                &input.id,
                edited,
                draft.property_id().as_deref(),
            )
        })?
    };
    enrich_in_background(&app, saved.meta().id.clone());
    Ok(saved)
}

/// Several operations as one chain (an exchange split between recipients,
/// a P2P deal): all saved, or none.
#[tauri::command]
pub async fn add_linked_transactions(
    input: AddLinkedTransactionsInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Transaction>, IpcError> {
    let saved = {
        with_vault_mut::<_, IpcError>(&state, |vault| {
            let mut txs = Vec::with_capacity(input.transactions.len());
            for mut draft in input.transactions {
                rates::resolve_input_price(vault, &mut draft)?;
                txs.push(draft.to_transaction());
            }
            transactions::add_linked_transactions(vault, txs, input.flow_id.as_deref())
        })?
    };
    for tx in &saved {
        enrich_in_background(&app, tx.meta().id.clone());
    }
    Ok(saved)
}

/// The correction screen of one account: its assets and their ledger
/// balances at the moment asked.
#[tauri::command]
pub async fn get_adjustment_draft(
    input: AdjustmentDraftInput,
    state: State<'_, AppState>,
) -> Result<AdjustmentDraft, IpcError> {
    with_vault(&state, |vault| adjustment_draft(&vault.doc, &input))
}

/// Which operation belongs to which property (plan G4).
#[tauri::command]
pub async fn tx_property_links(state: State<'_, AppState>) -> Result<Vec<TxProperty>, IpcError> {
    with_vault(&state, |vault| Ok(property_link_reads(&vault.doc)))
}

#[tauri::command]
pub async fn delete_transaction(id: String, state: State<'_, AppState>) -> Result<(), IpcError> {
    with_vault_mut(&state, |vault| transactions::delete_transaction(vault, &id))
}

/// Which transaction kinds a wallet of this kind accepts.
///
/// Pure: the binding is static domain data, so this needs no vault and takes no
/// lock. The frontend calls it with the kind of the wallet it is showing, which
/// keeps "what may a bank record" in exactly one place.
#[tauri::command]
pub async fn transaction_kinds_for_store_kind(
    kind: StoreKind,
) -> Result<TransactionKinds, IpcError> {
    Ok(TransactionKinds::for_store_kind(kind))
}

// -- income distribution (spec op-period I8-I10) -------------------------------------

/// The rows of a distribution against an income, the way a save would book them; writes nothing.
#[tauri::command]
pub async fn preview_distribution(
    input: PreviewDistributionInput,
    state: State<'_, AppState>,
) -> Result<DistributionPreview, IpcError> {
    with_vault(&state, |vault| {
        income_distribution::preview_income_distribution(vault, input)
    })
}

/// An income (a draft is saved first) and its distribution: the income, its transfers and its
/// envelope moves are written together or not at all.
#[tauri::command]
pub async fn distribute_income(
    input: DistributeIncomeInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DistributedIncome, IpcError> {
    let distributed = with_vault_mut::<_, IpcError>(&state, |vault| {
        income_distribution::distribute_income(vault, input)
    })?;
    enrich_in_background(&app, distributed.income.meta().id.clone());
    Ok(distributed)
}

/// The stored parts of an income, top to bottom, each with the record it produced; the marker
/// «разложено на N» is the parts without the remainder.
#[tauri::command]
pub async fn get_income_distribution(
    income_id: String,
    state: State<'_, AppState>,
) -> Result<IncomeTree, IpcError> {
    with_vault(&state, |vault| {
        income_distribution::income_tree(vault, &income_id)
    })
}

/// «Изменить раскладку»: the effects of dropped or changed parts go, the new ones are booked.
#[tauri::command]
pub async fn update_distribution(
    input: UpdateDistributionInput,
    state: State<'_, AppState>,
) -> Result<IncomeTree, IpcError> {
    with_vault_mut(&state, |vault| {
        distribution::replace_distribution(vault, &input.income_id, &input.rows)?;
        income_distribution::income_tree(vault, &input.income_id)
    })
}

/// Undo: every effect is removed and the income stores no distribution. Returns the income.
#[tauri::command]
pub async fn undo_distribution(
    income_id: String,
    state: State<'_, AppState>,
) -> Result<Transaction, IpcError> {
    with_vault_mut(&state, |vault| {
        distribution::remove_distribution(vault, &income_id)?;
        income_distribution::income_of(vault, &income_id)
            .map(|topup| Transaction::Topup(topup.clone()))
    })
}

ipc_commands!(transactions_commands, TRANSACTIONS_NAMES, commands::transactions: [list_transactions, export_transactions_csv, export_selected_csv, export_transactions_zip, export_transactions_pdf, list_transactions_page, get_tx_graph, add_transaction, preview_transaction, update_transaction, add_linked_transactions, preview_distribution, distribute_income, get_income_distribution, update_distribution, undo_distribution, get_adjustment_draft, tx_property_links, delete_transaction, transaction_kinds_for_store_kind]);
