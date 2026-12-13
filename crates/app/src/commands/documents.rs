//! Documents of an entrepreneur (redesign v3.6, ADR 08): drafts, issuing, payments and acts, packs, own templates,
//! numbering and signing, the printable sheet.

use crate::commands::State;
use tauri::AppHandle;

use kopek_model::{
    BlockKind, Document, DocumentKind, DocumentSettings, DocumentTemplate, TemplateBlock,
};
use kopek_usecases::household::document_packs::{DocumentCheck, DocumentPack};
use kopek_usecases::household::document_sheet::DocumentSheet;
use kopek_usecases::ipc_contract::{DocumentDraftInput, LookupRequisitesInput, RequisitesFound};
use kopek_usecases::requisites_lookup;
use kopek_usecases::usecases::documents::{
    check, drafts, issue, pdf, settings, sheet, states, templates,
};

use crate::commands::AppState;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

fn today() -> chrono::NaiveDate {
    chrono::Local::now().date_naive()
}

/// Every document, newest first; a number two devices took is flagged.
#[tauri::command]
pub async fn list_documents(state: State<'_, AppState>) -> Result<Vec<Document>, IpcError> {
    with_vault(&state, |vault| Ok(drafts::list_documents(vault)))
}

#[tauri::command]
pub async fn create_document(
    input: DocumentDraftInput,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| drafts::create_document(vault, input))
}

#[tauri::command]
pub async fn update_document(
    id: String,
    input: DocumentDraftInput,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| drafts::update_document(vault, &id, input))
}

/// Delete a draft; the undo is `restore_document` with the answer.
#[tauri::command]
pub async fn delete_document(id: String, state: State<'_, AppState>) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| drafts::delete_document(vault, &id))
}

#[tauri::command]
pub async fn restore_document(
    document: Document,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| drafts::restore_document(vault, document))
}

/// Number, snapshots and template version: the draft becomes issued.
#[tauri::command]
pub async fn issue_document(
    id: String,
    series: String,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| issue::issue_document(vault, &id, &series))
}

#[tauri::command]
pub async fn link_document_payment(
    id: String,
    tx_id: String,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| states::link_payment(vault, &id, &tx_id))
}

#[tauri::command]
pub async fn unlink_document_payment(
    id: String,
    tx_id: String,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| states::unlink_payment(vault, &id, &tx_id))
}

#[tauri::command]
pub async fn cancel_document(id: String, state: State<'_, AppState>) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| states::cancel_document(vault, &id))
}

/// «Сформировать акт» from a paid invoice.
#[tauri::command]
pub async fn act_from_invoice(
    id: String,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| {
        states::act_from_invoice(vault, &id, today())
    })
}

/// An issued invoice's income becomes a planned item to `to_store_id` (ADR 06).
#[tauri::command]
pub async fn plan_invoice_income(
    id: String,
    to_store_id: String,
    state: State<'_, AppState>,
) -> Result<Document, IpcError> {
    with_vault_mut(&state, |vault| {
        states::plan_invoice_income(vault, &id, &to_store_id)
    })
}

/// «Проверить» against a country pack.
#[tauri::command]
pub async fn check_document(
    id: String,
    pack: String,
    state: State<'_, AppState>,
) -> Result<DocumentCheck, IpcError> {
    with_vault(&state, |vault| {
        check::check_document_in_pack(vault, &id, &pack)
    })
}

/// What is printed; `facsimile` is the send sheet's toggle.
#[tauri::command]
pub async fn get_document_sheet(
    id: String,
    pack: String,
    facsimile: bool,
    state: State<'_, AppState>,
) -> Result<DocumentSheet, IpcError> {
    with_vault(&state, |vault| {
        sheet::sheet_of_document(vault, &id, &pack, facsimile)
    })
}

/// «Сохранить PDF»: the sheet rendered in memory, then the save dialog; `None` when it was closed, otherwise what to
/// show as «saved to». The PDF never lands anywhere else (ADR 08 §4).
#[tauri::command]
pub async fn save_document_pdf(
    app: AppHandle,
    id: String,
    pack: String,
    facsimile: bool,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let (name, bytes): (String, Vec<u8>) = with_vault::<_, IpcError>(&state, |vault| {
        pdf::document_pdf(vault, &id, &pack, facsimile)
    })?;
    Ok(crate::platform_fs::save_bytes_dialog(
        &app,
        &name,
        "PDF",
        &["pdf"],
        &bytes,
    )?)
}

#[tauri::command]
pub async fn list_document_packs() -> Result<Vec<DocumentPack>, IpcError> {
    Ok(settings::list_document_packs())
}

#[tauri::command]
pub async fn list_document_templates(
    state: State<'_, AppState>,
) -> Result<Vec<DocumentTemplate>, IpcError> {
    with_vault(&state, |vault| Ok(settings::list_document_templates(vault)))
}

/// «Дублировать шаблон страны».
#[tauri::command]
pub async fn duplicate_pack_template(
    pack: String,
    kind: DocumentKind,
    name: String,
    state: State<'_, AppState>,
) -> Result<DocumentTemplate, IpcError> {
    with_vault_mut(&state, |vault| {
        templates::duplicate_pack_template(vault, &pack, kind, &name)
    })
}

#[tauri::command]
pub async fn save_template_version(
    id: String,
    blocks: Vec<TemplateBlock>,
    state: State<'_, AppState>,
) -> Result<DocumentTemplate, IpcError> {
    with_vault_mut(&state, |vault| {
        templates::save_template_version(vault, &id, blocks)
    })
}

/// «Вернуть как в шаблоне страны» for one block.
#[tauri::command]
pub async fn reset_template_block(
    id: String,
    block: BlockKind,
    state: State<'_, AppState>,
) -> Result<DocumentTemplate, IpcError> {
    with_vault_mut(&state, |vault| {
        templates::reset_template_block(vault, &id, block)
    })
}

#[tauri::command]
pub async fn get_document_settings(
    state: State<'_, AppState>,
) -> Result<DocumentSettings, IpcError> {
    with_vault(&state, |vault| Ok(settings::get_document_settings(vault)))
}

#[tauri::command]
pub async fn set_document_settings(
    settings: DocumentSettings,
    state: State<'_, AppState>,
) -> Result<DocumentSettings, IpcError> {
    with_vault_mut(&state, |vault| {
        settings::set_document_settings(vault, settings)
    })
}

/// «Заполнить по ИНН / VAT ID» (ADR 08 §7, T150): only on the user's button press, only the number is sent; no
/// session is held across the request (rule 3), and the result only fills the form — nothing is saved.
#[tauri::command]
pub async fn lookup_requisites(input: LookupRequisitesInput) -> Result<RequisitesFound, IpcError> {
    Ok(requisites_lookup::lookup_requisites(input).await?)
}

ipc_commands!(documents_commands, DOCUMENTS_NAMES, commands::documents: [list_documents, create_document, update_document, delete_document, restore_document, issue_document, link_document_payment, unlink_document_payment, cancel_document, act_from_invoice, plan_invoice_income, check_document, get_document_sheet, save_document_pdf, list_document_packs, list_document_templates, duplicate_pack_template, save_template_version, reset_template_block, get_document_settings, set_document_settings, lookup_requisites]);
