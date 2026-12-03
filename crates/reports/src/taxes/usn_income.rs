//! УСН «Доходы» (board «Tax board»): the tax on activity income at the year's rate, cumulative by quarter, reduced by
//! the fixed contributions from the start of the year when «Уменьшать налог на взносы» is on, the 1 % contribution
//! above the threshold, the advances due and paid. The rules are the year's values (`TaxYear`, built-in values until
//! the user edits them); nothing here is a filing.

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use super::tax_percent;
use kopek_base::Amount;
use kopek_base::calendar::workdays::tax_deadline;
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
    /// «Минус фиксированные взносы» (and the 1 %: this year's when it reduces this year, else last year's paid in it).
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

pub(super) fn positive(value: Amount) -> Amount {
    value.max(Amount::ZERO)
}

fn quarter_of_month(month: u8) -> u8 {
    // Months 1…12 make quarters 1…4.
    (month.max(1) - 1) / 3 + 1
}

pub(super) fn quarter_of(date: NaiveDate) -> u8 {
    quarter_of_month(date.month() as u8)
}

/// The date an advance for `quarter` (1…3) is due: `day` of the month after it, the day clamped to that month.
pub(super) fn advance_date(year: i32, quarter: u8, day: u8) -> String {
    let month = u32::from(quarter) * 3 + 1;
    let day = (1..=u32::from(day))
        .rev()
        .find_map(|candidate| NaiveDate::from_ymd_opt(year, month, candidate))
        .unwrap_or_default();
    tax_deadline(day).format("%Y-%m-%d").to_string()
}

pub(super) fn paid_sum(
    payments: &[PaidTax],
    year: i32,
    wanted: impl Fn(&PaidTax) -> bool,
) -> Amount {
    payments
        .iter()
        .filter(|payment| payment.year == year && wanted(payment))
        .fold(Amount::ZERO, |sum, payment| sum + payment.amount)
}

/// «1 % сверх 300 000 ₽» of a year with `income`: the rate of what is above the threshold, whole roubles, never
/// more than the year's cap (п.1.2 ст.430 НК РФ).
pub fn extra_contribution(values: &TaxYear, income: Amount) -> Amount {
    let due = tax_percent(values.extra_rate, positive(income - values.extra_threshold));
    if values.extra_cap.is_positive() {
        due.min(values.extra_cap)
    } else {
        due
    }
}

