//! «Сколько заплатил налогов» (receipt-tax-cashback, module 3, D15): the taxes the user paid in a period, each line
//! valued in the report currency at its operation's day, grouped by kind and label and by month. Pure: the caller
//! lists the lines (purchase taxes, tagged tax payments), this turns them into the report. A service charge is
//! listed on its own line and counts in the total (owner answer to Q2, 2026-12-02): the one place that says so is
//! [`PaidTaxKind::counts_in_total`].

use std::collections::{BTreeMap, BTreeSet};

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_base::time::{secs_or_now, unix_secs};
use kopek_model::{PurchaseTaxKind, WithheldKind};
use kopek_money::interest::tx_day;
use kopek_money::rates::RateBook;

/// What a line of the report is. The tax payments the user tagged (`TxTax.payment`) are one kind: the board
/// already splits them by year and part. `IncomeTax` and `DividendTax` are the tax an income had withheld
/// (receipt-tax-cashback M4): paid by the payer on the user's behalf, so it counts as paid.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum PaidTaxKind {
    Vat,
    SalesTax,
    ServiceCharge,
    Other,
    Payment,
    IncomeTax,
    DividendTax,
}

impl PaidTaxKind {
    /// Every kind counts in the total; a service charge too (owner answer to Q2, 2026-12-02). The one place that
    /// decides it, should a kind ever need to stay apart.
    pub fn counts_in_total(self) -> bool {
        matches!(
            self,
            Self::Vat
                | Self::SalesTax
                | Self::ServiceCharge
                | Self::Other
                | Self::Payment
                | Self::IncomeTax
                | Self::DividendTax
        )
    }
}

impl From<PurchaseTaxKind> for PaidTaxKind {
    fn from(kind: PurchaseTaxKind) -> Self {
        match kind {
            PurchaseTaxKind::Vat => Self::Vat,
            PurchaseTaxKind::SalesTax => Self::SalesTax,
            PurchaseTaxKind::ServiceCharge => Self::ServiceCharge,
            PurchaseTaxKind::Other => Self::Other,
        }
    }
}

impl From<WithheldKind> for PaidTaxKind {
    fn from(kind: WithheldKind) -> Self {
        match kind {
            WithheldKind::IncomeTax => Self::IncomeTax,
            WithheldKind::DividendTax => Self::DividendTax,
            WithheldKind::Other => Self::Other,
        }
    }
}

/// One tax of one operation, in the currency it was paid in.
#[derive(Debug, Clone, PartialEq)]
pub struct PaidTaxLine {
    pub operation_id: String,
    /// RFC3339 moment of the operation.
    pub timestamp: String,
    pub kind: PaidTaxKind,
    pub label: String,
    pub amount: Amount,
    /// Lower-case currency code of `amount`.
    pub currency: String,
}

/// One line of the report: a kind and label with its sum in the report currency.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxPaidRow {
    pub kind: PaidTaxKind,
    pub label: String,
    pub amount: Amount,
    /// How many operations the line sums.
    pub operations: u32,
    /// Whether the line counts in the total ([`PaidTaxKind::counts_in_total`]); every kind does today.
    pub in_total: bool,
}

/// What was paid in one calendar month (`YYYY-MM`), the lines that count in the total only.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxPaidMonth {
    pub month: String,
    pub amount: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxesPaidReport {
    pub currency: String,
    /// Every line that counts in the total (a service charge too, [`PaidTaxKind::counts_in_total`]), in `currency`.
    pub total: Amount,
    pub rows: Vec<TaxPaidRow>,
    pub by_month: Vec<TaxPaidMonth>,
    /// Currencies with no rate at an operation's day: those lines are left out, never guessed.
    pub missing_rates: Vec<String>,
}

#[derive(Default)]
struct RowSum<'line> {
    display: String,
    amount: Amount,
    operations: BTreeSet<&'line str>,
}

