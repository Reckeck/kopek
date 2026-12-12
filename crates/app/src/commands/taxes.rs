//! Taxes and reporting (redesign v3.5, ADR 07): «Налоги и отчётность».

use crate::commands::State;
use tauri::AppHandle;

use kopek_app_macros::ipc;

use crate::tax_files;

use kopek_model::{Store, TaxExport, TaxExportKind};
use kopek_reports::taxes::export::TaxExportData;
use kopek_reports::taxes::paid::TaxesPaidReport;
use kopek_usecases::ipc_contract::{
    PersonalTaxView, TaxBoardView, TaxExportView, TaxFileFormat, TaxSettingsView,
    UpdateTaxSettingsInput,
};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::taxes::{board, business, export, paid, personal, settings};

use crate::commands::AppState;
use crate::commands::{with_vault, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;

/// The user's calendar day: the default tax year and the «checked on» date.
fn today() -> chrono::NaiveDate {
    chrono::Local::now().date_naive()
}

/// The tax object and one year's values; the year defaults to this one.
#[tauri::command]
pub async fn get_tax_settings(
    year: Option<i32>,
    state: State<'_, AppState>,
) -> Result<TaxSettingsView, IpcError> {
    with_vault(&state, |vault| {
        Ok(settings::get_tax_settings(vault, year, today()))
    })
}

/// Changes only the given parts; a year saved with `confirm` is stamped as checked.
#[tauri::command]
pub async fn update_tax_settings(
    input: UpdateTaxSettingsInput,
    state: State<'_, AppState>,
) -> Result<TaxSettingsView, IpcError> {
    with_vault_mut(&state, |vault| {
        settings::update_tax_settings(vault, input, today())
    })
}

/// v35-q1: mark or unmark a business account; its money leaves «Можно потратить» until withdrawn to a personal one.
#[tauri::command]
pub async fn set_store_business(
    id: String,
    business: bool,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        business::set_store_business(vault, &id, business)
    })
}

/// «Налоги»: the year's estimate for the regime (default: this year); an estimate, never a filing.
#[tauri::command]
pub async fn get_tax_board(
    year: Option<i32>,
    state: State<'_, AppState>,
) -> Result<TaxBoardView, IpcError> {
    with_vault(&state, |vault| {
        Ok(board::get_tax_board(vault, year, today()))
    })
}

/// The rows of an export (КУДиР, УСН declaration data, НПД register, the accountant's table) with its warnings.
#[tauri::command]
pub async fn get_tax_export(
    kind: TaxExportKind,
    year: Option<i32>,
    state: State<'_, AppState>,
) -> Result<TaxExportData, IpcError> {
    use chrono::Datelike;
    let day = today();
    with_vault(&state, |vault| {
        Ok(export::get_tax_export(
            vault,
            kind,
            year.unwrap_or(day.year()),
            day,
        ))
    })
}

/// The export was made: «История выгрузок» keeps it with a digest of its rows.
#[tauri::command]
pub async fn record_tax_export(
    kind: TaxExportKind,
    year: i32,
    state: State<'_, AppState>,
) -> Result<TaxExport, IpcError> {
    with_vault_mut(&state, |vault| {
        export::record_tax_export(vault, kind, year, today())
    })
}

/// «История выгрузок», newest first; `changed` when the rows differ now.
#[tauri::command]
pub async fn list_tax_exports(state: State<'_, AppState>) -> Result<Vec<TaxExportView>, IpcError> {
    with_vault(&state, |vault| Ok(export::list_tax_exports(vault, today())))
}

fn kind_name(kind: TaxExportKind) -> String {
    serde_json::to_value(kind)
        .ok()
        .and_then(|value| value.as_str().map(String::from))
        .unwrap_or_default()
}

/// The export as a file through the native save dialog: CSV, XLSX, or a ZIP of both with the year's documents. Once
/// saved it goes to «История выгрузок». `None` when the user closed the dialog.
#[tauri::command]
pub async fn save_tax_file(
    kind: TaxExportKind,
    year: i32,
    format: TaxFileFormat,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let ru = crate::scheduler::russian(&app);
    let (data, documents) = with_vault::<_, IpcError>(&state, |vault| {
        let data = export::get_tax_export(vault, kind, year, today());
        let documents = if format == TaxFileFormat::Pack {
            export::export_documents(vault, year)
        } else {
            Vec::new()
        };
        Ok((data, documents))
    })?;
    let base = format!("{}-{year}", kind_name(kind));
    let csv = || kopek_reports::taxes::files::export_csv(&data, ru).into_bytes();
    let (name, filter, extension, bytes) = match format {
        TaxFileFormat::Csv => (format!("{base}.csv"), "CSV", "csv", csv()),
        TaxFileFormat::Xlsx => (
            format!("{base}.xlsx"),
            "Excel",
            "xlsx",
            tax_files::export_xlsx(&data, ru)?,
        ),
        TaxFileFormat::Pack => {
            let mut files = vec![
                (format!("{base}.csv"), csv()),
                (format!("{base}.xlsx"), tax_files::export_xlsx(&data, ru)?),
            ];
            files.extend(
                documents
                    .into_iter()
                    .map(|(name, bytes)| (format!("documents/{name}"), bytes)),
            );
            (
                format!("{base}.zip"),
                "ZIP",
                "zip",
                tax_files::zip_pack(&files)?,
            )
        }
    };
    let saved = crate::platform_fs::save_bytes_dialog(&app, &name, filter, &[extension], &bytes)
        .map_err(IpcError::from)?;
    if saved.is_some() {
        with_vault_mut::<_, IpcError>(&state, |vault| {
            export::record_tax_export(vault, kind, year, today())
        })?;
    }
    Ok(saved)
}

