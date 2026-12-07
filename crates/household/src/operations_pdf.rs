//! «Отчёт для печати» of the operations list: what a filter keeps, on A4 pages — the title, the period and the
//! filter's conditions, income, expense and net in the base currency, the spending by category, then the operations
//! as a table whose header repeats on every page, and the page numbers. Drawn with the documents' sheet
//! (`pdf_sheet`), so Cyrillic and Georgian render from the embedded Noto subsets.

use chrono::NaiveDate;
use kopek_base::Amount;

use crate::pdf_sheet::{MARGIN, Sheet, write_pdf};

/// One operation of the table.
#[derive(Debug, Clone, PartialEq)]
pub struct OperationRow {
    /// The local day.
    pub date: NaiveDate,
    /// The comment, else whom it was with; may be empty.
    pub description: String,
    pub category: String,
    /// The account, or «from › to» for a move.
    pub account: String,
    /// Signed: what came in is positive, what went out negative; a move (`moved`) is shown unsigned.
    pub amount: Amount,
    /// A move or a conversion between the user's own accounts: neither income nor spending, so no sign.
    pub moved: bool,
    /// The currency or asset of `amount`, as written (`rub`, `BTC`).
    pub currency: String,
}

/// What the report says, already worked out: the renderer only lays it out.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct OperationsReport {
    /// `ru` or `en`; anything else reads as `en`.
    pub language: String,
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
    /// The filter's conditions as the export sheet names them («Продукты, «такси»»); empty when none.
    pub conditions: String,
    pub base_currency: String,
    pub income: Amount,
    /// Positive: what went out.
    pub expense: Amount,
    /// Spending categories by what went out, largest first.
    pub categories: Vec<(String, Amount)>,
    /// Oldest first.
    pub rows: Vec<OperationRow>,
    /// Operations left out of the totals for want of a rate.
    pub unpriced: u32,
}

struct Labels {
    title: &'static str,
    period: &'static str,
    all_time: &'static str,
    since: &'static str,
    until: &'static str,
    conditions: &'static str,
    count: &'static str,
    income: &'static str,
    expense: &'static str,
    net: &'static str,
    unpriced: &'static str,
    by_category: &'static str,
    no_spending: &'static str,
    operations: &'static str,
    nothing: &'static str,
    date: &'static str,
    description: &'static str,
    category: &'static str,
    account: &'static str,
    amount: &'static str,
    page: &'static str,
    of: &'static str,
}

const RU: Labels = Labels {
    title: "Операции",
    period: "Период",
    all_time: "за всё время",
    since: "с",
    until: "по",
    conditions: "Условия",
    count: "Операций",
    income: "Доходы",
    expense: "Расходы",
    net: "Итого",
    unpriced: "Без курса, не вошли в итоги",
    by_category: "Расходы по категориям",
    no_spending: "Расходов нет",
    operations: "Список операций",
    nothing: "Операций нет",
    date: "Дата",
    description: "Описание",
    category: "Категория",
    account: "Счёт",
    amount: "Сумма",
    page: "Стр.",
    of: "из",
};

const EN: Labels = Labels {
    title: "Operations",
    period: "Period",
    all_time: "all time",
    since: "from",
    until: "to",
    conditions: "Conditions",
    count: "Operations",
    income: "Income",
    expense: "Expense",
    net: "Net",
    unpriced: "Without a rate, left out of the totals",
    by_category: "Expense by category",
    no_spending: "No expense",
    operations: "Operations",
    nothing: "No operations",
    date: "Date",
    description: "Description",
    category: "Category",
    account: "Account",
    amount: "Amount",
    page: "Page",
    of: "of",
};

/// An amount at most two decimals (more when two would hide it: `0.00042 BTC`), thousands apart.
pub fn money_text(amount: Amount, ru: bool) -> String {
    let rounded = if amount.round(2).is_zero() && !amount.is_zero() {
        amount.0.normalize().to_string()
    } else {
        format!("{:.2}", amount.0.round_dp(2))
    };
    let (sign, digits) = rounded
        .strip_prefix('-')
        .map_or(("", rounded.as_str()), |rest| ("−", rest));
    let (whole, fraction) = digits.split_once('.').unwrap_or((digits, ""));
    let mut grouped = String::new();
    for (index, digit) in whole.chars().enumerate() {
        if index > 0 && (whole.len() - index) % 3 == 0 {
            grouped.push('\u{a0}');
        }
        grouped.push(digit);
    }
    let point = if ru { ',' } else { '.' };
    if fraction.is_empty() {
        format!("{sign}{grouped}")
    } else {
        format!("{sign}{grouped}{point}{fraction}")
    }
}

