//! НПД, «Самозанятый» (board «Tax board — self-employed»): a month's tax at the individuals' and the companies' rates,
//! due the `npd_due_day` of the next month; the months of the year with what was paid; the yearly income limit. The
//! rates and the limit are the year's values (built-in values until the user edits them). The one-off deduction of
//! 10 000 ₽ (422-ФЗ ст.12) lowers the rates by 1 and 2 points (4 → 3 %, 6 → 4 %) until it is spent, month by month, in
//! the order the income came.

use std::collections::BTreeMap;

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use super::tax_percent;
use kopek_base::Amount;
use kopek_base::calendar::workdays::tax_deadline;
use kopek_model::{TaxPaymentKind, TaxYear};

use super::usn_income::PaidTax;

/// Who paid a self-employed income. `Unmarked` has no contact: it is taxed at the individuals' rate, and listed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Payer {
    Individual,
    Company,
    Unmarked,
}

/// One income of a self-employed person, in the tax currency.
#[derive(Debug, Clone, PartialEq)]
pub struct NpdIncome {
    pub date: NaiveDate,
    pub amount: Amount,
    pub payer: Payer,
}

/// A receipt counted at the individuals' rate because nobody marked who paid it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NpdUnmarked {
    /// `YYYY-MM-DD`.
    pub date: String,
    pub amount: Amount,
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
    /// The part of the deduction this month's tax was lowered by.
    #[serde(default)]
    pub deduction_used: Amount,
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
    /// «Остаток вычета»: what is left of the 10 000 ₽ after the year's last month with income.
    #[serde(default)]
    pub deduction_left: Amount,
    /// «Отметьте плательщика»: the year's receipts with no payer, counted as from an individual.
    #[serde(default)]
    pub unmarked: Vec<NpdUnmarked>,
}

/// How many points the deduction lowers the rate by: from individuals 4 → 3 %, from companies 6 → 4 %.
const INDIVIDUAL_POINTS: u32 = 1;
const COMPANY_POINTS: u32 = 2;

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
        .map(tax_deadline)
        .unwrap_or_default()
        .format("%Y-%m-%d")
        .to_string()
}