/// The personal pack of `year` (the crypto trades table) through the native save dialog: CSV, XLSX, or a ZIP of both.
/// `None` when the user closed the dialog. It does not join «История выгрузок» (that is the business exports').
#[tauri::command]
pub async fn save_personal_tax_file(
    year: i32,
    format: TaxFileFormat,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let ru = crate::scheduler::russian(&app);
    let view = with_vault::<_, IpcError>(&state, |vault| {
        Ok(personal::get_personal_taxes(vault, Some(year), today()))
    })?;
    let (gain, currency) = (&view.crypto, view.currency.as_str());
    let base = format!("personal-{year}");
    let csv = || kopek_reports::taxes::crypto_files::crypto_csv(gain, currency, ru).into_bytes();
    let (name, filter, extension, bytes) = match format {
        TaxFileFormat::Csv => (format!("{base}.csv"), "CSV", "csv", csv()),
        TaxFileFormat::Xlsx => (
            format!("{base}.xlsx"),
            "Excel",
            "xlsx",
            tax_files::crypto_xlsx(gain, currency, ru)?,
        ),
        TaxFileFormat::Pack => {
            let files = vec![
                (format!("{base}.csv"), csv()),
                (
                    format!("{base}.xlsx"),
                    tax_files::crypto_xlsx(gain, currency, ru)?,
                ),
            ];
            (
                format!("{base}.zip"),
                "ZIP",
                "zip",
                tax_files::zip_pack(&files)?,
            )
        }
    };
    crate::platform_fs::save_bytes_dialog(&app, &name, filter, &[extension], &bytes)
        .map_err(IpcError::from)
}

/// The business accounts' operations of `year` as a 1CClientBankExchange file (Windows-1251) through the save
/// dialog; `None` when it was closed.
#[tauri::command]
pub async fn save_tax_bank_statement(
    year: i32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, IpcError> {
    let text = with_vault::<_, IpcError>(&state, |vault| {
        let statement = export::bank_statement(vault, year, today())
            .ok_or_else(|| kopek_base::Error::InvalidInput(format!("year {year}")))?;
        Ok(kopek_reports::taxes::files::client_bank_exchange(
            &statement,
            chrono::Local::now().naive_local(),
        ))
    })?;
    crate::platform_fs::save_bytes_dialog(
        &app,
        &format!("kl_to_1c-{year}.txt"),
        "1C",
        &["txt"],
        &tax_files::windows_1251(&text),
    )
    .map_err(IpcError::from)
}

/// Where the account is kept: an ISO code, `None` for home. Another country makes it a foreign account.
#[tauri::command]
pub async fn set_store_country(
    id: String,
    country: Option<String>,
    state: State<'_, AppState>,
) -> Result<Store, IpcError> {
    with_vault_mut(&state, |vault| {
        business::set_store_country(vault, &id, country)
    })
}

/// «3-НДФЛ · пакет» and «Зарубежные счета»: the realised crypto gain and the foreign accounts' movement of a year.
#[tauri::command]
pub async fn get_personal_taxes(
    year: Option<i32>,
    state: State<'_, AppState>,
) -> Result<PersonalTaxView, IpcError> {
    with_vault(&state, |vault| {
        Ok(personal::get_personal_taxes(vault, year, today()))
    })
}

/// «Сколько заплатил налогов»: the purchase taxes and the tagged tax payments of `from..=to` (`YYYY-MM-DD`),
/// valued at each operation's day in `currency` (default: the base currency).
#[ipc(read)]
pub fn get_taxes_paid(
    vault: &Session,
    from: String,
    to: String,
    currency: Option<String>,
) -> kopek_base::Result<TaxesPaidReport> {
    paid::get_taxes_paid(vault, &from, &to, currency.as_deref())
}

ipc_commands!(taxes_commands, TAXES_NAMES, commands::taxes: [get_tax_settings, update_tax_settings, set_store_business, get_tax_board, get_tax_export, record_tax_export, list_tax_exports, save_tax_file, save_tax_bank_statement, set_store_country, get_personal_taxes, save_personal_tax_file, get_taxes_paid]);
