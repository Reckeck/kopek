//! The binary files of a tax export (redesign v3.5, ADR 07, decision 8; T124): the XLSX workbook, the Windows-1251
//! 1CClientBankExchange text and the ZIP pack. The rows and the text come from `kopek_reports::taxes::files`.

use std::io::{Cursor, Write};

use kopek_reports::taxes::crypto::CryptoGain;
use kopek_reports::taxes::crypto_files::crypto_table;
use kopek_reports::taxes::export::TaxExportData;
use kopek_reports::taxes::files::{export_table, warning_lines};
use rust_xlsxwriter::{Workbook, XlsxError};

fn write_sheet(
    sheet: &mut rust_xlsxwriter::Worksheet,
    lines: &[Vec<String>],
) -> Result<(), XlsxError> {
    for (row, line) in lines.iter().enumerate() {
        for (column, cell) in line.iter().enumerate() {
            let (row, column) = (row as u32, column as u16);
            // A plain decimal (an amount, a count) goes in as a number so the accountant can sum it; a date, an
            // account or a code with a leading zero stays text. The value already went through `Amount`.
            let numeric = row > 0
                && !cell.is_empty()
                && cell
                    .chars()
                    .all(|char| char.is_ascii_digit() || char == '.' || char == '-')
                && !(cell.len() > 1 && cell.starts_with('0') && !cell.starts_with("0."));
            match cell.parse::<f64>() {
                Ok(number) if numeric => {
                    sheet.write_number(row, column, number)?;
                }
                _ => {
                    sheet.write_string(row, column, cell)?;
                }
            }
        }
    }
    Ok(())
}

/// The export as a workbook: the rows on the first sheet, «Замечания» on the second (the boards: «в нём они будут
/// отдельным листом»).
pub fn export_xlsx(data: &TaxExportData, ru: bool) -> Result<Vec<u8>, String> {
    let build = || -> Result<Vec<u8>, XlsxError> {
        let mut book = Workbook::new();
        let rows = book.add_worksheet();
        rows.set_name(if ru { "Данные" } else { "Data" })?;
        write_sheet(rows, &export_table(data, ru))?;
        let notes = book.add_worksheet();
        notes.set_name(if ru { "Замечания" } else { "Warnings" })?;
        write_sheet(notes, &warning_lines(data, ru))?;
        book.save_to_buffer()
    };
    build().map_err(|err| err.to_string())
}

/// The personal pack's crypto rows as a one-sheet workbook.
pub fn crypto_xlsx(gain: &CryptoGain, currency: &str, ru: bool) -> Result<Vec<u8>, String> {
    let build = || -> Result<Vec<u8>, XlsxError> {
        let mut book = Workbook::new();
        let rows = book.add_worksheet();
        rows.set_name(if ru { "Крипта" } else { "Crypto" })?;
        write_sheet(rows, &crypto_table(gain, currency, ru))?;
        book.save_to_buffer()
    };
    build().map_err(|err| err.to_string())
}

/// 1C reads the exchange file as Windows-1251 («Кодировка=Windows»); a character it lacks becomes `?`.
pub fn windows_1251(text: &str) -> Vec<u8> {
    text.chars()
        .flat_map(|char| {
            let mut buffer = [0u8; 4];
            let (bytes, _, unmappable) =
                encoding_rs::WINDOWS_1251.encode(char.encode_utf8(&mut buffer));
            if unmappable {
                vec![b'?']
            } else {
                bytes.into_owned()
            }
        })
        .collect()
}

/// The files as one ZIP (deflate), in the order given.
pub fn zip_pack(files: &[(String, Vec<u8>)]) -> Result<Vec<u8>, String> {
    let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    for (name, bytes) in files {
        writer
            .start_file(name.as_str(), options)
            .map_err(|err| err.to_string())?;
        writer.write_all(bytes).map_err(|err| err.to_string())?;
    }
    writer
        .finish()
        .map(Cursor::into_inner)
        .map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_base::Amount;
    use kopek_reports::taxes::export::{ExportWarnings, KudirRow, TaxExportKind};
    use std::io::Read;

    fn data() -> TaxExportData {
        TaxExportData {
            kind: TaxExportKind::Kudir,
            year: 2026,
            as_of: "2026-11-26".into(),
            kudir: vec![KudirRow {
                number: 1,
                date: "2026-11-12".into(),
                document: Some("п/п № 418".into()),
                counterparty: None,
                comment: String::new(),
                income: Amount::from(80000),
            }],
            declaration: Vec::new(),
            operations: Vec::new(),
            warnings: ExportWarnings {
                no_document: 0,
                no_document_amount: Amount::ZERO,
                unsorted: 0,
                unsorted_amount: Amount::ZERO,
                year_open: true,
            },
            digest: String::new(),
        }
    }

    #[test]
    fn tax_files_xlsx_zip_and_windows_1251() {
        let book = export_xlsx(&data(), true).unwrap();
        assert!(book.starts_with(b"PK"), "an XLSX is a ZIP");
        let pack = zip_pack(&[
            ("КУДиР-2026.xlsx".into(), book.clone()),
            ("1c.txt".into(), b"x".to_vec()),
        ])
        .unwrap();
        let mut archive = zip::ZipArchive::new(Cursor::new(pack)).unwrap();
        assert_eq!(archive.len(), 2);
        let mut inside = Vec::new();
        archive
            .by_name("КУДиР-2026.xlsx")
            .unwrap()
            .read_to_end(&mut inside)
            .unwrap();
        assert_eq!(inside, book);
        assert_eq!(
            windows_1251("Сумма=1"),
            [0xD1, 0xF3, 0xEC, 0xEC, 0xE0, b'=', b'1']
        );
    }
}
