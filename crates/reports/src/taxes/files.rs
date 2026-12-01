//! The text files of a tax export (redesign v3.5, ADR 07, decision 8): CSV for a spreadsheet and the
//! 1CClientBankExchange movements of a business account, and the table and warnings the app's XLSX writer lays out.
//! The app writes the files (XLSX, ZIP, the Windows-1251 encoding) through the save dialog.

use kopek_base::Amount;

use chrono::{NaiveDate, NaiveDateTime};

use super::export::{ExportOperation, TaxExportData, TaxExportKind};
use crate::overview::csv_text;

fn money(amount: Amount) -> String {
    amount.round(2).into_inner().to_string()
}

fn optional(value: Option<&String>) -> String {
    value.cloned().unwrap_or_default()
}

/// The rows of the export with their header: the main sheet of a file.
pub fn export_table(data: &TaxExportData, ru: bool) -> Vec<Vec<String>> {
    let header = |ru_names: &[&str], en_names: &[&str]| -> Vec<String> {
        (if ru { ru_names } else { en_names })
            .iter()
            .map(|name| (*name).to_string())
            .collect()
    };
    let mut lines = Vec::new();
    match data.kind {
        TaxExportKind::Kudir => {
            lines.push(header(
                &["№", "Дата", "Документ", "Контрагент", "Содержание", "Доход"],
                &[
                    "No",
                    "Date",
                    "Document",
                    "Counterparty",
                    "Description",
                    "Income",
                ],
            ));
            for row in &data.kudir {
                lines.push(vec![
                    row.number.to_string(),
                    row.date.clone(),
                    optional(row.document.as_ref()),
                    optional(row.counterparty.as_ref()),
                    row.comment.clone(),
                    money(row.income),
                ]);
            }
        }
        TaxExportKind::UsnDeclaration => {
            lines.push(header(&["Строка", "Значение"], &["Line", "Value"]));
            for line in &data.declaration {
                lines.push(vec![line.code.clone(), money(line.amount)]);
            }
        }
        TaxExportKind::NpdRegister | TaxExportKind::Accountant => {
            lines.push(header(
                &[
                    "Дата",
                    "Сумма, ₽",
                    "Валюта",
                    "Сумма в валюте",
                    "Категория",
                    "Контрагент",
                    "Компания",
                    "Документ",
                    "Комментарий",
                ],
                &[
                    "Date",
                    "Amount, RUB",
                    "Currency",
                    "Original amount",
                    "Category",
                    "Counterparty",
                    "Company",
                    "Document",
                    "Comment",
                ],
            ));
            for row in &data.operations {
                lines.push(vec![
                    row.date.clone(),
                    money(row.amount),
                    row.currency.clone(),
                    money(row.original),
                    row.category.clone(),
                    optional(row.counterparty.as_ref()),
                    if row.company { "1" } else { "0" }.into(),
                    optional(row.document.as_ref()),
                    row.comment.clone(),
                ]);
            }
        }
    }
    lines
}

/// «Замечания»: a sheet of their own in a spreadsheet, the tail of a CSV.
pub fn warning_lines(data: &TaxExportData, ru: bool) -> Vec<Vec<String>> {
    let warnings = &data.warnings;
    let mut lines = vec![
        vec![if ru { "Замечания" } else { "Warnings" }.to_string()],
        vec![
            if ru {
                "Доходы без документа"
            } else {
                "Income without a document"
            }
            .into(),
            warnings.no_document.to_string(),
            money(warnings.no_document_amount),
        ],
        vec![
            if ru {
                "Не разобрано (не включено)"
            } else {
                "Not sorted (left out)"
            }
            .into(),
            warnings.unsorted.to_string(),
            money(warnings.unsorted_amount),
        ],
    ];
    if warnings.year_open {
        lines.push(vec![if ru {
            format!("Год не закончен: данные по {}", data.as_of)
        } else {
            format!("The year is open: data to {}", data.as_of)
        }]);
    }
    lines
}

/// The export as CSV (`;`, BOM, CRLF as the other exports): its rows, then the warnings.
pub fn export_csv(data: &TaxExportData, ru: bool) -> String {
    let mut lines = export_table(data, ru);
    lines.push(Vec::new());
    lines.extend(warning_lines(data, ru));
    csv_text(lines)
}

/// A business account's statement for 1C: the account, the period, the opening balance and its operations
/// (+ in, − out, in the tax currency).
#[derive(Debug, Clone, PartialEq)]
pub struct BankStatement {
    pub owner: String,
    pub inn: String,
    pub account: String,
    pub from: NaiveDate,
    pub to: NaiveDate,
    pub opening: Amount,
    pub operations: Vec<ExportOperation>,
}

fn ru_date(date: NaiveDate) -> String {
    date.format("%d.%m.%Y").to_string()
}

