//! УСН «Доходы» (board «Tax board»): the tax on activity income at the year's rate, cumulative by quarter, reduced by
//! the fixed contributions from the start of the year when «Уменьшать налог на взносы» is on, the 1 % contribution
//! above the threshold, the advances due and paid. The rules are the year's values (`TaxYear`, example values until
//! the user confirms them, v35-q4); nothing here is a filing.

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::{TaxPaymentKind, TaxYear};

/// One activity income, in the tax currency.
#[derive(Debug, Clone, PartialEq)]
pub struct TaxIncome {
    pub date: NaiveDate,
    pub amount: Amount,
}

/// One tax payment (an expense tagged `TxTax.payment`), in the tax currency.
#[derive(Debug, Clone, PartialEq)]
pub struct PaidTax {
    pub kind: TaxPaymentKind,
    pub year: i32,
    pub part: Option<u8>,
    pub date: NaiveDate,
    pub amount: Amount,
}

/// One cumulative period: I квартал, Полугодие, 9 месяцев, Год.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UsnPeriod {
    /// 1…4: the quarter the period ends with.
    pub quarter: u8,
    /// The income of this quarter alone, and from the start of the year.
    pub income: Amount,
    pub cumulative: Amount,
    /// Rate × cumulative income.
    pub tax: Amount,
    /// What the contributions take off it.
    pub reduction: Amount,
    /// Due for this period: the tax after the reduction less what earlier periods were due, never below zero.
    pub due: Amount,
    /// `YYYY-MM-DD`: an advance the `advance_day` of the month after the quarter; the year's tax `tax_due`.
    pub due_date: String,
    /// Paid against this period (tagged payments).
    pub paid: Amount,
}

/// The year as the board shows it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UsnIncomeBoard {
    pub year: i32,
    pub rate: Amount,
    /// Activity income of the year so far.
    pub income: Amount,
    pub periods: Vec<UsnPeriod>,
    /// «Налог 6 %»: rate × income.
    pub tax: Amount,
    /// «Минус фиксированные взносы» (and the 1 % when it reduces this year).
    pub reduction: Amount,
    /// «Налог к уплате»: tax − reduction, never below zero.
    pub payable: Amount,
    /// «Уплачено авансом»: tagged advances of the year.
    pub advances_paid: Amount,
    /// «Осталось за год»: payable − advances paid, never below zero.
    pub left: Amount,
    pub fixed_contributions: Amount,
    pub fixed_due: String,
    pub fixed_paid: Amount,
    /// «1 % сверх 300 000 ₽»: the rate of the income above the threshold.
    pub extra_contribution: Amount,
    pub extra_due: String,
    pub extra_paid: Amount,
    /// «Налог и взносы за год»: payable + fixed + extra.
    pub total: Amount,
    /// Everything paid for the year: advances, the year's tax, both contributions.
    pub paid_total: Amount,
}

fn percent_of(rate: Amount, base: Amount) -> Amount {
    (base * rate / Amount::parse("100").unwrap_or_default()).round(2)
}

fn positive(value: Amount) -> Amount {
    value.max(Amount::ZERO)
}

fn quarter_of(date: NaiveDate) -> u8 {
    // Months 1…12 make quarters 1…4.
    ((date.month() - 1) / 3 + 1) as u8
}

/// The date an advance for `quarter` (1…3) is due: `day` of the month after it, the day clamped to that month.
fn advance_date(year: i32, quarter: u8, day: u8) -> String {
    let month = u32::from(quarter) * 3 + 1;
    let day = (1..=u32::from(day))
        .rev()
        .find_map(|candidate| NaiveDate::from_ymd_opt(year, month, candidate))
        .unwrap_or_default();
    day.format("%Y-%m-%d").to_string()
}

fn paid_sum(payments: &[PaidTax], year: i32, wanted: impl Fn(&PaidTax) -> bool) -> Amount {
    payments
        .iter()
        .filter(|payment| payment.year == year && wanted(payment))
        .fold(Amount::ZERO, |sum, payment| sum + payment.amount)
}

