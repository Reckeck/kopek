//! Moving to another room of the same company: the old room ends the day before, the new
//! one starts on the move date and its first payment is reduced by what the old room was
//! paid for beyond the move date. Pure decisions; the write is the scenario in
//! `usecases::household::rent_move`.

use std::collections::BTreeMap;

use chrono::{Datelike, Duration, NaiveDate};
use rust_decimal::Decimal;

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_base::utilities_formula::{self, FormulaIssue};
use kopek_model::{MoveCredit, Schedule, TransactionDraft, VaultDoc};
use kopek_model::{UtilityItem, UtilityKind, UtilityRate};
use kopek_money::books::Books;

use super::items::utility_item;
use super::payments::paid_by_month;
use super::rates::item_at;

/// The default way a company counts the unused days.
pub const DEFAULT_CREDIT_FORMULA: &str = "amount / days_in_month * days_left";

/// What the user fills in for a move.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RentMoveInput {
    /// The room moved from.
    pub item_id: String,
    /// The first day in the new room, `YYYY-MM-DD`.
    pub move_date: String,
    pub new_name: String,
    pub amount: Amount,
    pub due_day: u8,
    #[serde(default)]
    pub deposit: Option<Amount>,
    /// The new contract's end, `YYYY-MM-DD`.
    #[serde(default)]
    pub contract_to: Option<String>,
    /// Typed credit; `None` = computed.
    #[serde(default)]
    pub credit: Option<Amount>,
    /// The company's way of counting; `None` = the old room's, else the default.
    #[serde(default)]
    pub credit_formula: Option<String>,
}

/// The credit a move would give, live in the form.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RentMovePreview {
    /// By the formula and the days; zero when nothing is paid for the move month.
    pub computed: Amount,
    /// What will be credited: the typed amount, else `computed`.
    pub credit: Amount,
    pub manual: bool,
    /// The old room's price in force in the move month.
    pub old_amount: Amount,
    /// Paid for the old room in the move month.
    pub paid: Amount,
    pub days_used: u32,
    pub days_left: u32,
    pub days_in_month: u32,
    /// New deposit minus the old one.
    pub deposit_delta: Amount,
    /// The new room's first payment: amount − credit + deposit change, not below zero.
    pub first_payment: Amount,
    /// The formula in use.
    pub formula: String,
    pub issue: Option<FormulaIssue>,
}

/// What a move writes.
#[derive(Debug, Clone, PartialEq)]
pub struct RentMovePlan {
    /// The old room, ended.
    pub old: UtilityItem,
    pub new: UtilityItem,
    /// The automation that now pays the new room, if the old one had it.
    pub automation_id: Option<String>,
}

struct Housing<'item> {
    deposit: Option<Amount>,
    automation_id: Option<&'item String>,
    remind_days: u16,
    contact_id: Option<&'item String>,
    contract_from: Option<&'item String>,
}

fn housing(item: &UtilityItem) -> Result<Housing<'_>> {
    match &item.kind {
        UtilityKind::Housing {
            deposit,
            automation_id,
            remind_days,
            contact_id,
            contract_from,
            ..
        } => Ok(Housing {
            deposit: *deposit,
            automation_id: automation_id.as_ref(),
            remind_days: *remind_days,
            contact_id: contact_id.as_ref(),
            contract_from: contract_from.as_ref(),
        }),
        _ => Err(Error::InvalidInput("only rent can be moved".into())),
    }
}

fn parse_date(raw: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d")
        .map_err(|_| Error::InvalidInput("dates are YYYY-MM-DD".into()))
}

fn formula_of(input: &RentMoveInput, old: &UtilityItem) -> String {
    [
        input.credit_formula.as_deref(),
        old.credit_formula.as_deref(),
    ]
    .into_iter()
    .flatten()
    .map(str::trim)
    .find(|text| !text.is_empty())
    .unwrap_or(DEFAULT_CREDIT_FORMULA)
    .to_string()
}

fn variables(amount: Amount, month_days: u32, used: u32) -> BTreeMap<String, Decimal> {
    let left = month_days - used;
    [
        ("amount", amount.into_inner()),
        ("days_in_month", Decimal::from(month_days)),
        ("days_used", Decimal::from(used)),
        ("days_left", Decimal::from(left)),
    ]
    .into_iter()
    .map(|(name, value)| (name.to_string(), value))
    .collect()
}

