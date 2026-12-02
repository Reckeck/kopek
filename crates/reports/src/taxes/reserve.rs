//! «Резерв на налоги» and «Ближайшие сроки» (boards «Tax reserve», «Tax board»): what the reserve rule set aside of
//! the activity income, what is still to pay for the year, the shortfall and the percent that would cover it; the
//! deadlines with their amounts and the reminders 7 days and 1 day before (board «Taxes setup — USN 6»).

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_model::{NoticeCategory, NoticeRecord, TaxReserve, notice_at, notice_title};

/// What a deadline pays.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum DeadlineKind {
    UsnAdvance,
    UsnYear,
    ContributionsFixed,
    ContributionsExtra,
    NpdMonth,
    /// The 3-НДФЛ of the personal taxes (30 April of the next year): a filing, no amount.
    PersonalFiling,
    /// The НДФЛ on the personal income the 3-НДФЛ declares (15 July of the next year).
    PersonalPayment,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxDeadline {
    pub kind: DeadlineKind,
    /// `YYYY-MM-DD`.
    pub date: String,
    /// The quarter of an advance, the month of an НПД tax.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub part: Option<u8>,
    pub amount: Amount,
    pub paid: Amount,
}

impl TaxDeadline {
    /// A filing has nothing to pay; the others are told while something is left.
    fn needs_reminder(&self) -> bool {
        self.kind == DeadlineKind::PersonalFiling || self.left().is_positive()
    }