fn day_text(date: NaiveDate, ru: bool) -> String {
    if ru {
        date.format("%d.%m.%Y").to_string()
    } else {
        date.format("%Y-%m-%d").to_string()
    }
}

fn with_currency(amount: Amount, currency: &str, ru: bool) -> String {
    format!("{} {}", money_text(amount, ru), currency.to_uppercase())
}

/// `+1 000,00 RUB` for income, `−…` for spending, no sign for zero.
fn signed(amount: Amount, currency: &str, ru: bool) -> String {
    let text = with_currency(amount, currency, ru);
    if amount.is_positive() {
        format!("+{text}")
    } else {
        text
    }
}

const BODY: f32 = 8.5;
const ROW: f32 = 14.0;
const MUTED: f32 = 0.42;
/// The table's columns: left edges, the amount's right edge last.
const DATE_X: f32 = MARGIN;
const DESCRIPTION_X: f32 = MARGIN + 54.0;
const CATEGORY_X: f32 = MARGIN + 216.0;
const ACCOUNT_X: f32 = MARGIN + 312.0;
const AMOUNT_LEFT: f32 = MARGIN + 400.0;

struct Table<'labels> {
    text: &'labels Labels,
    right: f32,
}

impl Table<'_> {
    fn header(&self, sheet: &mut Sheet) {
        sheet.gray(0.93);
        sheet.band(MARGIN - 4.0, self.right + 4.0, 10.0, 5.0);
        sheet.gray(MUTED);
        sheet.text_at(DATE_X, self.text.date, 8.0, true);
        sheet.text_at(DESCRIPTION_X, self.text.description, 8.0, true);
        sheet.text_at(CATEGORY_X, self.text.category, 8.0, true);
        sheet.text_at(ACCOUNT_X, self.text.account, 8.0, true);
        sheet.right(self.right, self.text.amount, 8.0, true);
        sheet.gray(0.0);
        sheet.gap(ROW + 2.0);
    }

    fn row(&self, sheet: &mut Sheet, index: usize, row: &OperationRow, ru: bool) {
        if sheet.room() < ROW {
            sheet.new_page();
            self.header(sheet);
        }
        if index % 2 == 1 {
            sheet.gray(0.97);
            sheet.band(MARGIN - 4.0, self.right + 4.0, 9.5, 4.5);
            sheet.gray(0.0);
        }
        let cell =
            |sheet: &Sheet, text: &str, width: f32| sheet.fit(text, BODY, false, width - 6.0);
        let date = day_text(row.date, ru);
        sheet.text_at(DATE_X, &date, BODY, false);
        let description = cell(sheet, &row.description, CATEGORY_X - DESCRIPTION_X);
        sheet.text_at(DESCRIPTION_X, &description, BODY, false);
        let category = cell(sheet, &row.category, ACCOUNT_X - CATEGORY_X);
        sheet.text_at(CATEGORY_X, &category, BODY, false);
        let account = cell(sheet, &row.account, AMOUNT_LEFT - ACCOUNT_X);
        sheet.text_at(ACCOUNT_X, &account, BODY, false);
        let amount = if row.moved {
            with_currency(row.amount.abs(), &row.currency, ru)
        } else {
            signed(row.amount, &row.currency, ru)
        };
        let amount = sheet.fit(&amount, BODY, false, self.right - AMOUNT_LEFT);
        sheet.right(self.right, &amount, BODY, false);
        sheet.gap(ROW);
    }
}

fn period_text(report: &OperationsReport, text: &Labels, ru: bool) -> String {
    let span = match (report.from, report.to) {
        (Some(from), Some(to)) => format!("{} — {}", day_text(from, ru), day_text(to, ru)),
        (Some(from), None) => format!("{} {}", text.since, day_text(from, ru)),
        (None, Some(to)) => format!("{} {}", text.until, day_text(to, ru)),
        (None, None) => text.all_time.to_owned(),
    };
    format!("{}: {span}", text.period)
}