/// The report of the lines dated in `from..=to` (days of the user's `calendar`), valued in `currency` at each
/// operation's day.
pub fn taxes_paid(
    lines: &[PaidTaxLine],
    book: &RateBook,
    calendar: &Calendar,
    from: NaiveDate,
    to: NaiveDate,
    currency: &str,
) -> TaxesPaidReport {
    let mut rows: BTreeMap<(PaidTaxKind, String), RowSum<'_>> = BTreeMap::new();
    let mut months: BTreeMap<String, Amount> = BTreeMap::new();
    let mut missing: BTreeSet<String> = BTreeSet::new();
    let mut total = Amount::ZERO;
    for line in lines {
        let Some(day) = tx_day(calendar, &line.timestamp).filter(|day| (from..=to).contains(day))
        else {
            continue;
        };
        let secs = unix_secs(&line.timestamp).unwrap_or_else(|| secs_or_now(&line.timestamp));
        let Some(value) = book.convert(line.amount, &line.currency, currency, secs) else {
            missing.insert(line.currency.trim().to_lowercase());
            continue;
        };
        let label = line.label.trim();
        let sum = rows
            .entry((line.kind, label.to_lowercase()))
            .or_insert_with(|| RowSum {
                display: label.to_string(),
                ..RowSum::default()
            });
        sum.amount += value;
        sum.operations.insert(&line.operation_id);
        if line.kind.counts_in_total() {
            total += value;
            *months
                .entry(format!("{:04}-{:02}", day.year(), day.month()))
                .or_default() += value;
        }
    }
    let mut rows: Vec<TaxPaidRow> = rows
        .into_iter()
        .map(|((kind, _), sum)| TaxPaidRow {
            kind,
            label: sum.display,
            amount: sum.amount,
            operations: u32::try_from(sum.operations.len()).unwrap_or(u32::MAX),
            in_total: kind.counts_in_total(),
        })
        .collect();
    rows.sort_by(|left, right| {
        right
            .in_total
            .cmp(&left.in_total)
            .then(right.amount.cmp(&left.amount))
            .then(left.kind.cmp(&right.kind))
    });
    TaxesPaidReport {
        currency: currency.to_lowercase(),
        total,
        rows,
        by_month: months
            .into_iter()
            .map(|(month, amount)| TaxPaidMonth { month, amount })
            .collect(),
        missing_rates: missing.into_iter().collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::{FxPoint, VaultDoc};

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn date(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn line(
        id: &str,
        day: &str,
        kind: PaidTaxKind,
        label: &str,
        raw: &str,
        code: &str,
    ) -> PaidTaxLine {
        PaidTaxLine {
            operation_id: id.into(),
            timestamp: format!("{day}T12:00:00Z"),
            kind,
            label: label.into(),
            amount: amount(raw),
            currency: code.into(),
        }
    }

    fn book() -> RateBook {
        let mut doc = VaultDoc::default();
        for (code, per_usd, day) in [("thb", "35", "2026-11-01"), ("thb", "30", "2026-12-01")] {
            doc.fx_cache.push(FxPoint {
                currency: code.into(),
                per_usd: amount(per_usd),
                ts: format!("{day}T00:00:00Z"),
                source: "test".into(),
            });
        }
        RateBook::build(&doc, Default::default())
    }

    fn report(lines: &[PaidTaxLine], code: &str) -> TaxesPaidReport {
        taxes_paid(
            lines,
            &book(),
            &Calendar::default(),
            date("2026-11-01"),
            date("2026-12-31"),
            code,
        )
    }

    #[test]
    fn taxes_paid_groups_by_kind_and_label_and_sums_the_period() {
        let lines = [
            line("a", "2026-11-05", PaidTaxKind::Vat, "VAT", "2", "usd"),
            line("b", "2026-11-20", PaidTaxKind::Vat, "vat ", "3", "usd"),
            line(
                "c",
                "2026-12-02",
                PaidTaxKind::SalesTax,
                "Sales",
                "1",
                "usd",
            ),
            line("d", "2027-01-02", PaidTaxKind::Vat, "VAT", "9", "usd"),
        ];
        let result = report(&lines, "usd");
        assert_eq!(result.total, amount("6"));
        assert_eq!(result.rows.len(), 2);
        assert_eq!(result.rows[0].kind, PaidTaxKind::Vat);
        assert_eq!(result.rows[0].amount, amount("5"));
        assert_eq!(result.rows[0].operations, 2);
        assert_eq!(result.rows[1].amount, amount("1"));
    }

    #[test]
    fn taxes_paid_splits_by_month_in_calendar_order() {
        let lines = [
            line("a", "2026-12-02", PaidTaxKind::Vat, "VAT", "2", "usd"),
            line("b", "2026-11-20", PaidTaxKind::Vat, "VAT", "3", "usd"),
            line("c", "2026-11-21", PaidTaxKind::Payment, "", "4", "usd"),
        ];
        let result = report(&lines, "usd");
        let months: Vec<(&str, Amount)> = result
            .by_month
            .iter()
            .map(|month| (month.month.as_str(), month.amount))
            .collect();
        assert_eq!(
            months,
            vec![("2026-11", amount("7")), ("2026-12", amount("2"))]
        );
    }

    #[test]
    fn taxes_paid_converts_at_the_operations_day() {
        let lines = [
            line("a", "2026-11-05", PaidTaxKind::Vat, "VAT", "350", "thb"),
            line("b", "2026-12-05", PaidTaxKind::Vat, "VAT", "300", "thb"),
        ];
        let result = report(&lines, "usd");
        assert_eq!(result.total, amount("20"), "350/35 + 300/30");
        assert!(result.missing_rates.is_empty());
    }

    #[test]
    fn taxes_paid_lists_a_currency_without_a_rate_and_leaves_the_line_out() {
        let lines = [
            line("a", "2026-11-05", PaidTaxKind::Vat, "VAT", "2", "usd"),
            line("b", "2026-11-06", PaidTaxKind::Vat, "VAT", "99", "xyz"),
        ];
        let result = report(&lines, "usd");
        assert_eq!(result.total, amount("2"));
        assert_eq!(result.missing_rates, vec!["xyz".to_string()]);
        assert_eq!(result.rows[0].operations, 1);
    }

    #[test]
    fn taxes_paid_counts_two_lines_of_one_operation_as_one_operation() {
        let lines = [
            line("a", "2026-11-05", PaidTaxKind::Vat, "VAT", "2", "usd"),
            line("a", "2026-11-05", PaidTaxKind::Vat, "VAT", "1", "usd"),
        ];
        assert_eq!(report(&lines, "usd").rows[0].operations, 1);
    }

    #[test]
    fn taxes_paid_service_charge_is_its_own_line_and_in_the_total() {
        let lines = [
            line("a", "2026-11-05", PaidTaxKind::Vat, "VAT", "2", "usd"),
            line(
                "a",
                "2026-11-05",
                PaidTaxKind::ServiceCharge,
                "Service 10%",
                "5",
                "usd",
            ),
        ];
        let result = report(&lines, "usd");
        assert_eq!(result.total, amount("7"));
        assert_eq!(result.by_month[0].amount, amount("7"));
        let service = result
            .rows
            .iter()
            .find(|row| row.kind == PaidTaxKind::ServiceCharge)
            .unwrap();
        assert_eq!(service.amount, amount("5"));
        assert!(service.in_total);
    }

    #[test]
    fn taxes_paid_withheld_income_and_dividend_tax_count_in_the_total_on_their_own_lines() {
        let lines = [
            line("a", "2026-11-05", PaidTaxKind::IncomeTax, "", "130", "usd"),
            line("b", "2026-11-20", PaidTaxKind::DividendTax, "", "15", "usd"),
            line("c", "2026-12-02", PaidTaxKind::Vat, "VAT", "2", "usd"),
        ];
        let result = report(&lines, "usd");
        assert_eq!(result.total, amount("147"));
        assert_eq!(result.rows.len(), 3);
        assert_eq!(result.rows[0].kind, PaidTaxKind::IncomeTax);
        assert!(result.rows.iter().all(|row| row.in_total));
    }

    #[test]
    fn taxes_paid_empty_period_is_an_empty_report() {
        let result = report(&[], "usd");
        assert!(result.rows.is_empty() && result.by_month.is_empty());
        assert_eq!(result.total, Amount::ZERO);
    }

    fn stamped(id: &str, timestamp: &str) -> PaidTaxLine {
        PaidTaxLine {
            timestamp: timestamp.into(),
            ..line(id, "2026-11-05", PaidTaxKind::Vat, "VAT", "2", "usd")
        }
    }

    fn months_in(zone: &str, lines: &[PaidTaxLine], from: &str, to: &str) -> Vec<String> {
        taxes_paid(
            lines,
            &book(),
            &Calendar::new(zone),
            date(from),
            date(to),
            "usd",
        )
        .by_month
        .into_iter()
        .map(|month| format!("{} {}", month.month, month.amount))
        .collect()
    }

    #[test]
    fn taxes_paid_cuts_the_month_at_the_users_midnight_east_of_utc() {
        let lines = [
            stamped("first", "2026-11-30T17:30:00Z"),
            stamped("last", "2026-11-30T16:30:00Z"),
        ];
        assert_eq!(
            months_in("Asia/Bangkok", &lines, "2026-11-01", "2026-12-31"),
            vec!["2026-11 2", "2026-12 2"],
            "00:30 on the 1st local is December, 23:30 on the 30th local is November"
        );
        assert_eq!(
            months_in("", &lines, "2026-11-01", "2026-12-31"),
            vec!["2026-11 4"],
            "a UTC vault keeps the UTC day"
        );
    }

    #[test]
    fn taxes_paid_period_uses_the_local_day_west_of_utc() {
        let lines = [stamped("late", "2026-12-01T03:30:00Z")];
        assert_eq!(
            months_in("America/New_York", &lines, "2026-11-01", "2026-11-30"),
            vec!["2026-11 2"],
            "22:30 on Nov 30 in New York"
        );
        assert!(months_in("America/New_York", &lines, "2026-12-01", "2026-12-31").is_empty());
    }
}
