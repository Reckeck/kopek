//! УСН «Доходы − расходы» (board «Tax board — USN 15»): the tax at the year's rate on income less the accepted
//! expenses, never below the minimum tax (a percent of income). An expense is accepted when it is deductible and has
//! a document, or when it pays the contributions; the others are listed («Без документа», «Не из перечня»). The rates
//! are the year's values (built-in values until the user edits them).

use chrono::Datelike;
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::TaxYear;

use super::usn_income::TaxIncome;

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
}

fn percent_of(rate: Amount, base: Amount) -> Amount {
    (base * rate / Amount::parse("100").unwrap_or_default()).round(2)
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

pub fn usn_expense_board(
    year: i32,
    values: &TaxYear,
    incomes: &[TaxIncome],
    expenses: &[TaxExpense],
) -> UsnExpenseBoard {
    let income = incomes
        .iter()
        .filter(|item| item.date.year() == year)
        .fold(Amount::ZERO, |sum, item| sum + item.amount);
    let of_year: Vec<&TaxExpense> = expenses
        .iter()
        .filter(|expense| expense.date.year() == year)
        .collect();
    let accepted = group(&of_year, ExpenseStanding::Accepted);
    let no_document = group(&of_year, ExpenseStanding::NoDocument);
    let not_listed = group(&of_year, ExpenseStanding::NotListed);
    let base = (income - accepted.amount).max(Amount::ZERO);
    let tax = percent_of(values.usn_expense_rate, base);
    let minimum = percent_of(values.usn_minimum_rate, income);
    UsnExpenseBoard {
        year,
        rate: values.usn_expense_rate,
        income,
        document_saving: percent_of(values.usn_expense_rate, no_document.amount),
        accepted,
        no_document,
        not_listed,
        base,
        tax,
        minimum,
        payable: tax.max(minimum),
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
        let board = usn_expense_board(2026, &TaxYear::built_in(2026), &incomes, &expenses);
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
        );
        assert_eq!(board.tax, amount("750"));
        assert_eq!(board.payable, amount("10000"), "1 % of income");
    }
}