fn totals(sheet: &mut Sheet, report: &OperationsReport, text: &Labels, ru: bool) {
    let column = (sheet.width - 2.0 * MARGIN) / 3.0;
    let base = &report.base_currency;
    let cells = [
        (text.income, signed(report.income, base, ru)),
        (text.expense, signed(-report.expense, base, ru)),
        (text.net, signed(report.income - report.expense, base, ru)),
    ];
    sheet.gray(MUTED);
    for (index, (label, _)) in cells.iter().enumerate() {
        sheet.text_at(MARGIN + column * index as f32, label, 9.0, false);
    }
    sheet.gray(0.0);
    sheet.gap(17.0);
    for (index, (_, value)) in cells.iter().enumerate() {
        let fitted = sheet.fit(value, 13.0, true, column - 8.0);
        sheet.text_at(MARGIN + column * index as f32, &fitted, 13.0, true);
    }
    sheet.gap(16.0);
    if report.unpriced > 0 {
        sheet.gray(MUTED);
        sheet.text_at(
            MARGIN,
            &format!("{}: {}", text.unpriced, report.unpriced),
            8.5,
            false,
        );
        sheet.gray(0.0);
        sheet.gap(12.0);
    }
}

fn by_category(sheet: &mut Sheet, report: &OperationsReport, text: &Labels, ru: bool) {
    let right = sheet.width - MARGIN;
    sheet.text_at(MARGIN, text.by_category, 11.0, true);
    sheet.gap(6.0);
    sheet.rule(MARGIN, right);
    sheet.gap(13.0);
    if report.categories.is_empty() {
        sheet.gray(MUTED);
        sheet.text_at(MARGIN, text.no_spending, 9.0, false);
        sheet.gray(0.0);
        sheet.gap(ROW);
    }
    for (name, spent) in &report.categories {
        if sheet.room() < ROW {
            sheet.new_page();
        }
        let share = if report.expense.is_positive() {
            (*spent * Amount::from(100u32) / report.expense)
                .round(0)
                .to_string()
        } else {
            "0".into()
        };
        let name = sheet.fit(name, 9.0, false, right - MARGIN - 170.0);
        sheet.text_at(MARGIN, &name, 9.0, false);
        sheet.gray(MUTED);
        sheet.right(right - 110.0, &format!("{share}%"), 9.0, false);
        sheet.gray(0.0);
        sheet.right(
            right,
            &with_currency(*spent, &report.base_currency, ru),
            9.0,
            false,
        );
        sheet.gap(ROW);
    }
    sheet.gap(14.0);
}