/// The board of `year` from its activity income and tagged payments. `prior_extra` is the 1 % contribution of the
/// year before: paid by `extra_due` of this year, it reduces this year's tax from the quarter it falls in when
/// «1 % уменьшает налог этого года» is off (п.3.1 ст.346.21 НК РФ).
pub fn usn_income_board(
    year: i32,
    values: &TaxYear,
    incomes: &[TaxIncome],
    payments: &[PaidTax],
    prior_extra: Amount,
) -> UsnIncomeBoard {
    let of_year: Vec<&TaxIncome> = incomes
        .iter()
        .filter(|income| income.date.year() == year)
        .collect();
    let income = of_year
        .iter()
        .fold(Amount::ZERO, |sum, item| sum + item.amount);
    let extra_contribution = extra_contribution(values, income);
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
    let prior_quarter = quarter_of_month(values.extra_due.month);
    let prior_reduction = if values.extra_reduces_same_year {
        Amount::ZERO
    } else {
        prior_extra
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
        let tax = tax_percent(values.usn_income_rate, cumulative);
        // The 1 % is known only for the year; an advance is reduced by the fixed contributions alone.
        let paid_prior = if quarter >= prior_quarter {
            prior_reduction
        } else {
            Amount::ZERO
        };
        let reduction = if quarter == 4 {
            fixed_reduction + extra_reduction + paid_prior
        } else {
            fixed_reduction + paid_prior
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

    let tax = tax_percent(values.usn_income_rate, income);
    let reduction = (fixed_reduction + extra_reduction + prior_reduction).min(tax);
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
        usn_income_board(
            2026,
            &TaxYear::built_in(2026),
            &incomes,
            &paid,
            Amount::ZERO,
        )
    }

    #[test]
    fn usn_income_the_board_numbers_of_the_built_in_year() {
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
    fn usn_income_an_advance_due_on_a_day_off_moves_to_the_next_working_day() {
        // 2026-07-25 is a Saturday, 2026-10-25 a Sunday, 2026-04-25 a Saturday.
        assert_eq!(advance_date(2026, 1, 25), "2026-04-27");
        assert_eq!(advance_date(2026, 2, 25), "2026-07-27");
        assert_eq!(advance_date(2026, 3, 25), "2026-10-26");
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
        let mut values = TaxYear::built_in(2026);
        values.reduce_by_contributions = false;
        let board = usn_income_board(
            2026,
            &values,
            &[income("2026-02-10", "100000")],
            &[],
            Amount::ZERO,
        );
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
            &TaxYear::built_in(2026),
            &[income("2026-02-10", "100000")],
            &[],
            Amount::ZERO,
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

    fn year_2026_with(income_raw: &str, prior_extra: &str) -> UsnIncomeBoard {
        usn_income_board(
            2026,
            &TaxYear::built_in(2026),
            &[income("2026-02-10", income_raw)],
            &[],
            amount(prior_extra),
        )
    }

    #[test]
    fn usn_income_last_years_one_percent_reduces_this_years_tax() {
        // 2025 income 1.5 M: the 1 % is 12 000, paid by 1 July 2026.
        let prior = extra_contribution(&TaxYear::built_in(2025), amount("1500000"));
        assert_eq!(prior, amount("12000"));
        let incomes = [
            income("2026-02-10", "360000"),
            income("2026-05-10", "420000"),
            income("2026-08-10", "400000"),
            income("2026-11-10", "320000"),
        ];
        let board = usn_income_board(2026, &TaxYear::built_in(2026), &incomes, &[], prior);
        assert_eq!(board.tax, amount("90000"));
        assert_eq!(board.reduction, amount("69390"), "57 390 + 12 000");
        assert_eq!(board.payable, amount("20610"));
        let due: Vec<Amount> = board.periods.iter().map(|period| period.due).collect();
        assert_eq!(
            due,
            ["0", "0", "1410", "19200"].map(amount),
            "the paid 1 % joins from the 3rd quarter, the one 1 July falls in"
        );
    }

    #[test]
    fn usn_income_last_years_one_percent_does_not_cut_an_advance_due_before_it_was_paid() {
        let board = year_2026_with("2000000", "100000");
        // The 1st quarter and the half-year are reduced by the fixed contributions alone.
        assert_eq!(
            board.periods[0].reduction,
            amount("57390").min(board.periods[0].tax)
        );
        assert_eq!(
            board.periods[1].reduction,
            amount("57390").min(board.periods[1].tax)
        );
        assert_eq!(
            board.periods[2].reduction,
            board.periods[2].tax.min(amount("157390"))
        );
    }

    #[test]
    fn usn_income_the_one_percent_is_capped_at_the_years_limit() {
        let values = TaxYear::built_in(2026);
        assert_eq!(
            extra_contribution(&values, amount("40000000")),
            amount("321818"),
            "(40 M − 300 000) × 1 % is 397 000, the cap is 321 818"
        );
        assert_eq!(
            extra_contribution(&values, amount("1500000")),
            amount("12000")
        );
        let board = year_2026_with("40000000", "0");
        assert_eq!(board.extra_contribution, amount("321818"));
    }

    #[test]
    fn usn_income_the_tax_and_the_one_percent_are_whole_roubles() {
        let board = year_2026_with("1500000.5", "0");
        assert_eq!(
            board.tax,
            amount("90000"),
            "6 % of 1 500 000.5 is 90 000.03"
        );
        assert_eq!(board.extra_contribution, amount("12000"));
        let board = year_2026_with("1000008.34", "0");
        assert_eq!(board.tax, amount("60001"), "60 000.5004 rounds half up");
    }
}
