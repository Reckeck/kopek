//! УСН «Доходы − расходы» (board «Tax board — USN 15»): the tax at the year's rate on income less the accepted
//! expenses, never below the minimum tax (a percent of income). An expense is accepted when it is deductible and has
//! a document, or when it pays the contributions; the others are listed («Без документа», «Не из перечня»). The
//! advances are cumulative by quarter on the income less the accepted expenses so far, the year pays the rest. The
//! 1 % contribution is counted on income less those expenses (КС 27-П). The rates are the year's values (built-in
//! values until the user edits them).

use chrono::Datelike;
use serde::{Deserialize, Serialize};

use super::tax_percent;
use super::usn_income::{
    PaidTax, TaxIncome, advance_date, extra_contribution, paid_sum, positive, quarter_of,
};
use kopek_base::Amount;
use kopek_model::{TaxPaymentKind, TaxYear};

/// How a business expense stands for the tax.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum ExpenseStanding {
    /// «Приняты к вычету»: deductible with a document, or a contribution paid.
    Accepted,
    /// «Без документа»: deductible, no document attached.
    NoDocument,
    /// «Не из перечня»: not deductible.
    NotListed,
}

/// One business expense of the year, in the tax currency.
#[derive(Debug, Clone, PartialEq)]
pub struct TaxExpense {
    pub date: chrono::NaiveDate,
    pub amount: Amount,
    pub standing: ExpenseStanding,
}

/// A group of expenses: how many and how much.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ExpenseGroup {
    pub count: u32,
    pub amount: Amount,
}

/// One cumulative period: I квартал, Полугодие, 9 месяцев, Год.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UsnExpensePeriod {
    /// 1…4: the quarter the period ends with.
    pub quarter: u8,
    /// Income and accepted expenses from the start of the year to the end of the quarter.
    pub cumulative_income: Amount,
    pub cumulative_expenses: Amount,
    /// Rate × (income − expenses); for the year, never below the minimum tax.
    pub tax: Amount,
    /// Due for this period: the tax less what earlier periods were due, never below zero.
    pub due: Amount,
    /// `YYYY-MM-DD`: an advance the `advance_day` of the month after the quarter; the year's tax `tax_due`.
    pub due_date: String,
    /// Paid against this period (tagged payments).
    pub paid: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UsnExpenseBoard {
    pub year: i32,
    pub rate: Amount,
    pub income: Amount,
    pub accepted: ExpenseGroup,
    pub no_document: ExpenseGroup,
    pub not_listed: ExpenseGroup,
    /// «База»: income − accepted, never below zero.
    pub base: Amount,
    /// «Налог 15 %»: rate × base.
    pub tax: Amount,
    /// «Минимальный налог · 1 %»: the minimum rate × income.
    pub minimum: Amount,
    /// The larger of the two: what is due for the year.
    pub payable: Amount,
    /// «Прикрепите — налог станет меньше на …»: rate × the expenses without a document.
    pub document_saving: Amount,
    /// The advances of the three quarters and the year.
    #[serde(default)]
    pub periods: Vec<UsnExpensePeriod>,
    /// «Уплачено авансом»: tagged advances of the year.
    #[serde(default)]
    pub advances_paid: Amount,
    /// «Осталось за год»: payable − advances − the year's payments, never below zero.
    #[serde(default)]
    pub left: Amount,
    /// «1 % сверх 300 000 ₽»: on income − accepted expenses, capped like the УСН «Доходы» one.
    #[serde(default)]
    pub extra_contribution: Amount,
}

fn group(expenses: &[&TaxExpense], standing: ExpenseStanding) -> ExpenseGroup {
    let chosen = expenses
        .iter()
        .filter(|expense| expense.standing == standing);
    ExpenseGroup {
        count: chosen.clone().count() as u32,
        amount: chosen.fold(Amount::ZERO, |sum, expense| sum + expense.amount),
    }
}