/// The 1CClientBankExchange text (format 1.03, «Кодировка=Windows»: the caller encodes it to Windows-1251).
pub fn client_bank_exchange(statement: &BankStatement, created: NaiveDateTime) -> String {
    let incoming = statement
        .operations
        .iter()
        .filter(|operation| operation.amount.is_positive())
        .fold(Amount::ZERO, |sum, operation| sum + operation.amount);
    let outgoing = statement
        .operations
        .iter()
        .filter(|operation| operation.amount.is_negative())
        .fold(Amount::ZERO, |sum, operation| sum - operation.amount);
    let mut lines: Vec<String> = vec![
        "1CClientBankExchange".into(),
        "ВерсияФормата=1.03".into(),
        "Кодировка=Windows".into(),
        "Отправитель=Kopek".into(),
        "Получатель=".into(),
        format!("ДатаСоздания={}", ru_date(created.date())),
        format!("ВремяСоздания={}", created.format("%H:%M:%S")),
        format!("ДатаНачала={}", ru_date(statement.from)),
        format!("ДатаКонца={}", ru_date(statement.to)),
        format!("РасчСчет={}", statement.account),
        "СекцияРасчСчет".into(),
        format!("ДатаНачала={}", ru_date(statement.from)),
        format!("ДатаКонца={}", ru_date(statement.to)),
        format!("РасчСчет={}", statement.account),
        format!("НачальныйОстаток={}", money(statement.opening)),
        format!("ВсегоПоступило={}", money(incoming)),
        format!("ВсегоСписано={}", money(outgoing)),
        format!(
            "КонечныйОстаток={}",
            money(statement.opening + incoming - outgoing)
        ),
        "КонецРасчСчет".into(),
    ];
    for (index, operation) in statement.operations.iter().enumerate() {
        let date = NaiveDate::parse_from_str(&operation.date, "%Y-%m-%d")
            .map(ru_date)
            .unwrap_or_default();
        let other = operation.counterparty.clone().unwrap_or_default();
        let (payer, payee) = if operation.amount.is_positive() {
            (other.clone(), statement.owner.clone())
        } else {
            (statement.owner.clone(), other.clone())
        };
        let (payer_account, payee_account) = if operation.amount.is_positive() {
            (String::new(), statement.account.clone())
        } else {
            (statement.account.clone(), String::new())
        };
        let (payer_inn, payee_inn) = if operation.amount.is_positive() {
            (String::new(), statement.inn.clone())
        } else {
            (statement.inn.clone(), String::new())
        };
        lines.extend([
            "СекцияДокумент=Платежное поручение".into(),
            format!("Номер={}", index + 1),
            format!("Дата={date}"),
            format!("Сумма={}", money(operation.amount.abs())),
            format!("ПлательщикСчет={payer_account}"),
            format!("Плательщик={payer}"),
            format!("ПлательщикИНН={payer_inn}"),
            format!("ПолучательСчет={payee_account}"),
            format!("Получатель={payee}"),
            format!("ПолучательИНН={payee_inn}"),
            if operation.amount.is_positive() {
                format!("ДатаПоступило={date}")
            } else {
                format!("ДатаСписано={date}")
            },
            format!(
                "НазначениеПлатежа={}",
                operation.comment.replace(['\r', '\n'], " ")
            ),
            "КонецДокумента".into(),
        ]);
    }
    lines.push("КонецФайла".into());
    lines.join("\r\n") + "\r\n"
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::taxes::export::{ExportWarnings, KudirRow};

    #[test]
    fn tax_files_kudir_csv_has_the_rows_and_the_warnings() {
        let data = TaxExportData {
            kind: TaxExportKind::Kudir,
            year: 2026,
            as_of: "2026-11-26".into(),
            kudir: vec![KudirRow {
                number: 1,
                date: "2026-11-12".into(),
                document: Some("п/п № 418".into()),
                counterparty: Some("ООО «Вектор»; акт".into()),
                comment: String::new(),
                income: Amount::parse("80000").unwrap(),
            }],
            declaration: Vec::new(),
            operations: Vec::new(),
            warnings: ExportWarnings {
                no_document: 2,
                no_document_amount: Amount::parse("110000").unwrap(),
                unsorted: 1,
                unsorted_amount: Amount::parse("15000").unwrap(),
                year_open: true,
            },
            digest: String::new(),
        };
        let csv = export_csv(&data, true);
        assert!(csv.starts_with('\u{feff}'));
        assert!(
            csv.contains("1;2026-11-12;п/п № 418;\"ООО «Вектор»; акт\";;80000"),
            "{csv}"
        );
        assert!(csv.contains("Доходы без документа;2;110000"));
        assert!(csv.contains("Год не закончен: данные по 2026-11-26"));
    }

    #[test]
    fn tax_files_client_bank_exchange_totals_and_documents() {
        let day = |raw: &str| NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap();
        let operation = |date: &str, raw: &str| ExportOperation {
            id: date.into(),
            date: date.into(),
            amount: Amount::parse(raw).unwrap(),
            currency: "RUB".into(),
            original: Amount::parse(raw).unwrap().abs(),
            category: String::new(),
            counterparty: Some("ООО «Вектор»".into()),
            document: None,
            comment: "оплата\nпо акту".into(),
            sorted: true,
            company: true,
        };
        let statement = BankStatement {
            owner: "ИП Иванов".into(),
            inn: "770000000000".into(),
            account: "40802810000000000001".into(),
            from: day("2026-01-01"),
            to: day("2026-11-26"),
            opening: Amount::parse("1000").unwrap(),
            operations: vec![
                operation("2026-11-12", "80000"),
                operation("2026-11-13", "-3000"),
            ],
        };
        let text =
            client_bank_exchange(&statement, day("2026-11-26").and_hms_opt(10, 0, 0).unwrap());
        assert!(text.starts_with("1CClientBankExchange\r\nВерсияФормата=1.03\r\n"));
        assert!(
            text.contains("ВсегоПоступило=80000\r\nВсегоСписано=3000\r\nКонечныйОстаток=78000\r\n"),
            "{text}"
        );
        assert!(text.contains("Дата=12.11.2026\r\nСумма=80000\r\n"));
        assert!(text.contains("ПолучательСчет=40802810000000000001"));
        assert!(text.contains("НазначениеПлатежа=оплата по акту"));
        assert_eq!(text.matches("СекцияДокумент=").count(), 2);
        assert!(text.ends_with("КонецФайла\r\n"));
    }
}
