//! The month plan as a draft over an open vault (budget rework W4): the preview writes nothing, applying writes
//! the whole draft once, and a bad draft is refused before anything is stored.

use crate::Amount;
use crate::model::store::StoreKind;
use crate::planning::plan_preview::draft_of;
use crate::service::test_support::*;
use crate::usecases::planning::plan_preview::{apply_month_plan, preview_month_plan};
use kopek_model::DailyBudgetMode;

const NOW: &str = "2026-03-10T12:00:00Z";

#[test]
fn the_preview_writes_nothing_and_apply_stores_the_draft() {
    let (_dir, mut vault) = empty_vault();
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let mut earned = income(&bank, "2000", "salary");
    at(&mut earned, "2026-03-02T10:00:00Z");
    crate::usecases::money::transactions::add_transaction(&mut vault, earned).unwrap();
    let stored = vault.doc.settings.clone();
    let mut draft = draft_of(&stored);
    draft.savings_rate = amount("0.3");
    draft.daily_budget_mode = DailyBudgetMode::UntilIncome;
    draft.manual_income = Some(amount("2000"));
    draft.carry_since = Some("2026-03".into());

    let preview = preview_month_plan(&vault, &draft, &[], secs(NOW), "UTC").unwrap();
    assert!(preview.changed);
    assert_eq!(preview.month, "2026-03");
    assert_eq!(preview.projection.len(), 31);
    assert_eq!(
        preview.before.put_aside,
        preview.before.income * stored.savings_rate
    );
    assert_eq!(
        preview.after.put_aside,
        preview.after.income * amount("0.3")
    );
    assert_eq!(vault.doc.settings, stored, "a preview stores nothing");

    let settings = apply_month_plan(&mut vault, &draft).unwrap();
    assert_eq!(settings.savings_rate, amount("0.3"));
    assert_eq!(settings.daily_budget_mode, DailyBudgetMode::UntilIncome);
    assert_eq!(settings.manual_income, Some(amount("2000")));
    assert_eq!(settings.carry_since.as_deref(), Some("2026-03"));
    assert!(settings.budget_configured);
    assert!(!settings.budget_currency.is_empty());
    let again = preview_month_plan(&vault, &draft_of(&settings), &[], secs(NOW), "UTC").unwrap();
    assert!(!again.changed);
    assert_eq!(again.before, again.after);
}

#[test]
fn a_bad_draft_is_refused_and_nothing_is_stored() {
    let (_dir, mut vault) = empty_vault();
    let stored = vault.doc.settings.clone();
    let mut draft = draft_of(&stored);
    draft.savings_rate = amount("1.5");
    assert!(preview_month_plan(&vault, &draft, &[], secs(NOW), "UTC").is_err());
    assert!(apply_month_plan(&mut vault, &draft).is_err());
    draft.savings_rate = amount("0.2");
    draft.carry_since = Some("march".into());
    assert!(apply_month_plan(&mut vault, &draft).is_err());
    draft.carry_since = None;
    draft.manual_income = Some(Amount::ZERO - amount("1"));
    assert!(apply_month_plan(&mut vault, &draft).is_err());
    assert_eq!(vault.doc.settings, stored);
    let unknown = ["nope".to_string()];
    assert!(preview_month_plan(&vault, &draft_of(&stored), &unknown, secs(NOW), "UTC").is_err());
}
