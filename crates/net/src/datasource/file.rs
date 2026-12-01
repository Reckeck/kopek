//! CSV and XLSX files as rows of text cells.

use std::io::Cursor;

use calamine::{Data, Reader};
use chrono::{Duration, NaiveDate};

use kopek_model::FileFormat;

/// The rows of the file; `sheet` picks an XLSX sheet by name (empty: the first).
pub(crate) fn rows(
    format: FileFormat,
    sheet: &str,
    body: &[u8],
) -> Result<Vec<Vec<String>>, String> {
    match format {
        FileFormat::Csv => csv_rows(body),
        FileFormat::Xlsx => xlsx_rows(sheet, body),
    }
}

fn csv_rows(body: &[u8]) -> Result<Vec<Vec<String>>, String> {
    let text = String::from_utf8_lossy(body);
    let text = text.trim_start_matches('\u{feff}');
    let first_line = text.lines().next().unwrap_or_default();
    // Russian exports separate by `;` because `,` is the decimal mark.
    let delimiter = b";\t,"
        .iter()
        .copied()
        .max_by_key(|delimiter| first_line.bytes().filter(|byte| byte == delimiter).count());
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .delimiter(delimiter.unwrap_or(b','))
        .from_reader(text.as_bytes());
    reader
        .records()
        .map(|record| {
            record
                .map(|cells| cells.iter().map(str::to_string).collect())
                .map_err(|err| format!("bad CSV: {err}"))
        })
        .collect()
}

/// Most rows, columns and cells of a sheet, and bytes the zip may unpack to.
const MAX_XLSX_ROWS: u32 = 100_000;
const MAX_XLSX_COLUMNS: u32 = 512;
const MAX_XLSX_CELLS: u64 = 1_000_000;
const MAX_XLSX_UNPACKED_BYTES: usize = 64 * 1024 * 1024;

fn too_big(what: &str) -> String {
    format!("INVALID_INPUT: the spreadsheet is too large ({what})")
}

/// Largest legacy `.xls` (not a zip) that is opened.
const MAX_XLS_BYTES: usize = 20 * 1024 * 1024;

/// Picks the reader by content: an OOXML workbook streams under the caps;
/// `.ods` (another zip) and legacy `.xls` open the way they always did, behind
/// a size check and the same caps on the range they produce.
fn xlsx_rows(sheet: &str, body: &[u8]) -> Result<Vec<Vec<String>>, String> {
    if body.starts_with(b"PK") {
        check_unpacked_size(body)?;
        if contains(body, b"xl/workbook.xml") {
            return streamed_rows(sheet, body);
        }
    } else if body.len() > MAX_XLS_BYTES {
        return Err(too_big("file size"));
    }
    legacy_rows(sheet, body)
}

fn contains(body: &[u8], needle: &[u8]) -> bool {
    body.windows(needle.len()).any(|window| window == needle)
}

fn sheet_named(names: &[String], sheet: &str) -> Result<String, String> {
    if sheet.trim().is_empty() {
        names.first().cloned()
    } else {
        names
            .iter()
            .find(|name| name.trim().eq_ignore_ascii_case(sheet.trim()))
            .cloned()
    }
    .ok_or_else(|| format!("no sheet «{sheet}»"))
}

/// `.ods` and `.xls` through calamine's dense range. Residual risk: calamine
/// builds that range before the caps can look at it, so a crafted `.ods`/`.xls`
/// may still allocate; the size checks above bound the input, not the range.
fn legacy_rows(sheet: &str, body: &[u8]) -> Result<Vec<Vec<String>>, String> {
    let mut book = calamine::open_workbook_auto_from_rs(Cursor::new(body))
        .map_err(|err| format!("bad XLSX: {err}"))?;
    let name = sheet_named(&book.sheet_names(), sheet)?;
    let range = book
        .worksheet_range(&name)
        .map_err(|err| format!("bad XLSX sheet: {err}"))?;
    let (height, width) = range.get_size();
    let (end_row, end_column) = range.end().unwrap_or((0, 0));
    check_extent(end_row, end_column, (height as u64) * (width as u64))?;
    Ok(range
        .rows()
        .map(|cells| cells.iter().map(cell_text).collect())
        .collect())
}