/// The four cumulative periods of `year`; the year's due is `payable` less the advances due before it.
fn periods_of(
    year: i32,
    values: &TaxYear,
    incomes: &[&TaxIncome],
    expenses: &[&TaxExpense],
    payable: Amount,
    payments: &[PaidTax],
) -> Vec<UsnExpensePeriod> {
    let mut due_before = Amount::ZERO;
    (1..=4u8)
        .map(|quarter| {
            let cumulative_income = incomes
                .iter()
                .filter(|item| quarter_of(item.date) <= quarter)
                .fold(Amount::ZERO, |sum, item| sum + item.amount);
            let cumulative_expenses = expenses
                .iter()
                .filter(|item| {
                    item.standing == ExpenseStanding::Accepted && quarter_of(item.date) <= quarter
                })
                .fold(Amount::ZERO, |sum, item| sum + item.amount);
            let base = positive(cumulative_income - cumulative_expenses);
            let tax = if quarter == 4 {
                payable
            } else {
                tax_percent(values.usn_expense_rate, base)
            };
            let due = positive(tax - due_before);
            due_before += due;
            let (due_date, kind) = if quarter == 4 {
                (values.tax_due.in_year(year), TaxPaymentKind::UsnYear)
            } else {
                (
                    advance_date(year, quarter, values.advance_day),
                    TaxPaymentKind::UsnAdvance,
                )
            };
            let paid = paid_sum(payments, year, |payment| {
                payment.kind == kind && (quarter == 4 || payment.part == Some(quarter))
            });
            UsnExpensePeriod {
                quarter,
                cumulative_income,
                cumulative_expenses,
                tax,
                due,
                due_date,
                paid,
            }
        })
        .collect()
}