/// The report's PDF on A4.
pub fn render_operations_pdf(report: &OperationsReport) -> Result<Vec<u8>, String> {
    let ru = report.language == "ru";
    let text = if ru { &RU } else { &EN };
    let mut sheet = Sheet::new(595.0, 842.0)?;
    let right = sheet.width - MARGIN;
    sheet.text_at(MARGIN, text.title, 20.0, true);
    sheet.gap(22.0);
    sheet.text_at(MARGIN, &period_text(report, text, ru), 10.0, false);
    sheet.gap(14.0);
    sheet.gray(MUTED);
    if !report.conditions.trim().is_empty() {
        sheet.paragraph(
            &format!("{}: {}", text.conditions, report.conditions.trim()),
            9.0,
            false,
        );
    }
    sheet.text_at(
        MARGIN,
        &format!("{}: {}", text.count, report.rows.len()),
        9.0,
        false,
    );
    sheet.gray(0.0);
    sheet.gap(26.0);
    totals(&mut sheet, report, text, ru);
    sheet.gap(10.0);
    by_category(&mut sheet, report, text, ru);
    if sheet.room() < 4.0 * ROW {
        sheet.new_page();
    }
    sheet.text_at(MARGIN, text.operations, 11.0, true);
    sheet.gap(18.0);
    let table = Table { text, right };
    table.header(&mut sheet);
    if report.rows.is_empty() {
        sheet.gray(MUTED);
        sheet.text_at(MARGIN, text.nothing, 9.0, false);
        sheet.gray(0.0);
    }
    for (index, row) in report.rows.iter().enumerate() {
        table.row(&mut sheet, index, row, ru);
    }
    sheet.each_page(|sheet, index, count| {
        sheet.gray(MUTED);
        sheet.text_at(MARGIN, &format!("Kopek · {}", text.title), 8.0, false);
        sheet.right(
            right,
            &format!("{} {} {} {count}", text.page, index + 1, text.of),
            8.0,
            false,
        );
        sheet.gray(0.0);
    });
    write_pdf(sheet)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pdf_sheet::checks::{assert_structurally_valid, page_count};

    fn row(day: u32, amount: &str) -> OperationRow {
        OperationRow {
            date: NaiveDate::from_ymd_opt(2026, 11, day % 28 + 1).unwrap(),
            description: "Продукты на неделю, рынок у дома и ещё длинный комментарий".into(),
            category: "Продукты".into(),
            account: "Карта Т-Банк".into(),
            amount: Amount::parse(amount).unwrap(),
            currency: "rub".into(),
            moved: false,
        }
    }

    fn report(rows: usize) -> OperationsReport {
        OperationsReport {
            language: "ru".into(),
            from: NaiveDate::from_ymd_opt(2026, 11, 1),
            to: NaiveDate::from_ymd_opt(2026, 11, 30),
            conditions: "Продукты, «рынок»".into(),
            base_currency: "rub".into(),
            income: Amount::parse("120000").unwrap(),
            expense: Amount::parse("45210.5").unwrap(),
            categories: vec![
                ("Продукты".into(), Amount::parse("30000").unwrap()),
                ("Транспорт".into(), Amount::parse("15210.5").unwrap()),
            ],
            rows: (0..rows)
                .map(|index| row(u32::try_from(index).unwrap(), "-1234.5"))
                .collect(),
            unpriced: 0,
        }
    }

    #[test]
    fn a_report_writes_a_structurally_valid_pdf_with_cyrillic() {
        let bytes = render_operations_pdf(&report(12)).unwrap();
        assert_structurally_valid(&bytes);
        assert_eq!(page_count(&bytes), 1);
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("KOPDOC+NotoSans-Regular") && text.contains("KOPDOC+NotoSans-Bold"));
    }

    #[test]
    fn a_long_list_runs_over_pages() {
        let bytes = render_operations_pdf(&report(400)).unwrap();
        assert_structurally_valid(&bytes);
        // About fifty rows a page.
        let pages = page_count(&bytes);
        assert!((7..=10).contains(&pages), "{pages} pages");
    }

    #[test]
    fn an_empty_report_in_english_is_one_page() {
        let bytes = render_operations_pdf(&OperationsReport {
            language: "en".into(),
            base_currency: "usd".into(),
            ..OperationsReport::default()
        })
        .unwrap();
        assert_structurally_valid(&bytes);
        assert_eq!(page_count(&bytes), 1);
    }

    #[test]
    fn every_letter_the_report_prints_has_a_glyph() {
        let sheet = Sheet::new(595.0, 842.0).unwrap();
        for text in [&RU, &EN].map(|labels| {
            [
                labels.title,
                labels.period,
                labels.all_time,
                labels.since,
                labels.until,
                labels.conditions,
                labels.count,
                labels.income,
                labels.expense,
                labels.net,
                labels.unpriced,
                labels.by_category,
                labels.no_spending,
                labels.operations,
                labels.nothing,
                labels.date,
                labels.description,
                labels.category,
                labels.account,
                labels.amount,
                labels.page,
                labels.of,
            ]
            .join(" ")
        }) {
            assert!(sheet.covers(&text), "{text}");
        }
        assert!(sheet.covers("−+…›—·%«»№0123456789"));
    }

    #[test]
    fn money_is_grouped_with_the_locale_point() {
        assert_eq!(
            money_text(Amount::parse("-1234567.891").unwrap(), true),
            "−1\u{a0}234\u{a0}567,89"
        );
        assert_eq!(
            money_text(Amount::parse("15000").unwrap(), false),
            "15\u{a0}000.00"
        );
        assert_eq!(
            money_text(Amount::parse("0.00042").unwrap(), false),
            "0.00042"
        );
    }
}