/// The board of `year` from its activity income and tagged payments.
pub fn usn_income_board(
    year: i32,
    values: &TaxYear,
    incomes: &[TaxIncome],
    payments: &[PaidTax],
) -> UsnIncomeBoard {
    let of_year: Vec<&TaxIncome> = incomes
        .iter()
        .filter(|income| income.date.year() == year)
        .collect();
    let income = of_year
        .iter()
        .fold(Amount::ZERO, |sum, item| sum + item.amount);
    let extra_contribution =
        percent_of(values.extra_rate, positive(income - values.extra_threshold));
    let fixed_reduction = if values.reduce_by_contributions {
        values.fixed_contributions
    } else {
        Amount::ZERO
    };
    let extra_reduction = if values.extra_reduces_same_year {
        extra_contribution
    } else {
        Amount::ZERO
    };

    let mut periods = Vec::with_capacity(4);
    let mut cumulative = Amount::ZERO;
    let mut due_before = Amount::ZERO;
    for quarter in 1..=4u8 {
        let quarter_income = of_year
            .iter()
            .filter(|item| quarter_of(item.date) == quarter)
            .fold(Amount::ZERO, |sum, item| sum + item.amount);
        cumulative += quarter_income;
        let tax = percent_of(values.usn_income_rate, cumulative);
        // The 1 % is known only for the year; an advance is reduced by the fixed contributions alone.
        let reduction = if quarter == 4 {
            fixed_reduction + extra_reduction
        } else {
            fixed_reduction
        }
        .min(tax);
        let due = positive(tax - reduction - due_before);
        due_before += due;
        let (due_date, paid) = if quarter == 4 {
            let paid = paid_sum(payments, year, |payment| {
                payment.kind == TaxPaymentKind::UsnYear
            });
            (values.tax_due.in_year(year), paid)
        } else {
            let paid = paid_sum(payments, year, |payment| {
                payment.kind == TaxPaymentKind::UsnAdvance && payment.part == Some(quarter)
            });
            (advance_date(year, quarter, values.advance_day), paid)
        };
        periods.push(UsnPeriod {
            quarter,
            income: quarter_income,
            cumulative,
            tax,
            reduction,
            due,
            due_date,
            paid,
        });
    }

    let tax = percent_of(values.usn_income_rate, income);
    let reduction = (fixed_reduction + extra_reduction).min(tax);
    let payable = positive(tax - reduction);
    let advances_paid = paid_sum(payments, year, |payment| {
        payment.kind == TaxPaymentKind::UsnAdvance
    });
    let year_paid = paid_sum(payments, year, |payment| {
        payment.kind == TaxPaymentKind::UsnYear
    });
    let fixed_paid = paid_sum(payments, year, |payment| {
        payment.kind == TaxPaymentKind::ContributionsFixed
    });
    let extra_paid = paid_sum(payments, year, |payment| {
        payment.kind == TaxPaymentKind::ContributionsExtra
    });
    UsnIncomeBoard {
        year,
        rate: values.usn_income_rate,
        income,
        periods,
        tax,
        reduction,
        payable,
        advances_paid,
        left: positive(payable - advances_paid - year_paid),
        fixed_contributions: values.fixed_contributions,
        fixed_due: values.fixed_due.in_year(year),
        fixed_paid,
        extra_contribution,
        extra_due: values.extra_due.in_year(year),
        extra_paid,
        total: payable + values.fixed_contributions + extra_contribution,
        paid_total: advances_paid + year_paid + fixed_paid + extra_paid,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn income(date: &str, raw: &str) -> TaxIncome {
        TaxIncome {
            date: day(date),
            amount: amount(raw),
        }
    }

    /// Board «Tax board»: 360 / 420 / 400 / 320 thousand by quarter, the 9-month advance 13 410 paid 27 October.
    fn board() -> UsnIncomeBoard {
        let incomes = [
            income("2026-02-10", "360000"),
            income("2026-05-10", "420000"),
            income("2026-08-10", "400000"),
            income("2026-11-10", "320000"),
            income("2025-12-30", "999999"),
        ];
        let paid = [PaidTax {
            kind: TaxPaymentKind::UsnAdvance,
            year: 2026,
            part: Some(3),
            date: day("2026-10-27"),
            amount: amount("13410"),
        }];
        usn_income_board(2026, &TaxYear::example(2026), &incomes, &paid)
    }

    #[test]
    fn usn_income_the_board_numbers_of_the_example_year() {
        let board = board();
        assert_eq!(board.income, amount("1500000"));
        assert_eq!(board.tax, amount("90000"), "Налог 6 %");
        assert_eq!(
            board.reduction,
            amount("57390"),
            "минус фиксированные взносы"
        );
        assert_eq!(board.payable, amount("32610"), "налог к уплате");
        assert_eq!(board.advances_paid, amount("13410"));
        assert_eq!(board.left, amount("19200"), "осталось за год");
        assert_eq!(
            board.extra_contribution,
            amount("12000"),
            "1 % сверх 300 000 ₽"
        );
        assert_eq!(board.total, amount("102000"), "налог и взносы за 2026 год");
        assert_eq!(board.fixed_due, "2026-12-28");
        assert_eq!(board.extra_due, "2027-07-01");
    }

    #[test]
    fn usn_income_quarters_are_cumulative_and_the_contributions_cover_the_first_half() {
        let periods = board().periods;
        let cumulative: Vec<Amount> = periods.iter().map(|period| period.cumulative).collect();
        assert_eq!(
            cumulative,
            ["360000", "780000", "1180000", "1500000"].map(amount)
        );
        let tax: Vec<Amount> = periods.iter().map(|period| period.tax).collect();
        assert_eq!(tax, ["21600", "46800", "70800", "90000"].map(amount));
        let due: Vec<Amount> = periods.iter().map(|period| period.due).collect();
        assert_eq!(
            due,
            ["0", "0", "13410", "19200"].map(amount),
            "взносы покрыли I квартал и полугодие"
        );
        assert_eq!(periods[2].paid, amount("13410"));
        let dates: Vec<&str> = periods
            .iter()
            .map(|period| period.due_date.as_str())
            .collect();
        assert_eq!(
            dates,
            ["2026-04-28", "2026-07-28", "2026-10-28", "2027-04-28"]
        );
    }

    #[test]
    fn usn_income_without_the_reduction_toggle_the_contributions_take_nothing_off() {
        let mut values = TaxYear::example(2026);
        values.reduce_by_contributions = false;
        let board = usn_income_board(2026, &values, &[income("2026-02-10", "100000")], &[]);
        assert_eq!(board.payable, amount("6000"));
        assert_eq!(board.periods[0].due, amount("6000"));
        assert_eq!(
            board.extra_contribution,
            Amount::ZERO,
            "below the threshold"
        );
    }

    #[test]
    fn usn_income_the_reduction_never_makes_the_tax_negative() {
        let board = usn_income_board(
            2026,
            &TaxYear::example(2026),
            &[income("2026-02-10", "100000")],
            &[],
        );
        assert_eq!(board.payable, Amount::ZERO);
        assert_eq!(board.reduction, amount("6000"));
        assert!(
            board
                .periods
                .iter()
                .all(|period| period.due == Amount::ZERO)
        );
    }
}
