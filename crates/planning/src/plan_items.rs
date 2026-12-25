//! The month plan item by item (budget rework W3a): every planned income and payment of a month with its own date,
//! class and amount, and the one rule that says which scheduled payments are mandatory (decision D4). The daily
//! budget sums these items; the month flow shows them as rows.

use std::collections::HashSet;

use chrono::{Duration, NaiveDate};

use crate::automation_plan::automation_occurrences;
use crate::automations::automation_draft;
use crate::budget::store_currency;
use crate::flows::{classify, flow_value, native_amount};
use kopek_base::Amount;
use kopek_base::calendar::workdays::{WorkdayRules, WorkdayShift};
use kopek_base::calendar::{self, AUTOMATION_HOUR, Calendar, first_of_month};
use kopek_household::utilities::utility_bill;
use kopek_model::{
    Automation, StoreKind, Transaction, TxOrigin, UtilityKind, VaultDoc, draft_to_transaction,
};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;

/// The class a scheduled operation counts in (D4): a scheduled expense, a transfer to a person included, is
/// mandatory unless the payment's switch says otherwise; the switch can also make a move out of the budget
/// mandatory or a fixed-category payment flexible. Income, savings and moves between own accounts keep their class.
pub fn scheduled_class(class: FlowClass, mandatory: Option<bool>) -> FlowClass {
    match (class, mandatory) {
        (FlowClass::Daily, None | Some(true)) | (FlowClass::BudgetOut, Some(true)) => {
            FlowClass::Fixed
        }
        (FlowClass::Fixed, Some(false)) => FlowClass::Daily,
        (other, _) => other,
    }
}

/// Whether the plan counts on `automation`'s future runs: an optional one (a bonus) may not happen, so it is left out
/// of the planned sums; what it did book is actual money and counts as such.
pub(crate) fn is_counted_in_plan(automation: &Automation) -> bool {
    automation.active && !automation.optional
}

/// The automation that booked `tx`, by the operation's origin.
pub fn automation_id_of(tx: &Transaction) -> Option<&str> {
    match &tx.meta().origin {
        TxOrigin::Workflow { workflow_id, .. } => Some(workflow_id),
        TxOrigin::Automation { automation_id, .. } => Some(automation_id),
        _ => None,
    }
}

fn mandatory_switch(doc: &VaultDoc, automation_id: &str) -> Option<Option<bool>> {
    doc.workflows
        .iter()
        .find(|workflow| workflow.id == automation_id)
        .and_then(|workflow| workflow.automation.as_ref())
        .map(|spec| spec.mandatory)
}

/// Where a booked operation lands in the budget: its own class, read through [`scheduled_class`] when a scheduled
/// payment made it, so the plan and the fact of one payment are in one group.
pub(crate) fn booked_class(books: &Books<'_>, tx: &Transaction) -> FlowClass {
    let class = classify(books, tx);
    match automation_id_of(tx).and_then(|id| mandatory_switch(books.doc(), id)) {
        Some(mandatory) => scheduled_class(class, mandatory),
        None => class,
    }
}