fn streamed_rows(sheet: &str, body: &[u8]) -> Result<Vec<Vec<String>>, String> {
    let mut book =
        calamine::Xlsx::new(Cursor::new(body)).map_err(|err| format!("bad XLSX: {err}"))?;
    let name = sheet_named(&book.sheet_names(), sheet)?;
    let mut reader = book
        .worksheet_cells_reader(&name)
        .map_err(|err| format!("bad XLSX sheet: {err}"))?;
    let declared = reader.dimensions();
    check_extent(declared.end.0, declared.end.1, declared.len())?;
    let mut table: Vec<Vec<String>> = Vec::new();
    let mut cells = 0_u64;
    while let Some(cell) = reader
        .next_cell()
        .map_err(|err| format!("bad XLSX sheet: {err}"))?
    {
        let (row, column) = cell.get_position();
        cells += 1;
        check_extent(row, column, cells)?;
        let (row, column) = (row as usize, column as usize);
        if table.len() <= row {
            table.resize_with(row + 1, Vec::new);
        }
        let line = &mut table[row];
        if line.len() <= column {
            line.resize(column + 1, String::new());
        }
        line[column] = cell_text(&Data::from(cell.get_value().clone()));
    }
    Ok(table)
}

fn check_extent(last_row: u32, last_column: u32, cells: u64) -> Result<(), String> {
    if last_row >= MAX_XLSX_ROWS {
        return Err(too_big("rows"));
    }
    if last_column >= MAX_XLSX_COLUMNS {
        return Err(too_big("columns"));
    }
    if cells > MAX_XLSX_CELLS {
        return Err(too_big("cells"));
    }
    Ok(())
}

/// Refuses a zip whose central directory declares more unpacked bytes than
/// [`MAX_XLSX_UNPACKED_BYTES`] (a decompression bomb is a few kilobytes).
fn check_unpacked_size(body: &[u8]) -> Result<(), String> {
    const END_SIGNATURE: [u8; 4] = [0x50, 0x4b, 0x05, 0x06];
    const ENTRY_SIGNATURE: [u8; 4] = [0x50, 0x4b, 0x01, 0x02];
    let word = |at: usize| {
        body.get(at..at + 4)
            .map(|bytes| u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize)
    };
    let half = |at: usize| {
        body.get(at..at + 2)
            .map(|bytes| u16::from_le_bytes([bytes[0], bytes[1]]) as usize)
    };
    let Some(end) = body.windows(4).rposition(|window| window == END_SIGNATURE) else {
        return Ok(());
    };
    let (Some(count), Some(mut at)) = (half(end + 10), word(end + 16)) else {
        return Ok(());
    };
    let mut total = 0_usize;
    for _ in 0..count {
        if body.get(at..at + 4) != Some(&ENTRY_SIGNATURE[..]) {
            return Ok(());
        }
        let (Some(size), Some(name), Some(extra), Some(comment)) =
            (word(at + 24), half(at + 28), half(at + 30), half(at + 32))
        else {
            return Ok(());
        };
        total = total.saturating_add(size);
        if total > MAX_XLSX_UNPACKED_BYTES {
            return Err(too_big("unpacked size"));
        }
        at += 46 + name + extra + comment;
    }
    Ok(())
}

/// A cell as text; a date cell becomes `YYYY-MM-DD` so «by date» works.
fn cell_text(cell: &Data) -> String {
    match cell {
        Data::DateTime(date_time) => serial_date(date_time.as_f64())
            .map(|date| date.format("%Y-%m-%d").to_string())
            .unwrap_or_default(),
        Data::Empty | Data::Error(_) => String::new(),
        other => other.to_string(),
    }
}