pub fn usn_expense_board(
    year: i32,
    values: &TaxYear,
    incomes: &[TaxIncome],
    expenses: &[TaxExpense],
    payments: &[PaidTax],
) -> UsnExpenseBoard {
    let of_year_incomes: Vec<&TaxIncome> = incomes
        .iter()
        .filter(|item| item.date.year() == year)
        .collect();
    let income = of_year_incomes
        .iter()
        .fold(Amount::ZERO, |sum, item| sum + item.amount);
    let of_year: Vec<&TaxExpense> = expenses
        .iter()
        .filter(|expense| expense.date.year() == year)
        .collect();
    let accepted = group(&of_year, ExpenseStanding::Accepted);
    let no_document = group(&of_year, ExpenseStanding::NoDocument);
    let not_listed = group(&of_year, ExpenseStanding::NotListed);
    let base = (income - accepted.amount).max(Amount::ZERO);
    let tax = tax_percent(values.usn_expense_rate, base);
    let minimum = tax_percent(values.usn_minimum_rate, income);
    let payable = tax.max(minimum);
    let periods = periods_of(year, values, &of_year_incomes, &of_year, payable, payments);
    let advances_paid = paid_sum(payments, year, |payment| {
        payment.kind == TaxPaymentKind::UsnAdvance
    });
    let year_paid = paid_sum(payments, year, |payment| {
        payment.kind == TaxPaymentKind::UsnYear
    });
    UsnExpenseBoard {
        year,
        rate: values.usn_expense_rate,
        income,
        document_saving: tax_percent(values.usn_expense_rate, no_document.amount),
        accepted,
        no_document,
        not_listed,
        base,
        tax,
        minimum,
        payable,
        periods,
        advances_paid,
        left: positive(payable - advances_paid - year_paid),
        extra_contribution: extra_contribution(values, base),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn expense(raw: &str, standing: ExpenseStanding) -> TaxExpense {
        TaxExpense {
            date: day("2026-05-01"),
            amount: amount(raw),
            standing,
        }
    }

    #[test]
    fn usn_expense_the_board_numbers_of_the_built_in_year() {
        let incomes = [TaxIncome {
            date: day("2026-03-01"),
            amount: amount("1500000"),
        }];
        let mut expenses = vec![
            expense("552610", ExpenseStanding::Accepted),
            expense("57390", ExpenseStanding::Accepted),
        ];
        expenses.extend(
            ["10000", "8000", "7000", "6000", "6300", "5000"]
                .map(|raw| expense(raw, ExpenseStanding::NoDocument)),
        );
        expenses.push(expense("38900", ExpenseStanding::NotListed));
        let board = usn_expense_board(2026, &TaxYear::built_in(2026), &incomes, &expenses, &[]);
        assert_eq!(board.accepted.amount, amount("610000"));
        assert_eq!(board.base, amount("890000"));
        assert_eq!(board.tax, amount("133500"), "Налог 15 %");
        assert_eq!(board.minimum, amount("15000"), "Минимальный налог · 1 %");
        assert_eq!(board.payable, amount("133500"));
        assert_eq!(
            board.no_document,
            ExpenseGroup {
                count: 6,
                amount: amount("42300")
            }
        );
        assert_eq!(
            board.document_saving,
            amount("6345"),
            "налог станет меньше на 6 345 ₽"
        );
        assert_eq!(board.not_listed.amount, amount("38900"));
    }

    #[test]
    fn usn_expense_the_minimum_tax_applies_when_expenses_eat_the_base() {
        let incomes = [TaxIncome {
            date: day("2026-03-01"),
            amount: amount("1000000"),
        }];
        let board = usn_expense_board(
            2026,
            &TaxYear::built_in(2026),
            &incomes,
            &[expense("995000", ExpenseStanding::Accepted)],
            &[],
        );
        assert_eq!(board.tax, amount("750"));
        assert_eq!(board.payable, amount("10000"), "1 % of income");
    }

    #[test]
    fn usn_expense_advances_are_cumulative_and_the_year_pays_the_rest() {
        let incomes = [
            TaxIncome {
                date: day("2026-02-01"),
                amount: amount("1000000"),
            },
            TaxIncome {
                date: day("2026-05-01"),
                amount: amount("1000000"),
            },
            TaxIncome {
                date: day("2026-11-01"),
                amount: amount("1000000"),
            },
        ];
        let expenses = [
            TaxExpense {
                date: day("2026-02-15"),
                amount: amount("400000"),
                standing: ExpenseStanding::Accepted,
            },
            TaxExpense {
                date: day("2026-12-15"),
                amount: amount("200000"),
                standing: ExpenseStanding::Accepted,
            },
        ];
        let advance = PaidTax {
            kind: TaxPaymentKind::UsnAdvance,
            year: 2026,
            part: Some(1),
            date: day("2026-04-28"),
            amount: amount("90000"),
        };
        let board = usn_expense_board(
            2026,
            &TaxYear::built_in(2026),
            &incomes,
            &expenses,
            &[advance],
        );
        let dues: Vec<_> = board.periods.iter().map(|period| period.due).collect();
        assert_eq!(
            dues,
            [
                amount("90000"),
                amount("150000"),
                amount("0"),
                amount("120000")
            ],
            "15 % of 600 000, then of 1 600 000 less the first advance; Q3 adds nothing; the year 15 % of 2 400 000 less 240 000"
        );
        let dates: Vec<_> = board
            .periods
            .iter()
            .map(|period| period.due_date.as_str())
            .collect();
        assert_eq!(
            dates,
            ["2026-04-28", "2026-07-28", "2026-10-28", "2027-04-28"]
        );
        assert_eq!(board.periods[0].paid, amount("90000"));
        assert_eq!(board.advances_paid, amount("90000"));
        assert_eq!(board.left, amount("270000"));
    }

    #[test]
    fn usn_expense_the_one_percent_is_on_income_less_expenses() {
        let incomes = [TaxIncome {
            date: day("2026-03-01"),
            amount: amount("3000000"),
        }];
        let board = usn_expense_board(
            2026,
            &TaxYear::built_in(2026),
            &incomes,
            &[expense("1000000", ExpenseStanding::Accepted)],
            &[],
        );
        assert_eq!(
            board.extra_contribution,
            amount("17000"),
            "1 % of (3 000 000 − 1 000 000 − 300 000)"
        );
    }
}
