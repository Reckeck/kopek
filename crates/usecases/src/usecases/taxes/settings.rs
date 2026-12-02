//! «Налоги и отчётность» (redesign v3.5, ADR 07): read the tax object with one year's values, change the given parts.
//! The checks are formats and ranges only; no rate is judged right or wrong (v35-q4: the values are the user's).

use chrono::{Datelike, NaiveDate};

use crate::error::{Error, Result};
use crate::ipc_contract::{TaxSettingsView, TaxYearInput, UpdateTaxSettingsInput};
use crate::service::Session;
use kopek_base::Amount;
use kopek_model::{PersonalTaxes, Requisites, TaxDate, TaxReserve, TaxSettings, TaxYear};

fn invalid(message: impl Into<String>) -> Error {
    Error::InvalidInput(message.into())
}

/// The years a value can be kept for.
const YEARS: std::ops::RangeInclusive<i32> = 2000..=2100;

/// The tax object and `year`'s values (the built-in ones until the user saves that year).
pub fn tax_settings_view(settings: &TaxSettings, year: i32) -> TaxSettingsView {
    TaxSettingsView {
        settings: settings.clone(),
        year,
        values: settings.year(year),
    }
}

/// `get_tax_settings`: the year defaults to the one of `today`.
pub fn get_tax_settings(vault: &Session, year: Option<i32>, today: NaiveDate) -> TaxSettingsView {
    tax_settings_view(&vault.doc.taxes, year.unwrap_or(today.year()))
}

fn check_percent(name: &str, value: Amount) -> Result<()> {
    let hundred = Amount::parse("100")?;
    if value.is_negative() || value > hundred {
        return Err(invalid(format!("{name} must be a percent from 0 to 100")));
    }
    Ok(())
}

fn check_sum(name: &str, value: Amount) -> Result<()> {
    if value.is_negative() || !value.within_input_bound() {
        return Err(invalid(format!("{name} must be zero or more")));
    }
    Ok(())
}

fn check_day(name: &str, day: u8) -> Result<()> {
    if !(1..=31).contains(&day) {
        return Err(invalid(format!("{name} must be a day from 1 to 31")));
    }
    Ok(())
}

fn check_date(name: &str, date: TaxDate) -> Result<()> {
    // A leap year, so 29 February is a real date.
    if NaiveDate::from_ymd_opt(2024, u32::from(date.month), u32::from(date.day)).is_none() {
        return Err(invalid(format!("{name} is not a date")));
    }
    Ok(())
}

fn check_year(input: &TaxYearInput) -> Result<()> {
    if !YEARS.contains(&input.year) {
        return Err(invalid("the tax year is out of range"));
    }
    let values = &input.values;
    for (name, rate) in [
        ("usn_income_rate", values.usn_income_rate),
        ("usn_expense_rate", values.usn_expense_rate),
        ("usn_minimum_rate", values.usn_minimum_rate),
        ("npd_individual_rate", values.npd_individual_rate),
        ("npd_company_rate", values.npd_company_rate),
        ("extra_rate", values.extra_rate),
    ] {
        check_percent(name, rate)?;
    }
    for (name, sum) in [
        ("npd_income_limit", values.npd_income_limit),
        ("fixed_contributions", values.fixed_contributions),
        ("extra_threshold", values.extra_threshold),
    ] {
        check_sum(name, sum)?;
    }
    check_day("npd_due_day", values.npd_due_day)?;
    check_day("advance_day", values.advance_day)?;
    for (name, date) in [
        ("fixed_due", values.fixed_due),
        ("extra_due", values.extra_due),
        ("declaration_due", values.declaration_due),
        ("foreign_report_due", values.foreign_report_due),
        ("tax_due", values.tax_due),
    ] {
        check_date(name, date)?;
    }
    Ok(())
}

fn check_reserve(reserve: &TaxReserve) -> Result<()> {
    check_percent("reserve percent", reserve.percent)?;
    check_percent("reserve extra_percent", reserve.extra_percent)?;
    check_sum("reserve extra_threshold", reserve.extra_threshold)?;
    for (year, sum) in &reserve.topped_up {
        if year.parse::<i32>().is_err() {
            return Err(invalid(format!(
                "reserve topped_up year {year} is not a year"
            )));
        }
        check_sum("reserve topped_up", *sum)?;
    }
    Ok(())
}

fn check_personal(personal: &PersonalTaxes) -> Result<()> {
    personal
        .crypto_rate
        .map_or(Ok(()), |rate| check_percent("crypto_rate", rate))
}

/// Empty, or exactly `lengths` digits.
fn digits(name: &str, value: &str, lengths: &[usize]) -> Result<()> {
    let value = value.trim();
    if value.is_empty()
        || (value.bytes().all(|byte| byte.is_ascii_digit()) && lengths.contains(&value.len()))
    {
        return Ok(());
    }
    Err(invalid(format!("{name} must be {lengths:?} digits")))
}

/// ИНН (10 or 12 digits) and ОГРНИП (15 digits), the formats the spec's requisites name; the rest is free text.
fn check_requisites(requisites: &Requisites) -> Result<()> {
    digits("inn", &requisites.inn, &[10, 12])?;
    digits("ogrnip", &requisites.ogrnip, &[15])
}