/// The credit for the unused days of the old room, and the numbers behind it.
pub fn preview_rent_move(
    books: &Books<'_>,
    input: &RentMoveInput,
    zone: &str,
) -> Result<RentMovePreview> {
    let old = utility_item(books.doc(), &input.item_id)?;
    let old_housing = housing(old)?;
    let date = parse_date(&input.move_date)?;
    let month = calendar::month_key(date);
    let month_days = calendar::days_in_month(date);
    let used = date.day() - 1;
    let priced = item_at(old, &month);
    let old_amount = match &priced.kind {
        UtilityKind::Housing { amount, .. } => *amount,
        _ => Amount::ZERO,
    };
    let paid = paid_by_month(books, old, &Calendar::new(zone))
        .get(&month)
        .copied()
        .unwrap_or(Amount::ZERO);
    let formula = formula_of(input, old);
    let (computed, issue) = if paid.is_positive() {
        match utilities_formula::evaluate_with(&formula, &variables(old_amount, month_days, used)) {
            Ok(value) => (value.max(Amount::ZERO).min(paid), None),
            Err(issue) => (Amount::ZERO, Some(issue)),
        }
    } else {
        (Amount::ZERO, None)
    };
    let credit = input.credit.unwrap_or(computed);
    let deposit_delta = input.deposit.unwrap_or_default() - old_housing.deposit.unwrap_or_default();
    Ok(RentMovePreview {
        computed,
        credit,
        manual: input.credit.is_some(),
        old_amount,
        paid,
        days_used: used,
        days_left: month_days - used,
        days_in_month: month_days,
        deposit_delta,
        first_payment: (input.amount - credit + deposit_delta).max(Amount::ZERO),
        formula,
        issue,
    })
}

/// The move as the items it leaves behind: checks first, nothing is written.
pub fn plan_rent_move(
    books: &Books<'_>,
    input: &RentMoveInput,
    zone: &str,
    new_id: String,
) -> Result<RentMovePlan> {
    let old = utility_item(books.doc(), &input.item_id)?;
    let old_housing = housing(old)?;
    let date = parse_date(&input.move_date)?;
    if input.new_name.trim().is_empty() {
        return Err(Error::InvalidInput("name the new room".into()));
    }
    if !input.amount.is_positive() || input.credit.is_some_and(|value| value.is_negative()) {
        return Err(Error::InvalidInput(
            "rent must be positive, the credit not negative".into(),
        ));
    }
    if input.deposit.is_some_and(|value| value.is_negative()) || !(1..=31).contains(&input.due_day)
    {
        return Err(Error::InvalidInput(
            "check the deposit and the due day".into(),
        ));
    }
    if let Some(end) = input.contract_to.as_deref()
        && parse_date(end)? < date
    {
        return Err(Error::InvalidInput(
            "the contract ends before it starts".into(),
        ));
    }
    if let Some(start) = old_housing
        .contract_from
        .map(|raw| parse_date(raw))
        .transpose()?
        && date <= start
    {
        return Err(Error::InvalidInput(
            "move after the old contract starts".into(),
        ));
    }
    let preview = preview_rent_move(books, input, zone)?;
    if let Some(issue) = &preview.issue {
        return Err(Error::InvalidInput(format!(
            "formula, character {}: {}",
            issue.position, issue.text_en
        )));
    }
    let formula = (preview.formula != DEFAULT_CREDIT_FORMULA).then(|| preview.formula.clone());
    let mut ended = old.clone();
    ended.active = false;
    if let UtilityKind::Housing {
        contract_to,
        automation_id,
        ..
    } = &mut ended.kind
    {
        *contract_to = Some((date - Duration::days(1)).format("%Y-%m-%d").to_string());
        *automation_id = None;
    }
    let month = calendar::month_key(date);
    let kind = UtilityKind::Housing {
        amount: input.amount,
        deposit: input.deposit,
        due_day: input.due_day,
        automation_id: old_housing.automation_id.cloned(),
        contract_from: Some(input.move_date.trim().to_string()),
        contract_to: input
            .contract_to
            .clone()
            .filter(|raw| !raw.trim().is_empty()),
        remind_days: old_housing.remind_days,
        contact_id: old_housing.contact_id.cloned(),
        deposit_settled: false,
    };
    let new = UtilityItem {
        id: new_id,
        name: input.new_name.trim().to_string(),
        active: true,
        kind,
        currency: old.currency.clone(),
        property_id: old.property_id.clone(),
        store_id: old.store_id.clone(),
        category: old.category.clone(),
        rates: vec![UtilityRate {
            from: month.clone(),
            tariff: None,
            formula: None,
            amount: Some(input.amount),
        }],
        credit_formula: formula,
        move_credit: Some(MoveCredit {
            from_item: old.id.clone(),
            month,
            amount: preview.credit,
            manual: preview.manual,
            deposit_delta: preview.deposit_delta,
        }),
        archived_with_property: None,
        added_on: None,
    };
    Ok(RentMovePlan {
        automation_id: old_housing.automation_id.cloned(),
        old: ended,
        new,
    })
}

/// Point the rent automation at the new room: its amount, its day and the item its payments
/// are linked to.
pub fn retarget_rent_automation(doc: &mut VaultDoc, automation_id: &str, new: &UtilityItem) {
    let UtilityKind::Housing {
        amount, due_day, ..
    } = &new.kind
    else {
        return;
    };
    let Some(automation) = doc
        .workflows
        .iter_mut()
        .filter(|workflow| workflow.id == automation_id)
        .find_map(|workflow| workflow.automation.as_mut())
    else {
        return;
    };
    if let Schedule::Monthly { day } = &mut automation.schedule {
        *day = *due_day;
    }
    if let TransactionDraft::Payment(payment) = &mut automation.template {
        payment.amount = *amount;
        payment.meta.utility_item_id = Some(new.id.clone());
        payment.meta.comment.clone_from(&new.name);
    }
}