    /// What is still to pay by the date.
    pub fn left(&self) -> Amount {
        (self.amount - self.paid).max(Amount::ZERO)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxReserveView {
    /// The reserve rule is on (v35-q3: off by default).
    pub enabled: bool,
    /// «Отложено с доходов»: the rule's percents of the year's activity income (v35-q2), with what was topped up.
    pub accrued: Amount,
    /// «Довнесено»: the part of `accrued` set aside by hand.
    #[serde(default)]
    pub topped_up: Amount,
    /// «Уплачено из резерва»: everything paid for the year.
    pub paid: Amount,
    /// «Сейчас»: accrued − paid, never below zero.
    pub set_aside: Amount,
    /// «Всего нужно»: the year's total less what is paid.
    pub need: Amount,
    /// «Не хватает».
    pub short: Amount,
    /// «Откладывать N %»: the whole percent of the year's income that covers its total, when the rule falls short.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub suggest_percent: Option<Amount>,
}

fn hundred() -> Amount {
    Amount::parse("100").unwrap_or_default()
}

/// The reserve of `year` with `income` of activity income, a `total` of tax and contributions and `paid` of it.
pub fn tax_reserve(
    rule: &TaxReserve,
    year: i32,
    income: Amount,
    total: Amount,
    paid: Amount,
) -> TaxReserveView {
    let above = (income - rule.extra_threshold).max(Amount::ZERO);
    let topped_up = rule.topped_up_in(year);
    let accrued =
        ((income * rule.percent + above * rule.extra_percent) / hundred()).round_tax() + topped_up;
    let set_aside = (accrued - paid).max(Amount::ZERO);
    let need = (total - paid).max(Amount::ZERO);
    let short = (need - set_aside).max(Amount::ZERO);
    let suggest_percent = (short.is_positive() && income.is_positive())
        .then(|| (total * hundred() / income).into_inner().ceil())
        .map(Amount::new);
    TaxReserveView {
        enabled: rule.enabled,
        accrued,
        topped_up,
        paid,
        set_aside,
        need,
        short,
        suggest_percent,
    }
}

/// Days before a deadline a reminder comes (board «Taxes setup — USN 6»: «за 7 дней и за 1 день»).
pub const REMIND_DAYS: [i64; 2] = [7, 1];

/// The reminders due `today`: an unpaid deadline 7 or 1 days ahead. The key carries the deadline and the lead, so each
/// is told once.
pub fn tax_notices(
    deadlines: &[TaxDeadline],
    today: NaiveDate,
    ru: bool,
    delivered_at: &str,
) -> Vec<NoticeRecord> {
    let day = today.format("%Y-%m-%d").to_string();
    deadlines
        .iter()
        .filter(|deadline| deadline.needs_reminder())
        .filter_map(|deadline| {
            let date = NaiveDate::parse_from_str(&deadline.date, "%Y-%m-%d").ok()?;
            let lead = (date - today).num_days();
            REMIND_DAYS.contains(&lead).then(|| {
                let sum = deadline.left().round(0).into_inner().normalize();
                let what = match (deadline.kind, ru) {
                    (DeadlineKind::UsnAdvance, true) => "аванс УСН",
                    (DeadlineKind::UsnYear, true) => "налог УСН за год",
                    (DeadlineKind::ContributionsFixed, true) => "страховые взносы",
                    (DeadlineKind::ContributionsExtra, true) => "взносы 1 %",
                    (DeadlineKind::NpdMonth, true) => "налог НПД",
                    (DeadlineKind::PersonalFiling, true) => "подача 3-НДФЛ",
                    (DeadlineKind::PersonalPayment, true) => "НДФЛ по 3-НДФЛ",
                    (DeadlineKind::UsnAdvance, false) => "the УСН advance",
                    (DeadlineKind::UsnYear, false) => "the УСН tax for the year",
                    (DeadlineKind::ContributionsFixed, false) => "the fixed contributions",
                    (DeadlineKind::ContributionsExtra, false) => "the 1 % contribution",
                    (DeadlineKind::NpdMonth, false) => "the НПД tax",
                    (DeadlineKind::PersonalFiling, false) => "filing the 3-НДФЛ",
                    (DeadlineKind::PersonalPayment, false) => "the НДФЛ of the 3-НДФЛ",
                };
                let body = match (deadline.kind, ru) {
                    (DeadlineKind::PersonalFiling, true) => {
                        format!("До {} — {what}", deadline.date)
                    }
                    (DeadlineKind::PersonalFiling, false) => {
                        format!("By {}: {what}", deadline.date)
                    }
                    (_, true) => format!("До {} — {what}, {sum} ₽", deadline.date),
                    (_, false) => format!("By {}: {what}, {sum} ₽", deadline.date),
                };
                notice_at(
                    NoticeCategory::Tax,
                    format!("tax:{:?}:{}:{lead}", deadline.kind, deadline.date),
                    notice_title(NoticeCategory::Tax, ru),
                    body,
                    None,
                    format!("{day}T00:00:00Z"),
                    delivered_at.to_string(),
                )
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    #[test]
    fn tax_reserve_the_board_numbers() {
        // Board «Tax reserve»: the rule «6 % с дохода» without the 1 % part.
        let rule = TaxReserve {
            enabled: true,
            percent: amount("6"),
            extra_percent: Amount::ZERO,
            extra_threshold: amount("300000"),
            ..Default::default()
        };
        let view = tax_reserve(
            &rule,
            2026,
            amount("1500000"),
            amount("102000"),
            amount("13410"),
        );
        assert_eq!(view.accrued, amount("90000"));
        assert_eq!(view.set_aside, amount("76590"));
        assert_eq!(view.need, amount("88590"));
        assert_eq!(view.short, amount("12000"));
        assert_eq!(view.suggest_percent, Some(amount("7")), "«Откладывать 7 %»");
        let topped = TaxReserve {
            topped_up: [("2026".to_string(), amount("12000"))].into(),
            ..rule
        };
        let view = tax_reserve(
            &topped,
            2026,
            amount("1500000"),
            amount("102000"),
            amount("13410"),
        );
        assert_eq!(view.short, Amount::ZERO, "«Довнести 12 000 ₽»");
        assert_eq!(view.topped_up, amount("12000"));
        assert_eq!(
            tax_reserve(&topped, 2025, amount("0"), amount("0"), amount("0")).topped_up,
            Amount::ZERO
        );
    }

    #[test]
    fn tax_reserve_the_default_rule_covers_the_built_in_year() {
        // v35-q2: 6 % plus 1 % above 300 000 ₽.
        let view = tax_reserve(
            &TaxReserve::default(),
            2026,
            amount("1500000"),
            amount("102000"),
            amount("13410"),
        );
        assert_eq!(view.accrued, amount("102000"));
        assert_eq!(view.short, Amount::ZERO);
        assert_eq!(view.suggest_percent, None);
        assert!(!view.enabled, "v35-q3");
    }

    fn deadline(date: &str, raw: &str, paid: &str) -> TaxDeadline {
        TaxDeadline {
            kind: DeadlineKind::ContributionsFixed,
            date: date.into(),
            part: None,
            amount: amount(raw),
            paid: amount(paid),
        }
    }

    #[test]
    fn tax_reminders_come_7_days_and_1_day_before_an_unpaid_deadline() {
        let day = |raw: &str| NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap();
        let due = [
            deadline("2026-12-28", "57390", "0"),
            deadline("2026-12-28", "100", "100"),
        ];
        let week = tax_notices(&due, day("2026-12-21"), true, "now");
        assert_eq!(week.len(), 1, "the paid one is not told");
        assert_eq!(week[0].category, NoticeCategory::Tax);
        assert!(week[0].body.contains("57390"), "{}", week[0].body);
        assert_eq!(tax_notices(&due, day("2026-12-27"), true, "now").len(), 1);
        assert!(tax_notices(&due, day("2026-12-25"), true, "now").is_empty());
        assert_ne!(
            week[0].key,
            tax_notices(&due, day("2026-12-27"), true, "now")[0].key
        );
    }

    #[test]
    fn tax_reminders_tell_a_filing_that_has_no_amount() {
        let day = |raw: &str| NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap();
        let filing = TaxDeadline {
            kind: DeadlineKind::PersonalFiling,
            date: "2027-04-30".into(),
            part: None,
            amount: Amount::ZERO,
            paid: Amount::ZERO,
        };
        let told = tax_notices(&[filing], day("2027-04-23"), true, "now");
        assert_eq!(told.len(), 1);
        assert_eq!(told[0].body, "До 2027-04-30 — подача 3-НДФЛ");
    }
}
