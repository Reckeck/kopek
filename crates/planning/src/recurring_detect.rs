//! Payments that repeat by themselves in the history but that no automation makes: the same payee (or the same
//! note in the same category when there is no payee) paid about the same amount on about the same day of the month
//! in three or more months running. The budget's «what to do» list offers to automate them.

use std::collections::{BTreeMap, HashMap};

use chrono::Datelike;

use kopek_base::Amount;
use kopek_model::{AccountRef, PaymentTx, Transaction, TransactionDraft, TxOrigin, VaultDoc};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;

use crate::automation_plan::automations;
use crate::flows::Flow;
use crate::recurring::payee_key;

/// Months in a row the payment must repeat.
pub const MIN_MONTHS: u32 = 3;
/// Amounts within this share of each other count as equal, percent.
const AMOUNT_TOLERANCE_PCT: u32 = 10;
/// Days of the month the payment may drift between months.
const DAY_TOLERANCE: i64 = 5;
/// More payments than this to one payee in a month is a habit (a shop), not a bill.
const MAX_PER_MONTH: usize = 2;

/// A payment that repeats and is not automated.
#[derive(Debug, Clone, PartialEq)]
pub struct RecurringPayment {
    /// Stable id of the payee: contact, account, written payee or note.
    pub payee_key: String,
    /// What to show: the contact's name or the text as written.
    pub payee: String,
    pub category: Option<String>,
    /// The median amount, in the currency of the flows.
    pub amount: Amount,
    /// The median day of the month.
    pub day: u32,
    /// Consecutive months it repeated, up to the latest one of the window.
    pub months: u32,
}

#[derive(Clone, Copy)]
struct Occurrence {
    slot: usize,
    day: u32,
    amount: Amount,
}

struct Group {
    label: String,
    occurrences: Vec<Occurrence>,
}

fn within_tolerance(reference: Amount, other: Amount) -> bool {
    let allowed = reference.abs() * Amount::from(AMOUNT_TOLERANCE_PCT) / Amount::from(100u32);
    (other - reference).abs() <= allowed
}

fn label_of(doc: &VaultDoc, payment: &PaymentTx) -> String {
    let contact = payment.meta.contact_id.as_deref().or(match &payment.to {
        Some(AccountRef::Contact { contact_id, .. }) => Some(contact_id.as_str()),
        _ => None,
    });
    if let Some(name) = contact
        .and_then(|id| doc.contacts.iter().find(|candidate| candidate.id == id))
        .map(|found| found.name.clone())
    {
        return name;
    }
    match &payment.to {
        Some(AccountRef::Raw(text)) if !text.trim().is_empty() => text.trim().to_owned(),
        _ => payment.meta.comment.trim().to_owned(),
    }
}

/// The payments the flows of `window` (month keys, oldest first) come from, grouped by payee and first category.
fn groups(
    doc: &VaultDoc,
    flows: &[Flow],
    window: &[String],
) -> BTreeMap<(String, Option<String>), Group> {
    let payments: HashMap<&str, &PaymentTx> = doc
        .transactions
        .iter()
        .filter_map(|tx| match tx {
            Transaction::Payment(payment)
                if !matches!(payment.meta.origin, TxOrigin::Workflow { .. }) =>
            {
                Some((payment.meta.id.as_str(), payment))
            }
            _ => None,
        })
        .collect();
    let mut found: BTreeMap<(String, Option<String>), Group> = BTreeMap::new();
    for flow in flows {
        if !matches!(flow.class, FlowClass::Daily | FlowClass::Fixed) || !flow.priced() {
            continue;
        }
        let Some(slot) = window.iter().position(|key| *key == flow.month) else {
            continue;
        };
        let Some(payment) = payments.get(flow.tx_id.as_str()) else {
            continue;
        };
        let Some(key) = payee_key(payment) else {
            continue;
        };
        let group = found
            .entry((key, payment.meta.categories.first().cloned()))
            .or_insert_with(|| Group {
                label: label_of(doc, payment),
                occurrences: Vec::new(),
            });
        group.occurrences.push(Occurrence {
            slot,
            day: flow.date.day(),
            amount: flow.value,
        });
    }
    found
}