/// An Excel day number (1900 system) as a date.
fn serial_date(serial: f64) -> Option<NaiveDate> {
    if !serial.is_finite() || serial < 1.0 {
        return None;
    }
    let days = format!("{:.0}", serial.floor()).parse::<i64>().ok()?;
    NaiveDate::from_ymd_opt(1899, 12, 30)?.checked_add_signed(Duration::days(days))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn csv_guesses_the_delimiter() {
        let semicolon = rows(FileFormat::Csv, "", "\u{feff}a;b\n1;2,5\n".as_bytes()).unwrap();
        assert_eq!(semicolon, vec![vec!["a", "b"], vec!["1", "2,5"]]);
        let comma = rows(FileFormat::Csv, "", b"a,b\n1,\"2,5\"\n").unwrap();
        assert_eq!(comma[1], vec!["1", "2,5"]);
    }

    #[test]
    fn excel_serial_dates() {
        assert_eq!(serial_date(46_295.0), NaiveDate::from_ymd_opt(2026, 9, 30));
        assert_eq!(serial_date(0.0), None);
    }

    #[test]
    fn xlsx_reads_a_named_sheet_with_every_cell_kind() {
        let rows = xlsx_rows(" budget ", include_bytes!("fixtures/sample.xlsx")).unwrap();
        assert_eq!(
            rows,
            [
                ["date", "name", "amount"],
                ["2023-03-15", "Кафе", "1234.5"],
                ["2023-03-16", "", "7"],
            ]
        );
    }

    fn crafted_xlsx(sheet_xml: &str) -> Vec<u8> {
        use std::io::Write;
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default();
        let parts = [
            (
                "[Content_Types].xml",
                r#"<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>"#,
            ),
            (
                "_rels/.rels",
                r#"<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>"#,
            ),
            (
                "xl/workbook.xml",
                r#"<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>"#,
            ),
            (
                "xl/_rels/workbook.xml.rels",
                r#"<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>"#,
            ),
            ("xl/worksheets/sheet1.xml", sheet_xml),
        ];
        for (name, body) in parts {
            zip.start_file(name, options).unwrap();
            zip.write_all(body.as_bytes()).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    fn sheet(dimension: &str, rows: &str) -> String {
        format!(
            r#"<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="{dimension}"/><sheetData>{rows}</sheetData></worksheet>"#
        )
    }

    #[test]
    fn crafted_small_xlsx_reads() {
        let body = crafted_xlsx(&sheet(
            "A1:B1",
            r#"<row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="B1"><v>2</v></c></row>"#,
        ));
        assert_eq!(rows(FileFormat::Xlsx, "", &body).unwrap(), [["a", "2"]]);
    }

    #[test]
    fn a_declared_dimension_bomb_is_refused() {
        let body = crafted_xlsx(&sheet("A1:XFD1048576", ""));
        let err = rows(FileFormat::Xlsx, "", &body).unwrap_err();
        assert!(err.starts_with("INVALID_INPUT: "), "{err}");
    }

    #[test]
    fn far_apart_cells_are_refused_before_a_huge_range_is_built() {
        let body = crafted_xlsx(&sheet(
            "A1:B2",
            r#"<row r="1"><c r="A1"><v>1</v></c></row><row r="1048576"><c r="XFD1048576"><v>1</v></c></row>"#,
        ));
        let err = rows(FileFormat::Xlsx, "", &body).unwrap_err();
        assert!(err.starts_with("INVALID_INPUT: "), "{err}");
    }

    #[test]
    fn too_many_declared_bytes_inside_the_zip_are_refused() {
        let filler = " ".repeat(MAX_XLSX_UNPACKED_BYTES + 1);
        let body = crafted_xlsx(&sheet("A1:A1", &filler));
        assert!(body.len() < 1_000_000, "the crafted file stays small");
        let err = rows(FileFormat::Xlsx, "", &body).unwrap_err();
        assert!(err.starts_with("INVALID_INPUT: "), "{err}");
    }

    fn crafted_ods() -> Vec<u8> {
        use std::io::Write;
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let stored = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored);
        zip.start_file("mimetype", stored).unwrap();
        zip.write_all(b"application/vnd.oasis.opendocument.spreadsheet")
            .unwrap();
        zip.start_file(
            "META-INF/manifest.xml",
            zip::write::SimpleFileOptions::default(),
        )
        .unwrap();
        zip.write_all(br#"<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"/>"#)
            .unwrap();
        zip.start_file("content.xml", zip::write::SimpleFileOptions::default())
            .unwrap();
        zip.write_all(
            br#"<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" office:version="1.2"><office:body><office:spreadsheet><table:table table:name="S"><table:table-row><table:table-cell office:value-type="string"><text:p>a</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="2"><text:p>2</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>"#,
        )
        .unwrap();
        zip.finish().unwrap().into_inner()
    }

    #[test]
    fn an_ods_still_reads() {
        assert_eq!(
            rows(FileFormat::Xlsx, "", &crafted_ods()).unwrap(),
            [["a", "2"]]
        );
    }

    #[test]
    fn an_oversized_legacy_file_is_refused() {
        let body = vec![0xD0; MAX_XLS_BYTES + 1];
        let err = rows(FileFormat::Xlsx, "", &body).unwrap_err();
        assert!(err.starts_with("INVALID_INPUT: "), "{err}");
    }

    #[test]
    fn broken_xlsx_is_an_error() {
        assert!(rows(FileFormat::Xlsx, "", b"not a zip").is_err());
    }
}