/// The board of `year`. `incomes` may reach back before it: the deduction is spent from the first month of them,
/// starting at `deduction_start`.
pub fn npd_board(
    year: i32,
    values: &TaxYear,
    deduction_start: Amount,
    incomes: &[NpdIncome],
    payments: &[PaidTax],
) -> NpdBoard {
    let mut by_month: BTreeMap<(i32, u32), Vec<&NpdIncome>> = BTreeMap::new();
    for income in incomes.iter().filter(|income| income.date.year() <= year) {
        by_month
            .entry((income.date.year(), income.date.month()))
            .or_default()
            .push(income);
    }
    let mut left = deduction_start.max(Amount::ZERO);
    let mut months = Vec::new();
    for ((month_year, month), of_month) in by_month {
        let sum = |payer: Payer| {
            of_month
                .iter()
                .filter(|income| income.payer == payer)
                .fold(Amount::ZERO, |total, income| total + income.amount)
        };
        let from_companies = sum(Payer::Company);
        let from_individuals = sum(Payer::Individual) + sum(Payer::Unmarked);
        let spend = |points: u32, base: Amount, left: &mut Amount| {
            let used = tax_percent(Amount::from(points), base).min(*left);
            *left -= used;
            used
        };
        let individuals_used = spend(INDIVIDUAL_POINTS, from_individuals, &mut left);
        let companies_used = spend(COMPANY_POINTS, from_companies, &mut left);
        if month_year != year {
            continue;
        }
        let individuals_tax =
            tax_percent(values.npd_individual_rate, from_individuals) - individuals_used;
        let companies_tax = tax_percent(values.npd_company_rate, from_companies) - companies_used;
        let paid = payments
            .iter()
            .filter(|payment| {
                payment.kind == TaxPaymentKind::Npd
                    && payment.year == year
                    && payment.part == Some(month as u8)
            })
            .fold(Amount::ZERO, |total, payment| total + payment.amount);
        months.push(NpdMonth {
            month: month as u8,
            from_individuals,
            individuals_tax,
            from_companies,
            companies_tax,
            income: from_individuals + from_companies,
            tax: individuals_tax + companies_tax,
            deduction_used: individuals_used + companies_used,
            due_date: due_date(year, month, values.npd_due_day),
            paid,
        });
    }
    months.reverse();
    let of_year = || incomes.iter().filter(|income| income.date.year() == year);
    NpdBoard {
        year,
        individual_rate: values.npd_individual_rate,
        company_rate: values.npd_company_rate,
        months,
        year_income: of_year().fold(Amount::ZERO, |total, income| total + income.amount),
        limit: values.npd_income_limit,
        deduction_left: left,
        unmarked: of_year()
            .filter(|income| income.payer == Payer::Unmarked)
            .map(|income| NpdUnmarked {
                date: income.date.format("%Y-%m-%d").to_string(),
                amount: income.amount,
            })
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn income(date: &str, raw: &str, company: bool) -> NpdIncome {
        let payer = if company {
            Payer::Company
        } else {
            Payer::Individual
        };
        NpdIncome {
            date: NaiveDate::parse_from_str(date, "%Y-%m-%d").unwrap(),
            amount: amount(raw),
            payer,
        }
    }

    fn whole_deduction() -> Amount {
        amount("10000")
    }

    fn no_deduction() -> Amount {
        Amount::ZERO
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
        let board = npd_board(
            2026,
            &TaxYear::built_in(2026),
            no_deduction(),
            &incomes,
            &paid,
        );
        let november = &board.months[0];
        assert_eq!(november.month, 11);
        assert_eq!(november.individuals_tax, amount("1360"), "34 000 × 4 %");
        assert_eq!(november.companies_tax, amount("3000"), "50 000 × 6 %");
        assert_eq!(november.tax, amount("4360"));
        assert_eq!(november.due_date, "2026-12-28");
        assert_eq!(
            board.months[1].due_date, "2026-11-30",
            "the 28th is a Saturday"
        );
        assert_eq!(board.months[2].paid, amount("3720"));
        assert_eq!(board.year_income, amount("217000"));
        assert_eq!(board.limit, amount("2400000"));
    }

    #[test]
    fn npd_december_is_due_in_january() {
        let board = npd_board(
            2026,
            &TaxYear::built_in(2026),
            no_deduction(),
            &[income("2026-12-10", "1000", false)],
            &[],
        );
        assert_eq!(board.months[0].due_date, "2027-01-28");
    }

    #[test]
    fn npd_the_deduction_lowers_the_rates_to_3_and_4_percent() {
        let incomes = [
            income("2026-11-05", "34000", false),
            income("2026-11-12", "50000", true),
        ];
        let board = npd_board(
            2026,
            &TaxYear::built_in(2026),
            whole_deduction(),
            &incomes,
            &[],
        );
        let november = &board.months[0];
        assert_eq!(november.individuals_tax, amount("1020"), "34 000 × 3 %");
        assert_eq!(november.companies_tax, amount("2000"), "50 000 × 4 %");
        assert_eq!(november.tax, amount("3020"));
        assert_eq!(november.deduction_used, amount("1340"), "1 % + 2 %");
        assert_eq!(board.deduction_left, amount("8660"));
    }

    #[test]
    fn npd_the_deduction_runs_out_inside_a_month_and_carries_over_the_years() {
        let incomes = [
            income("2025-12-10", "900000", false),
            income("2026-01-10", "100000", false),
        ];
        let january = npd_board(
            2026,
            &TaxYear::built_in(2026),
            whole_deduction(),
            &incomes,
            &[],
        );
        assert_eq!(
            january.months[0].tax,
            amount("3000"),
            "2025 left 1 000 of it: 100 000 × 4 % − 1 000"
        );
        assert_eq!(january.deduction_left, Amount::ZERO);
        let last_year = npd_board(
            2025,
            &TaxYear::built_in(2025),
            whole_deduction(),
            &incomes,
            &[],
        );
        assert_eq!(
            last_year.months[0].tax,
            amount("27000"),
            "900 000 × 4 % − 9 000 of the deduction"
        );
    }

    #[test]
    fn npd_an_income_with_no_payer_counts_at_the_individuals_rate_and_is_listed() {
        let mut unmarked = income("2026-11-05", "1000", false);
        unmarked.payer = Payer::Unmarked;
        let board = npd_board(
            2026,
            &TaxYear::built_in(2026),
            no_deduction(),
            &[unmarked, income("2026-11-06", "1000", true)],
            &[],
        );
        assert_eq!(board.months[0].individuals_tax, amount("40"));
        assert_eq!(
            board.unmarked,
            vec![NpdUnmarked {
                date: "2026-11-05".into(),
                amount: amount("1000")
            }]
        );
    }
}
