//! Tax deadline reminders (redesign v3.5, ADR 07; board «Taxes setup — USN 6»: «Напоминать о сроках — за 7 дней и за
//! 1 день»). Only while taxes are on and the switch is on; the deadlines of this year and the last one (the year's
//! tax and the 1 % fall in the next year).

use chrono::{Datelike, NaiveDate};

use crate::model::notify::NoticeRecord;
use crate::service::Session;
use kopek_reports::taxes::reserve::tax_notices as notices_of;

use super::board::get_tax_board;

pub fn tax_notices(
    vault: &Session,
    today: NaiveDate,
    ru: bool,
    delivered_at: &str,
) -> Vec<NoticeRecord> {
    let settings = &vault.doc.taxes;
    let foreign = super::personal::foreign_notice(vault, today, ru, delivered_at);
    if !settings.enabled || !settings.remind {
        return foreign.into_iter().collect();
    }
    [today.year() - 1, today.year()]
        .into_iter()
        .flat_map(|year| {
            notices_of(
                &get_tax_board(vault, Some(year), today).deadlines,
                today,
                ru,
                delivered_at,
            )
        })
        .chain(foreign)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ipc_contract::UpdateTaxSettingsInput;
    use crate::service::test_support::*;
    use crate::usecases::taxes::settings::update_tax_settings;
    use kopek_model::TaxRegime;

    fn day(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn tax_reminder_for_the_fixed_contributions_only_when_switched_on() {
        let (_dir, mut vault) = empty_vault();
        let today = day("2026-12-21");
        let turn = |vault: &mut Session, remind: bool| {
            update_tax_settings(
                vault,
                UpdateTaxSettingsInput {
                    enabled: Some(true),
                    regime: Some(TaxRegime::UsnIncome),
                    remind: Some(remind),
                    ..Default::default()
                },
                today,
            )
            .unwrap();
        };
        turn(&mut vault, false);
        assert!(tax_notices(&vault, today, true, "now").is_empty());
        turn(&mut vault, true);
        let told = tax_notices(&vault, today, true, "now");
        assert_eq!(
            told.len(),
            1,
            "the fixed contributions due 28 December: {told:?}"
        );
        assert!(told[0].body.contains("страховые взносы"));
    }
}
