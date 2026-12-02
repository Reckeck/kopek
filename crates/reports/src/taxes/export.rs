//! Export data (redesign v3.5, ADR 07, decision 8; boards «Tax export — KUDiR preview», «USN declaration data»,
//! «self-employed register», «for accountant», «warnings»): the rows a file is made from. Writing the files is the app
//! layer's; Kopek prepares data and never files («Файл для подачи (XML) Kopek не делает»). Unsorted income is left out of
//! an export and named in its warnings (board «warnings»: «в доход не включено»).

use serde::{Deserialize, Serialize};

use kopek_base::Amount;
pub use kopek_model::TaxExportKind;

use super::usn_income::UsnIncomeBoard;

/// One business operation as an export reads it, in the tax currency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ExportOperation {
    pub id: String,
    /// `YYYY-MM-DD`.
    pub date: String,
    /// + income, − expense.
    pub amount: Amount,
    /// The asset and the amount as booked, when not the tax currency.
    pub currency: String,
    pub original: Amount,
    pub category: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub counterparty: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub document: Option<String>,
    pub comment: String,
    /// An income sorted as activity (or an expense); an unsorted income is `false`.
    pub sorted: bool,
    /// A company paid it (НПД).
    pub company: bool,
}

/// One row of КУДиР section I: «№ · дата · основание · доход».
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct KudirRow {
    pub number: u32,
    pub date: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub document: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub counterparty: Option<String>,
    pub comment: String,
    pub income: Amount,
}

/// A line of the УСН declaration summary: the code the board shows (the current form's numbering, to be checked for the
/// filing year) and its amount.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct DeclarationLine {
    pub code: String,
    pub amount: Amount,
}

/// «Замечания»: they do not forbid an export; the file carries them on a sheet of its own.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ExportWarnings {
    /// «доходов без документа»: the «основание» column stays empty.
    pub no_document: u32,
    pub no_document_amount: Amount,
    /// «поступление не разобрано»: left out of the export.
    pub unsorted: u32,
    pub unsorted_amount: Amount,
    /// «Год не закончен»: the data run to `as_of`.
    pub year_open: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxExportData {
    pub kind: TaxExportKind,
    pub year: i32,
    pub as_of: String,
    #[serde(default)]
    pub kudir: Vec<KudirRow>,
    #[serde(default)]
    pub declaration: Vec<DeclarationLine>,
    /// НПД register and the accountant's table: the operations themselves.
    #[serde(default)]
    pub operations: Vec<ExportOperation>,
    pub warnings: ExportWarnings,
    /// A digest of the rows: the history says «изменилось с выгрузки» when it differs.
    pub digest: String,
}

/// The activity income an export includes: sorted incomes of the year, by date.
fn included(operations: &[ExportOperation]) -> Vec<&ExportOperation> {
    let mut incomes: Vec<&ExportOperation> = operations
        .iter()
        .filter(|operation| operation.amount.is_positive() && operation.sorted)
        .collect();
    incomes.sort_by(|left, right| left.date.cmp(&right.date).then(left.id.cmp(&right.id)));
    incomes
}

pub fn kudir_rows(operations: &[ExportOperation]) -> Vec<KudirRow> {
    included(operations)
        .into_iter()
        .enumerate()
        .map(|(index, operation)| KudirRow {
            number: index as u32 + 1,
            date: operation.date.clone(),
            document: operation.document.clone(),
            counterparty: operation.counterparty.clone(),
            comment: operation.comment.clone(),
            income: operation.amount,
        })
        .collect()
}

/// The board's codes (amounts in whole roubles, as the form has them): 110–113 income, 120–123 rate, 130–133 tax, 140–143 contributions, 020/040/070/100 due.
pub fn declaration_lines(board: &UsnIncomeBoard) -> Vec<DeclarationLine> {
    let line = |code: &str, amount: Amount| DeclarationLine {
        code: code.into(),
        amount,
    };
    let mut lines = Vec::new();
    for (index, period) in board.periods.iter().enumerate() {
        lines.push(line(&format!("11{index}"), period.cumulative.round_tax()));
    }
    for index in 0..board.periods.len() {
        lines.push(line(&format!("12{index}"), board.rate));
    }
    for (index, period) in board.periods.iter().enumerate() {
        lines.push(line(&format!("13{index}"), period.tax.round_tax()));
    }
    for (index, period) in board.periods.iter().enumerate() {
        lines.push(line(&format!("14{index}"), period.reduction.round_tax()));
    }
    for (code, period) in ["020", "040", "070", "100"].iter().zip(&board.periods) {
        lines.push(line(code, period.due.round_tax()));
    }
    lines
}

pub fn export_warnings(operations: &[ExportOperation], year_open: bool) -> ExportWarnings {
    let incomes = operations
        .iter()
        .filter(|operation| operation.amount.is_positive());
    let sum = |chosen: &[&ExportOperation]| {
        chosen
            .iter()
            .fold(Amount::ZERO, |total, operation| total + operation.amount)
    };
    let no_document: Vec<&ExportOperation> = incomes
        .clone()
        .filter(|operation| operation.sorted && operation.document.is_none())
        .collect();
    let unsorted: Vec<&ExportOperation> = incomes.filter(|operation| !operation.sorted).collect();
    ExportWarnings {
        no_document: no_document.len() as u32,
        no_document_amount: sum(&no_document),
        unsorted: unsorted.len() as u32,
        unsorted_amount: sum(&unsorted),
        year_open,
    }
}

