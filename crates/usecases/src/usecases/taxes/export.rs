//! Tax exports (redesign v3.5, ADR 07, decision 8): the rows of an export from the year's business operations, and
//! «История выгрузок» with a digest of the rows, so an edit after an export shows as changed.

use chrono::{Datelike, NaiveDate};
use sha2::{Digest, Sha256};

use crate::error::Result;
use crate::ipc_contract::TaxExportView;
use crate::model::vault::now_iso;
use crate::money::rates::convert_at;
use crate::service::Session;
use kopek_model::{
    ContactKind, IncomeKind, TaxExport, TaxExportKind, TaxRegime, Transaction, TxTax,
};
use kopek_reports::taxes::export::{ExportOperation, TaxExportData, export_rows, export_warnings};
use kopek_reports::taxes::files::BankStatement;
use kopek_reports::taxes::usn_income::{TaxIncome, UsnIncomeBoard};

use crate::usecases::household::attachments::read_attachment;

use super::board::{TAX_CURRENCY, tax_day, tax_payments, usn_income_of};

fn contact_name(vault: &Session, id: Option<&str>) -> Option<(String, bool)> {
    let contact = vault
        .doc
        .contacts
        .iter()
        .find(|contact| Some(contact.id.as_str()) == id)?;
    Some((contact.name.clone(), contact.kind == ContactKind::Company))
}

fn document_title(vault: &Session, id: Option<&str>) -> Option<String> {
    let id = id?;
    Some(
        vault
            .doc
            .attachments
            .iter()
            .find(|attachment| attachment.id == id)
            .map_or_else(|| id.to_string(), |attachment| attachment.title.clone()),
    )
}

/// The year's business operations: activity income (sorted or not) and business expenses, in the tax currency.
/// Incomes sorted as an own transfer, a refund or a loan are not the business's and are left out.
pub fn business_operations(vault: &Session, year: i32) -> Vec<ExportOperation> {
    let books = vault.books();
    let business_store = |id: &str| {
        vault
            .doc
            .stores
            .iter()
            .any(|store| store.id == id && store.business)
    };
    vault
        .doc
        .transactions
        .iter()
        .filter_map(|tx| {
            let (meta, store_id, asset, amount, sign) = match tx {
                Transaction::Topup(inner) => {
                    (&inner.meta, &inner.store_id, &inner.asset, inner.amount, 1)
                }
                Transaction::Payment(inner) => {
                    (&inner.meta, &inner.store_id, &inner.asset, inner.amount, -1)
                }
                _ => return None,
            };
            let date = tax_day(vault, &meta.timestamp)?;
            if date.year() != year {
                return None;
            }
            let tax = meta.tax.as_ref();
            if kopek_model::is_opening_balance(&meta.categories)
                || !TxTax::business_or(tax, business_store(store_id))
            {
                return None;
            }
            let kind = tax.and_then(|tax| tax.income_kind);
            if sign > 0 && kind.is_some_and(|kind| kind != IncomeKind::Activity) {
                return None;
            }
            let converted =
                convert_at(&books, amount, &asset.symbol, TAX_CURRENCY, &meta.timestamp)?;
            let counterparty = contact_name(vault, meta.contact_id.as_deref());
            Some(ExportOperation {
                id: meta.id.clone(),
                date: date.format("%Y-%m-%d").to_string(),
                amount: if sign > 0 { converted } else { -converted },
                currency: asset.symbol.clone(),
                original: amount,
                category: meta.categories.first().cloned().unwrap_or_default(),
                company: counterparty.as_ref().is_some_and(|(_, company)| *company),
                counterparty: counterparty.map(|(name, _)| name),
                document: document_title(vault, tax.and_then(|tax| tax.document_id.as_deref())),
                comment: meta.comment.clone(),
                sorted: sign < 0 || kind.is_some(),
            })
        })
        .collect()
}

