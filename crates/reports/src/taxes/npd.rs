//! НПД, «Самозанятый» (board «Tax board — self-employed»): a month's tax at the individuals' and the companies' rates,
//! due the `npd_due_day` of the next month; the months of the year with what was paid; the yearly income limit. The
//! rates and the limit are the year's values (built-in values until the user edits them).

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::{TaxPaymentKind, TaxYear};

use super::usn_income::PaidTax;

/// One income of a self-employed person, in the tax currency; `company` when a company or an ИП paid it.
#[derive(Debug, Clone, PartialEq)]
pub struct NpdIncome {
    pub date: NaiveDate,
    pub amount: Amount,
    pub company: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NpdMonth {
    /// 1…12.
    pub month: u8,
    pub from_individuals: Amount,
    pub individuals_tax: Amount,
    pub from_companies: Amount,
    pub companies_tax: Amount,
    pub income: Amount,
    pub tax: Amount,
    pub due_date: String,
    pub paid: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NpdBoard {
    pub year: i32,
    pub individual_rate: Amount,
    pub company_rate: Amount,
    /// The months with income, newest first.
    pub months: Vec<NpdMonth>,
    /// «Лимит дохода»: the year's income against the limit.
    pub year_income: Amount,
    pub limit: Amount,
}

fn percent_of(rate: Amount, base: Amount) -> Amount {
    (base * rate / Amount::parse("100").unwrap_or_default()).round(2)
}

/// `day` of the month after `month` of `year`, clamped to that month.
fn due_date(year: i32, month: u32, day: u8) -> String {
    let (year, month) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    (1..=u32::from(day))
        .rev()
        .find_map(|candidate| NaiveDate::from_ymd_opt(year, month, candidate))
        .unwrap_or_default()
        .format("%Y-%m-%d")
        .to_string()
}

pub fn npd_board(
    year: i32,
    values: &TaxYear,
    incomes: &[NpdIncome],
    payments: &[PaidTax],
) -> NpdBoard {
    let of_year: Vec<&NpdIncome> = incomes
        .iter()
        .filter(|income| income.date.year() == year)
        .collect();
    let months = (1..=12u32)
        .rev()
        .filter_map(|month| {
            let of_month: Vec<&&NpdIncome> = of_year
                .iter()
                .filter(|income| income.date.month() == month)
                .collect();
            if of_month.is_empty() {
                return None;
            }
            let sum = |company: bool| {
                of_month
                    .iter()
                    .filter(|income| income.company == company)
                    .fold(Amount::ZERO, |total, income| total + income.amount)
            };
            let (from_individuals, from_companies) = (sum(false), sum(true));
            let individuals_tax = percent_of(values.npd_individual_rate, from_individuals);
            let companies_tax = percent_of(values.npd_company_rate, from_companies);
            let paid = payments
                .iter()
                .filter(|payment| {
                    payment.kind == TaxPaymentKind::Npd
                        && payment.year == year
                        && payment.part == Some(month as u8)
                })
                .fold(Amount::ZERO, |total, payment| total + payment.amount);
            Some(NpdMonth {
                month: month as u8,
                from_individuals,
                individuals_tax,
                from_companies,
                companies_tax,
                income: from_individuals + from_companies,
                tax: individuals_tax + companies_tax,
                due_date: due_date(year, month, values.npd_due_day),
                paid,
            })
        })
        .collect();
    NpdBoard {
        year,
        individual_rate: values.npd_individual_rate,
        company_rate: values.npd_company_rate,
        months,
        year_income: of_year
            .iter()
            .fold(Amount::ZERO, |total, income| total + income.amount),
        limit: values.npd_income_limit,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn income(date: &str, raw: &str, company: bool) -> NpdIncome {
        NpdIncome {
            date: NaiveDate::parse_from_str(date, "%Y-%m-%d").unwrap(),
            amount: amount(raw),
            company,
        }
    }

    #[test]
    fn npd_the_board_numbers_of_november() {
        let incomes = [
            income("2026-11-05", "34000", false),
            income("2026-11-12", "50000", true),
            income("2026-10-03", "71000", false),
            income("2026-09-03", "62000", true),
            income("2025-12-30", "1000", true),
        ];
        let paid = [PaidTax {
            kind: TaxPaymentKind::Npd,
            year: 2026,
            part: Some(9),
            date: NaiveDate::from_ymd_opt(2026, 10, 20).unwrap(),
            amount: amount("3720"),
        }];
        let board = npd_board(2026, &TaxYear::built_in(2026), &incomes, &paid);
        let november = &board.months[0];
        assert_eq!(november.month, 11);
        assert_eq!(november.individuals_tax, amount("1360"), "34 000 × 4 %");
        assert_eq!(november.companies_tax, amount("3000"), "50 000 × 6 %");
        assert_eq!(november.tax, amount("4360"));
        assert_eq!(november.due_date, "2026-12-28");
        assert_eq!(board.months[1].due_date, "2026-11-28");
        assert_eq!(board.months[2].paid, amount("3720"));
        assert_eq!(board.year_income, amount("217000"));
        assert_eq!(board.limit, amount("2400000"));
    }

    #[test]
    fn npd_december_is_due_in_january() {
        let board = npd_board(
            2026,
            &TaxYear::built_in(2026),
            &[income("2026-12-10", "1000", false)],
            &[],
        );
        assert_eq!(board.months[0].due_date, "2027-01-28");
    }
}