/// The rows an export of `kind` is made from (the digest is the caller's: it hashes the serialized rows).
pub fn export_rows(
    kind: TaxExportKind,
    operations: &[ExportOperation],
    board: Option<&UsnIncomeBoard>,
) -> (Vec<KudirRow>, Vec<DeclarationLine>, Vec<ExportOperation>) {
    match kind {
        TaxExportKind::Kudir => (kudir_rows(operations), Vec::new(), Vec::new()),
        TaxExportKind::UsnDeclaration => (
            Vec::new(),
            board.map(declaration_lines).unwrap_or_default(),
            Vec::new(),
        ),
        TaxExportKind::NpdRegister => (
            Vec::new(),
            Vec::new(),
            included(operations).into_iter().cloned().collect(),
        ),
        TaxExportKind::Accountant => {
            let mut all: Vec<ExportOperation> = operations.to_vec();
            all.sort_by(|left, right| left.date.cmp(&right.date).then(left.id.cmp(&right.id)));
            (Vec::new(), Vec::new(), all)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::taxes::usn_income::{PaidTax, TaxIncome, usn_income_board};
    use chrono::NaiveDate;
    use kopek_model::{TaxPaymentKind, TaxYear};

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn operation(
        id: &str,
        date: &str,
        raw: &str,
        document: Option<&str>,
        sorted: bool,
    ) -> ExportOperation {
        ExportOperation {
            id: id.into(),
            date: date.into(),
            amount: amount(raw),
            currency: "RUB".into(),
            original: amount(raw),
            category: "salary".into(),
            counterparty: Some("ООО «Ромашка»".into()),
            document: document.map(Into::into),
            comment: String::new(),
            sorted,
            company: true,
        }
    }

    #[test]
    fn tax_export_kudir_numbers_sorted_income_by_date_and_warns_about_the_rest() {
        let operations = [
            operation("b", "2026-11-24", "60000", None, true),
            operation("a", "2026-11-12", "80000", Some("п/п № 418"), true),
            operation("c", "2026-11-20", "15000", None, false),
            operation("d", "2026-11-21", "-3000", None, true),
        ];
        let rows = kudir_rows(&operations);
        assert_eq!(
            rows.iter()
                .map(|row| (row.number, row.income))
                .collect::<Vec<_>>(),
            [(1, amount("80000")), (2, amount("60000"))]
        );
        let warnings = export_warnings(&operations, true);
        assert_eq!(
            (warnings.no_document, warnings.no_document_amount),
            (1, amount("60000"))
        );
        assert_eq!(
            (warnings.unsorted, warnings.unsorted_amount),
            (1, amount("15000")),
            "в доход не включено"
        );
        assert!(warnings.year_open);
    }

    #[test]
    fn tax_export_declaration_lines_are_whole_roubles() {
        let board = usn_income_board(
            2026,
            &TaxYear::built_in(2026),
            &[TaxIncome {
                date: NaiveDate::from_ymd_opt(2026, 2, 10).unwrap(),
                amount: amount("1000008.60"),
            }],
            &[],
            Amount::ZERO,
        );
        let lines = declaration_lines(&board);
        let of = |code: &str| lines.iter().find(|line| line.code == code).unwrap().amount;
        assert_eq!(of("110"), amount("1000009"));
        assert_eq!(of("130"), amount("60001"), "6 % is 60 000.516");
    }

    #[test]
    fn tax_export_declaration_lines_of_the_board() {
        let day = |raw: &str| NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap();
        let incomes = [
            ("2026-02-10", "360000"),
            ("2026-05-10", "420000"),
            ("2026-08-10", "400000"),
            ("2026-11-10", "320000"),
        ]
        .map(|(date, raw)| TaxIncome {
            date: day(date),
            amount: amount(raw),
        });
        let paid = [PaidTax {
            kind: TaxPaymentKind::UsnAdvance,
            year: 2026,
            part: Some(3),
            date: day("2026-10-27"),
            amount: amount("13410"),
        }];
        let board = usn_income_board(
            2026,
            &TaxYear::built_in(2026),
            &incomes,
            &paid,
            Amount::ZERO,
        );
        let lines = declaration_lines(&board);
        let of = |code: &str| lines.iter().find(|line| line.code == code).unwrap().amount;
        assert_eq!(of("113"), amount("1500000"));
        assert_eq!(of("121"), amount("6"));
        assert_eq!(of("132"), amount("70800"));
        assert_eq!(
            of("141"),
            amount("46800"),
            "взносы к вычету: no more than the tax"
        );
        assert_eq!(of("143"), amount("57390"));
        assert_eq!(of("070"), amount("13410"));
        assert_eq!(of("100"), amount("19200"));
    }
}