fn digest_of(data: &TaxExportData) -> String {
    let rows = serde_json::to_string(&(&data.kudir, &data.declaration, &data.operations))
        .unwrap_or_default();
    Sha256::digest(rows.as_bytes())[..16]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// The УСН «Доходы» board the declaration is made from: the sorted receipts only, as in КУДиР; the unsorted ones are
/// named in the warnings. `None` when the regime is not УСН «Доходы».
fn declaration_board(
    vault: &Session,
    year: i32,
    operations: &[ExportOperation],
) -> Option<UsnIncomeBoard> {
    if vault.doc.taxes.regime != TaxRegime::UsnIncome {
        return None;
    }
    let incomes: Vec<TaxIncome> = operations
        .iter()
        .filter(|operation| operation.amount.is_positive() && operation.sorted)
        .filter_map(|operation| {
            Some(TaxIncome {
                date: NaiveDate::parse_from_str(&operation.date, "%Y-%m-%d").ok()?,
                amount: operation.amount,
            })
        })
        .collect();
    Some(usn_income_of(vault, year, &incomes, &tax_payments(vault)))
}

/// `get_tax_export`: the rows of `kind` for `year` with the warnings and the digest.
pub fn get_tax_export(
    vault: &Session,
    kind: TaxExportKind,
    year: i32,
    today: NaiveDate,
) -> TaxExportData {
    let operations = business_operations(vault, year);
    let board = declaration_board(vault, year, &operations);
    let (kudir, declaration, rows) = export_rows(kind, &operations, board.as_ref());
    let year_end = NaiveDate::from_ymd_opt(year, 12, 31).unwrap_or(today);
    let mut data = TaxExportData {
        kind,
        year,
        as_of: today.format("%Y-%m-%d").to_string(),
        kudir,
        declaration,
        operations: rows,
        warnings: export_warnings(&operations, today <= year_end),
        digest: String::new(),
    };
    data.digest = digest_of(&data);
    data
}

/// `record_tax_export`: the export was made — keep it in the history.
pub fn record_tax_export(
    vault: &mut Session,
    kind: TaxExportKind,
    year: i32,
    today: NaiveDate,
) -> Result<TaxExport> {
    let data = get_tax_export(vault, kind, year, today);
    let record = TaxExport {
        id: uuid::Uuid::new_v4().to_string(),
        kind,
        year,
        created_at: now_iso(),
        rows: (data.kudir.len() + data.declaration.len() + data.operations.len()) as u32,
        digest: data.digest,
    };
    vault.transact(|tx| {
        tx.collection::<TaxExport>().insert(record.clone())?;
        Ok(record)
    })
}

/// `list_tax_exports`: newest first, each marked changed when its rows differ now.
pub fn list_tax_exports(vault: &Session, today: NaiveDate) -> Vec<TaxExportView> {
    let mut list: Vec<TaxExportView> = vault
        .doc
        .tax_exports
        .iter()
        .map(|export| TaxExportView {
            changed: get_tax_export(vault, export.kind, export.year, today).digest != export.digest,
            export: export.clone(),
        })
        .collect();
    list.sort_by(|left, right| right.export.created_at.cmp(&left.export.created_at));
    list
}

/// The business accounts' statement of `year` for 1C: the rouble balance of the business stores on 1 January, then
/// every business operation of the year to today.
pub fn bank_statement(vault: &Session, year: i32, today: NaiveDate) -> Option<BankStatement> {
    let from = NaiveDate::from_ymd_opt(year, 1, 1)?;
    let to = NaiveDate::from_ymd_opt(year, 12, 31)?.min(today);
    let business: Vec<&str> = vault
        .doc
        .stores
        .iter()
        .filter(|store| store.business)
        .map(|store| store.id.as_str())
        .collect();
    let start = from.format("%Y-%m-%d").to_string();
    let opening = vault
        .doc
        .transactions
        .iter()
        .filter(|tx| {
            tx.meta()
                .timestamp
                .get(..10)
                .is_some_and(|day| day < start.as_str())
        })
        .flat_map(|tx| tx.legs())
        .filter(|leg| {
            business.contains(&leg.store_id.as_str())
                && leg.asset.symbol.eq_ignore_ascii_case(TAX_CURRENCY)
        })
        .fold(kopek_base::Amount::ZERO, |sum, leg| sum + leg.amount);
    let mut operations: Vec<ExportOperation> = business_operations(vault, year)
        .into_iter()
        .filter(|operation| operation.date.as_str() <= to.format("%Y-%m-%d").to_string().as_str())
        .collect();
    operations.sort_by(|left, right| left.date.cmp(&right.date).then(left.id.cmp(&right.id)));
    let requisites = &vault.doc.taxes.requisites;
    Some(BankStatement {
        owner: requisites.name.clone(),
        inn: requisites.inn.clone(),
        account: requisites.bank.account.clone(),
        from,
        to,
        opening,
        operations,
    })
}

/// The files of the year's business operations for the documents ZIP: the tax document and every file attached to
/// an included operation, named `<date> <title>`. A file not on this device is skipped.
pub fn export_documents(vault: &Session, year: i32) -> Vec<(String, Vec<u8>)> {
    let operations = business_operations(vault, year);
    let ids: std::collections::BTreeSet<&str> = operations
        .iter()
        .map(|operation| operation.id.as_str())
        .collect();
    let documents: std::collections::BTreeSet<String> = vault
        .doc
        .transactions
        .iter()
        .filter(|tx| ids.contains(tx.meta().id.as_str()))
        .filter_map(|tx| tx.meta().tax.as_ref()?.document_id.clone())
        .chain(
            vault
                .doc
                .attachments
                .iter()
                .filter(|attachment| ids.contains(attachment.owner.id.as_str()))
                .map(|attachment| attachment.id.clone()),
        )
        .collect();
    documents
        .iter()
        .filter_map(|id| {
            let (attachment, bytes) = read_attachment(vault, id).ok()?;
            let date = attachment
                .created_at
                .get(..10)
                .unwrap_or_default()
                .to_string();
            let name: String = attachment
                .title
                .chars()
                .map(|char| {
                    if matches!(char, '/' | '\\' | ':' | '\0') {
                        '_'
                    } else {
                        char
                    }
                })
                .collect();
            Some((format!("{date} {name}"), bytes))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ipc_contract::UpdateTaxSettingsInput;
    use crate::service::test_support::*;
    use crate::usecases::money::transactions::add_transaction;
    use crate::usecases::taxes::business::set_store_business;
    use crate::usecases::taxes::settings::update_tax_settings;
    use kopek_model::{StoreKind, TaxRegime};

    fn rub_income(store: &str, raw: &str, stamp: &str, kind: Option<IncomeKind>) -> Transaction {
        let mut tx = income(store, raw, "salary");
        at(&mut tx, stamp);
        if let Transaction::Topup(inner) = &mut tx {
            inner.asset.symbol = "RUB".into();
            inner.meta.tax = kind.map(|kind| TxTax {
                income_kind: Some(kind),
                ..TxTax::default()
            });
        }
        tx
    }

    #[test]
    fn tax_exports_kudir_rows_warnings_and_the_history_marks_a_change() {
        let (_dir, mut vault) = empty_vault();
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::UsnIncome),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        let business = store(&mut vault, "Точка", StoreKind::Bank, None);
        set_store_business(&mut vault, &business, true).unwrap();
        add_transaction(
            &mut vault,
            rub_income(
                &business,
                "80000",
                "2026-11-12T10:00:00Z",
                Some(IncomeKind::Activity),
            ),
        )
        .unwrap();
        add_transaction(
            &mut vault,
            rub_income(&business, "15000", "2026-11-20T10:00:00Z", None),
        )
        .unwrap();
        add_transaction(
            &mut vault,
            rub_income(
                &business,
                "5000",
                "2026-11-21T10:00:00Z",
                Some(IncomeKind::OwnTransfer),
            ),
        )
        .unwrap();

        let kudir = get_tax_export(&vault, TaxExportKind::Kudir, 2026, today);
        assert_eq!(
            kudir.kudir.len(),
            1,
            "the unsorted and the own transfer are left out"
        );
        assert_eq!(kudir.warnings.unsorted, 1);
        assert_eq!(kudir.warnings.no_document, 1);
        assert!(kudir.warnings.year_open);
        let declaration = get_tax_export(&vault, TaxExportKind::UsnDeclaration, 2026, today);
        assert_eq!(declaration.declaration.len(), 20);
        let line = |code: &str| {
            declaration
                .declaration
                .iter()
                .find(|line| line.code == code)
                .map(|line| line.amount)
        };
        assert_eq!(
            line("113"),
            Some(kopek_base::Amount::from(80_000)),
            "the unsorted 15 000 is in the notes, not in lines 110-113"
        );
        assert_eq!(declaration.warnings.unsorted, 1);

        let made = record_tax_export(&mut vault, TaxExportKind::Kudir, 2026, today).unwrap();
        assert_eq!(made.rows, 1);
        assert!(!list_tax_exports(&vault, today)[0].changed);
        add_transaction(
            &mut vault,
            rub_income(
                &business,
                "60000",
                "2026-11-24T10:00:00Z",
                Some(IncomeKind::Activity),
            ),
        )
        .unwrap();
        assert!(
            list_tax_exports(&vault, today)[0].changed,
            "изменилось с выгрузки"
        );
        add_transaction(
            &mut vault,
            rub_income(
                &business,
                "1000",
                "2025-12-30T10:00:00Z",
                Some(IncomeKind::Activity),
            ),
        )
        .unwrap();
        let statement = bank_statement(&vault, 2026, today).unwrap();
        assert_eq!(
            statement.opening,
            kopek_base::Amount::from(1000),
            "the business account's roubles on 1 January"
        );
        assert_eq!(
            statement.operations.len(),
            3,
            "the own transfer is not the business's"
        );
        assert!(export_documents(&vault, 2026).is_empty());
    }
}
