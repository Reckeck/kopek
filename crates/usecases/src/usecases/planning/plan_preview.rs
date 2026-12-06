//! The month plan as a draft (budget rework W4): the preview joins `planning::plan_preview` with the goals'
//! progress and writes nothing; applying writes the whole draft in one `vault.transact`.

use crate::error::{Error, Result};
use crate::money::month_balance::parse_carry_since;
use crate::planning::emergency::emergency_fund_status;
use crate::planning::plan_preview::{
    PlanDraft, PlanPreview, PutAside, check_draft, plan_preview, pot_effects, rule_of,
};
use crate::planning::savings::live_rule;
use crate::service::Session;
use crate::usecases::planning::goals::goal_progress;
use kopek_base::calendar::Calendar;
use kopek_model::Settings;

fn checked(vault: &Session, draft: &PlanDraft, store_ids: &[String]) -> Result<Option<String>> {
    check_draft(draft)?;
    if let Some(id) = store_ids
        .iter()
        .find(|id| !vault.doc.stores.iter().any(|store| &store.id == *id))
    {
        return Err(Error::Missing(format!("store {id}")));
    }
    parse_carry_since(draft.carry_since.as_deref())
}

/// What the stored plan gives and what `draft` would; `store_ids` narrows the projection (empty = all everyday
/// accounts).
pub fn preview_month_plan(
    vault: &Session,
    draft: &PlanDraft,
    store_ids: &[String],
    now: i64,
    zone: &str,
) -> Result<PlanPreview> {
    checked(vault, draft, store_ids)?;
    let books = vault.books();
    let mut preview = plan_preview(&books, now, zone, draft, store_ids);
    let settings = &vault.doc.settings;
    let (stored, drafted) = (
        live_rule(&vault.doc, &settings.put_aside),
        live_rule(&vault.doc, rule_of(draft, settings)),
    );
    let fund = emergency_fund_status(&books, now, zone);
    preview.goals = pot_effects(
        &books,
        &goal_progress(&books, now, zone),
        Some(&fund),
        (
            PutAside {
                pool: preview.before.put_aside,
                rule: &stored,
            },
            PutAside {
                pool: preview.after.put_aside,
                rule: &drafted,
            },
        ),
        &preview.currency,
        now,
        Calendar::new(zone).date_of(now),
    );
    Ok(preview)
}

/// Store the draft: what `update_settings` and `set_carry_over` write one by one, in one write. A draft equal to
/// the stored plan writes nothing.
pub fn apply_month_plan(vault: &mut Session, draft: &PlanDraft) -> Result<Settings> {
    let carry_since = checked(vault, draft, &[])?;
    let mut next = vault.doc.settings.clone();
    if next.savings_rate != draft.savings_rate || next.daily_budget_mode != draft.daily_budget_mode
    {
        next.budget_configured = true;
    }
    next.savings_rate = draft.savings_rate;
    next.daily_budget_mode = draft.daily_budget_mode;
    next.manual_income = draft.manual_income.filter(|value| value.is_positive());
    next.manual_expenses = draft.manual_expenses.filter(|value| value.is_positive());
    next.carry_since = carry_since;
    if let Some(rule) = &draft.put_aside {
        next.put_aside = rule.clone();
    }
    // As in `update_settings`: the usual month is typed in the budget currency, so it is fixed with it.
    let typed = next.manual_income != vault.doc.settings.manual_income
        || next.manual_expenses != vault.doc.settings.manual_expenses;
    if typed
        && next.budget_currency.is_empty()
        && (next.manual_income.is_some() || next.manual_expenses.is_some())
    {
        next.budget_currency = vault.base_currency.trim().to_lowercase();
    }
    if next == vault.doc.settings {
        return Ok(next);
    }
    vault.transact(|tx| {
        tx.doc_mut().settings = next.clone();
        Ok(next)
    })
}