/// The class the operations of `automation` are planned in; `probe` is what it books.
pub(crate) fn planned_class(
    books: &Books<'_>,
    automation: &Automation,
    probe: &Transaction,
) -> FlowClass {
    scheduled_class(classify(books, probe), automation.mandatory)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PlannedSource {
    Automation,
    /// A rent (`UtilityKind::Housing`) no automation pays.
    Utility,
    /// A loan's monthly payment no automation pays.
    Loan,
    UtilityBill,
}

/// One planned income or payment of a month.
#[derive(Debug, Clone, PartialEq)]
pub struct PlannedItem {
    pub source: PlannedSource,
    /// The automation, the utility item or the loan store.
    pub id: String,
    pub name: String,
    pub class: FlowClass,
    /// In the requested currency; zero without a rate (`no_rate`).
    pub value: Amount,
    pub no_rate: bool,
    /// The day the money moves; `None` for a loan without a due day.
    pub date: Option<NaiveDate>,
    /// The schedule's own date when a day off moved it (5 January paid on 31 December).
    pub planned_date: Option<NaiveDate>,
    /// The amount in its own currency (upper case).
    pub native: Option<(Amount, String)>,
    pub categories: Vec<String>,
    /// The account an automation's transfer pays into (a pot's account, a loan).
    pub into: Option<String>,
}

/// The store a transfer probe pays into: a loan an automation already pays.
fn paid_loan(probe: &Transaction) -> Option<String> {
    match probe {
        Transaction::Transfer(inner) => inner.to.store_id().map(str::to_string),
        _ => None,
    }
}

/// The schedule's own date of an occurrence that landed on `date`, when it differs.
fn unshifted_date(automation: &Automation, cal: &Calendar, date: NaiveDate) -> Option<NaiveDate> {
    if automation.workday_shift == WorkdayShift::None {
        return None;
    }
    let plain = Automation {
        workday_shift: WorkdayShift::None,
        ..automation.clone()
    };
    let rules = WorkdayRules::ru_default();
    let reach = Duration::days(20);
    automation_occurrences(
        &plain,
        cal,
        cal.start_of(date - reach) - 1,
        cal.start_of(date + reach) - 1,
    )
    .into_iter()
    .map(|(moment, _)| cal.date_of(moment))
    .find(|own| *own != date && automation.workday_shift.apply(*own, &rules) == date)
}

fn automation_items(
    books: &Books<'_>,
    automation: &Automation,
    cal: &Calendar,
    (first, last): (NaiveDate, NaiveDate),
    currency: &str,
    out: &mut Vec<PlannedItem>,
) -> Option<String> {
    let probe = draft_to_transaction(
        &automation_draft(automation),
        &automation.id,
        "",
        &calendar::iso(cal.at_local(first, AUTOMATION_HOUR)),
    );
    let loan = paid_loan(&probe);
    // Moved off days off: a payday on the 1st may land in the month before.
    let moments = automation_occurrences(
        automation,
        cal,
        cal.start_of(first) - 1,
        cal.start_of(last + Duration::days(1)) - 1,
    );
    if moments.is_empty() {
        return loan;
    }
    let class = planned_class(books, automation, &probe);
    let (value, missing) = flow_value(books.rate_book(), &probe, class, currency);
    for (moment, _) in moments {
        let date = cal.date_of(moment);
        out.push(PlannedItem {
            source: PlannedSource::Automation,
            id: automation.id.clone(),
            name: automation.name.clone(),
            class,
            value,
            no_rate: !missing.is_empty(),
            date: Some(date),
            planned_date: unshifted_date(automation, cal, date),
            native: native_amount(&probe, class),
            categories: probe.meta().categories.clone(),
            into: loan.clone(),
        });
    }
    loan
}

/// Planned incomes and payments of the month containing `date`, valued in `currency`: every occurrence of the
/// active automations by its class, rent (`Housing`) and loan payments that no automation already covers.
pub fn month_plan_items(
    books: &Books<'_>,
    automations: &[Automation],
    cal: &Calendar,
    date: NaiveDate,
    currency: &str,
) -> Vec<PlannedItem> {
    let book = books.rate_book();
    let first = first_of_month(date);
    let last = calendar::next_month(first) - Duration::days(1);
    let at = cal.start_of(first);
    let mut out = Vec::new();
    let mut paid_loans: HashSet<String> = HashSet::new();
    for automation in automations.iter().filter(|item| is_counted_in_plan(item)) {
        paid_loans.extend(automation_items(
            books,
            automation,
            cal,
            (first, last),
            currency,
            &mut out,
        ));
    }
    out.extend(bill_items(books, cal, first, currency));
    let mut fixed =
        |source, (id, name): (&str, &str), amount: Amount, code: &str, day, category| {
            let value = book.convert(amount, code, currency, at);
            out.push(PlannedItem {
                source,
                id: id.to_owned(),
                name: name.to_owned(),
                class: FlowClass::Fixed,
                value: value.unwrap_or(Amount::ZERO),
                no_rate: value.is_none(),
                date: day,
                planned_date: None,
                native: Some((amount, code.to_uppercase())),
                categories: category,
                into: None,
            });
        };
    for item in books
        .doc()
        .utility_items
        .iter()
        .filter(|item| kopek_household::utilities::item_is_live(books.doc(), item))
    {
        if let UtilityKind::Housing {
            amount,
            due_day,
            automation_id: None,
            ..
        } = &item.kind
        {
            fixed(
                PlannedSource::Utility,
                (&item.id, &item.name),
                *amount,
                &item.currency,
                Some(calendar::clamp_day(first, *due_day)),
                vec![item.category.clone()],
            );
        }
    }
    for store in &books.doc().stores {
        if store.kind != StoreKind::Liability || store.archived || paid_loans.contains(&store.id) {
            continue;
        }
        let Some(terms) = store.liability.as_ref() else {
            continue;
        };
        if let Some(payment) = terms.monthly_payment {
            fixed(
                PlannedSource::Loan,
                (&store.id, &store.name),
                payment,
                &store_currency(books, &store.id),
                terms.due_day.map(|day| calendar::clamp_day(first, day)),
                Vec::new(),
            );
        }
    }
    out
}

fn bill_items(
    books: &Books<'_>,
    cal: &Calendar,
    first: NaiveDate,
    currency: &str,
) -> Vec<PlannedItem> {
    let book = books.rate_book();
    let at = cal.start_of(first);
    let period = calendar::month_key(first);
    let mut out = Vec::new();
    for store in books
        .doc()
        .stores
        .iter()
        .filter(|store| !store.archived && store.property.is_some())
    {
        let Ok(bill) = utility_bill(books, &store.id, &period, cal.zone_name(), at) else {
            continue;
        };
        let mut value = Amount::ZERO;
        let mut no_rate = false;
        let mut natives: Vec<(Amount, String)> = Vec::new();
        let mut categories: Vec<String> = Vec::new();
        for line in bill
            .lines
            .iter()
            .filter(|line| !matches!(line.item.kind, UtilityKind::Housing { .. }))
        {
            let left = line.amount.or(line.estimate).unwrap_or(Amount::ZERO) - line.paid;
            if left <= Amount::ZERO {
                continue;
            }
            match book.convert(left, &line.item.currency, currency, at) {
                Some(converted) => value += converted,
                None => no_rate = true,
            }
            let code = line.item.currency.to_uppercase();
            match natives.iter_mut().find(|(_, known)| *known == code) {
                Some((sum, _)) => *sum += left,
                None => natives.push((left, code)),
            }
            if !categories.contains(&line.item.category) {
                categories.push(line.item.category.clone());
            }
        }
        if natives.is_empty() {
            continue;
        }
        out.push(PlannedItem {
            source: PlannedSource::UtilityBill,
            id: store.id.clone(),
            name: store.name.clone(),
            class: FlowClass::Fixed,
            value,
            no_rate,
            date: bill.pay_day.map(|day| calendar::clamp_day(first, day)),
            planned_date: None,
            native: (natives.len() == 1).then(|| natives.remove(0)),
            categories,
            into: None,
        });
    }
    out
}

#[cfg(test)]
#[path = "plan_items_tests.rs"]
mod tests;