fn median_amount(mut values: Vec<Amount>) -> Amount {
    values.sort();
    values[values.len() / 2]
}

/// The months running up to the window's last one in which a payment like `anchor` was made, one per month.
fn run_like(anchor: &Occurrence, occurrences: &[Occurrence], slots: usize) -> Vec<Occurrence> {
    let mut run = Vec::new();
    for slot in (0..slots).rev() {
        let in_month: Vec<&Occurrence> = occurrences
            .iter()
            .filter(|candidate| candidate.slot == slot)
            .collect();
        if in_month.len() > MAX_PER_MONTH {
            break;
        }
        let like = in_month.into_iter().find(|candidate| {
            within_tolerance(anchor.amount, candidate.amount)
                && (i64::from(candidate.day) - i64::from(anchor.day)).abs() <= DAY_TOLERANCE
        });
        match like {
            Some(found) => run.push(*found),
            None => break,
        }
    }
    run
}

fn best_run(occurrences: &[Occurrence], slots: usize) -> Vec<Occurrence> {
    occurrences
        .iter()
        .map(|anchor| run_like(anchor, occurrences, slots))
        .max_by_key(Vec::len)
        .unwrap_or_default()
}

/// What an automation's payment looks like, in the flows' currency.
struct Automated {
    key: Option<String>,
    category: Option<String>,
    amount: Option<Amount>,
}

fn automated(books: &Books<'_>, currency: &str, now: i64) -> Vec<Automated> {
    let book = books.rate_book();
    automations(books)
        .into_iter()
        .filter(|automation| automation.active)
        .filter_map(|automation| match &automation.template {
            TransactionDraft::Payment(payment) => Some(Automated {
                key: payee_key(payment),
                category: payment.meta.categories.first().cloned(),
                amount: book.convert(payment.amount.abs(), &payment.asset.symbol, currency, now),
            }),
            _ => None,
        })
        .collect()
}

fn covered(candidate: &RecurringPayment, automations: &[Automated]) -> bool {
    automations.iter().any(|automation| {
        automation.key.as_deref() == Some(candidate.payee_key.as_str())
            || (automation.category == candidate.category
                && automation.category.is_some()
                && automation
                    .amount
                    .is_some_and(|amount| within_tolerance(candidate.amount, amount)))
    })
}

/// The repeating payments of `window` (the last full months, oldest first, as `YYYY-MM`) that no active automation
/// covers: by payee, or by category and amount. A payment counts when it repeated in at least [`MIN_MONTHS`]
/// months in a row ending with the window's last month, so a cancelled subscription does not show up.
/// Payments an automation made are not looked at. Biggest first.
pub fn unautomated_recurring(
    books: &Books<'_>,
    flows: &[Flow],
    window: &[String],
    currency: &str,
    now: i64,
) -> Vec<RecurringPayment> {
    let automations = automated(books, currency, now);
    let mut found: Vec<RecurringPayment> = groups(books.doc(), flows, window)
        .into_iter()
        .filter_map(|((payee_key, category), group)| {
            let run = best_run(&group.occurrences, window.len());
            let months = run.len() as u32;
            if months < MIN_MONTHS {
                return None;
            }
            let mut days: Vec<u32> = run.iter().map(|each| each.day).collect();
            days.sort_unstable();
            Some(RecurringPayment {
                payee_key,
                payee: group.label,
                category,
                amount: median_amount(run.iter().map(|each| each.amount).collect()),
                day: days[days.len() / 2],
                months,
            })
        })
        .filter(|candidate| !covered(candidate, &automations))
        .collect();
    found.sort_by_key(|candidate| std::cmp::Reverse(candidate.amount));
    found
}