fn year_values(input: TaxYearInput, today: NaiveDate) -> TaxYear {
    let mut values = input.values;
    values.checked_on = input.confirm.then(|| today.format("%Y-%m-%d").to_string());
    values
}

/// `update_tax_settings`: checks every given part, then writes them in one `transact`; returns the view of the
/// changed year (or of `today`'s year).
pub fn update_tax_settings(
    vault: &mut Session,
    input: UpdateTaxSettingsInput,
    today: NaiveDate,
) -> Result<TaxSettingsView> {
    if let Some(year) = &input.year {
        check_year(year)?;
    }
    if let Some(reserve) = &input.reserve {
        check_reserve(reserve)?;
    }
    if let Some(personal) = &input.personal {
        check_personal(personal)?;
    }
    if let Some(requisites) = &input.requisites {
        check_requisites(requisites)?;
    }
    if let Some(left) = input.npd_deduction_left {
        check_sum("npd_deduction_left", left)?;
        if left > TaxSettings::default().npd_deduction_start() {
            return Err(invalid("npd_deduction_left is at most the whole deduction"));
        }
    }
    let shown = input.year.as_ref().map_or(today.year(), |year| year.year);
    vault.transact(|tx| {
        let taxes = &mut tx.doc_mut().taxes;
        if let Some(enabled) = input.enabled {
            taxes.enabled = enabled;
        }
        if let Some(regime) = input.regime {
            taxes.regime = regime;
        }
        if let Some(reserve) = input.reserve {
            taxes.reserve = reserve;
        }
        if let Some(remind) = input.remind {
            taxes.remind = remind;
        }
        if let Some(personal) = input.personal {
            taxes.personal = personal;
        }
        if let Some(requisites) = input.requisites {
            taxes.requisites = requisites;
        }
        if let Some(left) = input.npd_deduction_left {
            taxes.npd_deduction_left = Some(left);
        }
        if let Some(year) = input.year {
            let number = year.year;
            taxes.years.insert(number, year_values(year, today));
        }
        Ok(tax_settings_view(taxes, shown))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::TaxRegime;

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    #[test]
    fn tax_settings_start_off_with_the_built_in_year() {
        let (_dir, vault) = crate::service::test_support::empty_vault();
        let view = get_tax_settings(&vault, None, day("2026-12-01"));
        assert!(!view.settings.enabled);
        assert_eq!(view.year, 2026);
        assert_eq!(view.values, TaxYear::built_in(2026));
    }

    #[test]
    fn tax_settings_a_confirmed_year_is_stamped_and_turning_off_keeps_it() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let today = day("2026-12-01");
        let mut values = TaxYear::built_in(2026);
        values.usn_income_rate = amount("4");
        let view = update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(true),
                regime: Some(TaxRegime::UsnIncome),
                year: Some(TaxYearInput {
                    year: 2026,
                    values,
                    confirm: true,
                }),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        assert_eq!(view.values.usn_income_rate, amount("4"));
        assert_eq!(view.values.checked_on.as_deref(), Some("2026-12-01"));

        let off = update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                enabled: Some(false),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        assert!(!off.settings.enabled);
        assert_eq!(
            off.settings.regime,
            TaxRegime::UsnIncome,
            "turning off keeps the values"
        );
        assert_eq!(off.values.usn_income_rate, amount("4"));
    }

    #[test]
    fn tax_settings_refuse_a_wrong_percent_date_or_requisite_and_change_nothing() {
        let (_dir, mut vault) = crate::service::test_support::empty_vault();
        let today = day("2026-12-01");
        let mut refuse = |input: UpdateTaxSettingsInput| {
            assert!(update_tax_settings(&mut vault, input, today).is_err());
        };
        let mut rate = TaxYear::built_in(2026);
        rate.usn_income_rate = amount("101");
        refuse(UpdateTaxSettingsInput {
            year: Some(TaxYearInput {
                year: 2026,
                values: rate,
                confirm: false,
            }),
            ..Default::default()
        });
        let mut date = TaxYear::built_in(2026);
        date.fixed_due = TaxDate {
            month: 2,
            day: 30,
            next_year: false,
        };
        refuse(UpdateTaxSettingsInput {
            year: Some(TaxYearInput {
                year: 2026,
                values: date,
                confirm: false,
            }),
            ..Default::default()
        });
        refuse(UpdateTaxSettingsInput {
            requisites: Some(Requisites {
                inn: "12345".into(),
                ..Default::default()
            }),
            ..Default::default()
        });
        refuse(UpdateTaxSettingsInput {
            requisites: Some(Requisites {
                ogrnip: "3123456789012".into(),
                ..Default::default()
            }),
            ..Default::default()
        });
        refuse(UpdateTaxSettingsInput {
            reserve: Some(TaxReserve {
                percent: amount("-1"),
                ..Default::default()
            }),
            ..Default::default()
        });
        assert_eq!(vault.doc.taxes, TaxSettings::default());

        let fine = update_tax_settings(
            &mut vault,
            UpdateTaxSettingsInput {
                requisites: Some(Requisites {
                    inn: "771234567890".into(),
                    ogrnip: "312345678901234".into(),
                    ..Default::default()
                }),
                ..Default::default()
            },
            today,
        )
        .unwrap();
        assert_eq!(fine.settings.requisites.inn, "771234567890");
    }
}
