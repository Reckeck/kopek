//! Savings as one list of pots (budget rework W5): a goal, an envelope without a goal and the emergency fund
//! are the same kind of thing — money set aside for something, held in one or several currencies. The stored
//! records stay goals, envelopes and the fund; this module reads them as pots and splits the month's put-aside
//! between them by the stored rule. It reads the books, never transacts.

use std::collections::HashSet;

use crate::emergency::EmergencyStatus;
use crate::goals::{GoalProgress, hundred};
use kopek_base::{Amount, Error, Result};
use kopek_model::{Envelope, Goal, PotShare, PutAsideRule, VaultDoc};
use kopek_money::books::Books;

/// The key of the emergency fund among the pots.
pub const FUND_KEY: &str = "fund";

/// Where a part of a pot is kept.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PotPlace {
    pub store_id: String,
    /// The envelope that earmarks it; `None` for the fund (the whole account) and a goal without envelopes.
    pub envelope_id: Option<String>,
    pub amount: Amount,
}

/// One currency of a pot: what is saved in it, against its own target when there is one.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PartProgress {
    /// Lowercase code.
    pub currency: String,
    pub saved: Amount,
    pub target: Option<Amount>,
    /// `saved / target × 100`; no exchange rate is in it.
    pub pct: Option<Amount>,
    pub places: Vec<PotPlace>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum PotKind {
    Fund,
    Goal,
    Envelope,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SavingsPot {
    /// `fund`, `goal:<id>` or `envelope:<id>`: what the put-aside rule names.
    pub key: String,
    pub kind: PotKind,
    /// The goal's or the envelope's id. For the fund: the goal that is the fund (`EmergencyFund.goal_id`), whose
    /// row the fund takes — `deadline` and `balances` are then that goal's; `None` without one.
    pub id: Option<String>,
    /// Empty for the fund: the interface words it.
    pub name: String,
    pub deadline: Option<String>,
    /// Everything in the pot, in the budget currency at today's rates.
    pub total: Amount,
    /// The targets together, in the budget currency; `None` for a pot without a target.
    pub target_total: Option<Amount>,
    /// `total / target_total × 100`: the parts' percents weighted by their targets' value.
    pub pct: Option<Amount>,
    pub balances: Vec<PartProgress>,
    /// The fund: months of mandatory spending covered, and how many it aims at.
    pub months_covered: Option<Amount>,
    pub target_months: Option<u8>,
    /// What the rule gives the pot of this month's put-aside, in the budget currency.
    pub month_planned: Amount,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CurrencySum {
    pub currency: String,
    pub amount: Amount,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SavingsList {
    /// The budget currency of every valued sum here.
    pub currency: String,
    /// All pots together; money counted by two pots (a goal's envelope on a fund account) is counted once.
    pub total: Amount,
    /// The same money by the currency it is held in.
    pub by_currency: Vec<CurrencySum>,
    /// This month's put-aside (income × share) the rule splits.
    pub put_aside: Amount,
    /// The part of it no line of the rule takes.
    pub unassigned: Amount,
    pub rule: PutAsideRule,
    pub pots: Vec<SavingsPot>,
}

pub fn goal_key(id: &str) -> String {
    format!("goal:{id}")
}

pub fn envelope_key(id: &str) -> String {
    format!("envelope:{id}")
}

/// The rules a put-aside rule is held to: every line names a pot once and carries either a share (0..100) or a
/// fixed sum, and the shares together are not above 100 %.
pub fn check_rule(rule: &PutAsideRule) -> Result<()> {
    let mut seen = HashSet::new();
    let mut shares = Amount::ZERO;
    for line in &rule.pots {
        let known = line.pot == FUND_KEY
            || ["goal:", "envelope:"].iter().any(|prefix| {
                line.pot
                    .strip_prefix(prefix)
                    .is_some_and(|id| !id.is_empty())
            });
        if !known {
            return Err(Error::InvalidInput(format!(
                "put-aside rule: unknown pot {}",
                line.pot
            )));
        }
        if !seen.insert(line.pot.as_str()) {
            return Err(Error::InvalidInput(
                "put-aside rule: a pot is listed twice".into(),
            ));
        }
        match (line.share, line.fixed) {
            (Some(share), None) if !share.is_negative() && share <= hundred() => shares += share,
            (None, Some(fixed)) if !fixed.is_negative() => {}
            _ => {
                return Err(Error::InvalidInput(
                    "put-aside rule: a pot takes either a share of 0–100% or a fixed sum".into(),
                ));
            }
        }
    }
    if shares > hundred() {
        return Err(Error::InvalidInput(
            "put-aside rule: the shares are above 100%".into(),
        ));
    }
    Ok(())
}

/// The rule without the lines of pots that no longer exist.
pub fn live_rule(doc: &VaultDoc, rule: &PutAsideRule) -> PutAsideRule {
    PutAsideRule {
        pots: rule
            .pots
            .iter()
            .filter(|line| pot_exists(doc, &line.pot))
            .cloned()
            .collect(),
    }
}

fn pot_exists(doc: &VaultDoc, key: &str) -> bool {
    if key == FUND_KEY {
        return doc.emergency_fund.is_set();
    }
    if let Some(id) = key.strip_prefix("goal:") {
        return doc.goals.iter().any(|goal| goal.id == id && goal.active);
    }
    key.strip_prefix("envelope:").is_some_and(|id| {
        doc.envelopes
            .iter()
            .any(|envelope| envelope.id == id && envelope.goal_id.is_none())
    })
}

/// `pool` split by the rule, in the rule's order: the fixed sums first, then the shares of the whole pool; a
/// line gets at most what is still left. What no line takes is not in the result.
pub fn split_put_aside(rule: &PutAsideRule, pool: Amount) -> Vec<(String, Amount)> {
    let mut left = pool.max(Amount::ZERO);
    let mut out: Vec<(String, Amount)> = rule
        .pots
        .iter()
        .map(|line| (line.pot.clone(), Amount::ZERO))
        .collect();
    let mut give = |index: usize, asked: Amount, left: &mut Amount| {
        let got = asked.max(Amount::ZERO).min(*left);
        out[index].1 = got;
        *left -= got;
    };
    for (index, line) in rule.pots.iter().enumerate() {
        if let Some(fixed) = line.fixed {
            give(index, fixed, &mut left);
        }
    }
    for (index, line) in rule.pots.iter().enumerate() {
        if let (Some(share), None) = (line.share, line.fixed) {
            give(index, pool * share / hundred(), &mut left);
        }
    }
    out
}

fn part(currency: &str, target: Option<Amount>, places: Vec<PotPlace>) -> PartProgress {
    let saved = places
        .iter()
        .fold(Amount::ZERO, |sum, place| sum + place.amount);
    PartProgress {
        currency: currency.to_string(),
        saved,
        target,
        pct: target
            .filter(|value| value.is_positive())
            .map(|value| (saved / value * hundred()).round(1)),
        places,
    }
}

fn place_of(envelope: &Envelope) -> PotPlace {
    PotPlace {
        store_id: envelope.store_id.clone(),
        envelope_id: Some(envelope.id.clone()),
        amount: envelope.allocated,
    }
}

/// The targets of a goal by currency: its parts, else the one target it always had.
pub fn goal_targets(goal: &Goal) -> Vec<(String, Amount)> {
    if goal.parts.is_empty() {
        return vec![(goal.currency.to_lowercase(), goal.target_amount)];
    }
    goal.parts
        .iter()
        .map(|item| (item.currency.to_lowercase(), item.target_amount))
        .collect()
}

/// A goal by currency: every target with the envelopes of that currency, then what it holds in a currency it
/// has no target for. A goal of one target and no envelope keeps `saved_whole` (its share of its accounts).
pub fn goal_parts(doc: &VaultDoc, goal: &Goal, saved_whole: Amount) -> Vec<PartProgress> {
    let linked: Vec<&Envelope> = doc
        .envelopes
        .iter()
        .filter(|envelope| envelope.goal_id.as_deref() == Some(goal.id.as_str()))
        .collect();
    let targets = goal_targets(goal);
    if linked.is_empty() && goal.parts.is_empty() {
        let mut only = part(&targets[0].0, Some(targets[0].1), Vec::new());
        only.saved = saved_whole;
        only.pct = Some((saved_whole / targets[0].1 * hundred()).round(1));
        return vec![only];
    }
    let of = |currency: &str| -> Vec<PotPlace> {
        linked
            .iter()
            .filter(|envelope| envelope.asset.symbol.eq_ignore_ascii_case(currency))
            .map(|envelope| place_of(envelope))
            .collect()
    };
    let mut out: Vec<PartProgress> = targets
        .iter()
        .map(|(currency, target)| part(currency, Some(*target), of(currency)))
        .collect();
    for envelope in &linked {
        let currency = envelope.asset.symbol.to_lowercase();
        if !out.iter().any(|item| item.currency == currency) {
            out.push(part(&currency, None, of(&currency)));
        }
    }
    out
}

/// The targets of a goal together in its own currency at today's rates; a target without a rate is left out.
pub fn goal_target_total(books: &Books<'_>, goal: &Goal, now: i64) -> Amount {
    if goal.parts.is_empty() {
        return goal.target_amount;
    }
    let book = books.rate_book();
    goal.parts.iter().fold(Amount::ZERO, |sum, item| {
        sum + book
            .convert(item.target_amount, &item.currency, &goal.currency, now)
            .unwrap_or(Amount::ZERO)
    })
}

fn valued(books: &Books<'_>, amount: Amount, from: &str, to: &str, now: i64) -> Amount {
    books
        .rate_book()
        .convert(amount, from, to, now)
        .unwrap_or(Amount::ZERO)
}

fn pct_of(total: Amount, target: Option<Amount>) -> Option<Amount> {
    target
        .filter(|value| value.is_positive())
        .map(|value| (total / value * hundred()).round(1))
}

fn fund_pot(books: &Books<'_>, status: &EmergencyStatus) -> SavingsPot {
    let doc = books.doc();
    let mut balances: Vec<PartProgress> = Vec::new();
    for store_id in &status.fund.scope.store_ids {
        for holding in doc
            .holdings
            .iter()
            .filter(|holding| &holding.store_id == store_id && holding.quantity.is_positive())
        {
            let currency = holding.asset.symbol.to_lowercase();
            let place = PotPlace {
                store_id: store_id.clone(),
                envelope_id: None,
                amount: holding.quantity,
            };
            match balances.iter_mut().find(|item| item.currency == currency) {
                Some(found) => {
                    found.saved += place.amount;
                    found.places.push(place);
                }
                None => balances.push(part(&currency, None, vec![place])),
            }
        }
    }
    let target_total = status
        .e_mand
        .map(|month| month * Amount::from(u32::from(status.fund.target_months)));
    SavingsPot {
        key: FUND_KEY.into(),
        kind: PotKind::Fund,
        id: None,
        name: String::new(),
        deadline: None,
        total: status.total,
        target_total,
        pct: pct_of(status.total, target_total),
        balances,
        months_covered: status.months_covered,
        target_months: Some(status.fund.target_months),
        month_planned: Amount::ZERO,
    }
}

/// Every pot: the fund when it is set, the active goals by importance, then the envelopes without a goal.
/// `put_aside` is this month's put-aside in the budget `currency`.
pub fn savings_list(
    books: &Books<'_>,
    progress: &[GoalProgress],
    fund: &EmergencyStatus,
    put_aside: Amount,
    currency: &str,
    now: i64,
) -> SavingsList {
    let doc = books.doc();
    let mut pots: Vec<SavingsPot> = Vec::new();
    if fund.fund.is_set() {
        pots.push(fund_pot(books, fund));
    }
    for item in progress {
        let goal = &item.goal;
        let total = valued(books, item.saved, &goal.currency, currency, now);
        let target_total = Some(valued(
            books,
            goal_target_total(books, goal, now),
            &goal.currency,
            currency,
            now,
        ));
        pots.push(SavingsPot {
            key: goal_key(&goal.id),
            kind: PotKind::Goal,
            id: Some(goal.id.clone()),
            name: goal.name.clone(),
            deadline: goal.deadline.clone(),
            total,
            target_total,
            pct: Some(item.pct),
            balances: item.parts.clone(),
            months_covered: None,
            target_months: None,
            month_planned: Amount::ZERO,
        });
    }
    for envelope in doc
        .envelopes
        .iter()
        .filter(|envelope| envelope.goal_id.is_none())
    {
        let symbol = envelope.asset.symbol.to_lowercase();
        let usd = books.price_usd(&envelope.asset.key());
        let to_budget = |amount: Amount| valued(books, amount * usd, "usd", currency, now);
        let total = to_budget(envelope.allocated);
        let target_total = envelope.target.map(to_budget);
        pots.push(SavingsPot {
            key: envelope_key(&envelope.id),
            kind: PotKind::Envelope,
            id: Some(envelope.id.clone()),
            name: envelope.name.clone(),
            deadline: None,
            total,
            target_total,
            pct: pct_of(total, target_total),
            balances: vec![part(&symbol, envelope.target, vec![place_of(envelope)])],
            months_covered: None,
            target_months: None,
            month_planned: Amount::ZERO,
        });
    }

    let rule = live_rule(doc, &doc.settings.put_aside);
    let split = split_put_aside(&rule, put_aside);
    let mut assigned = Amount::ZERO;
    for (key, amount) in &split {
        if let Some(pot) = pots.iter_mut().find(|pot| &pot.key == key) {
            pot.month_planned = *amount;
            assigned += *amount;
        }
    }

    // A goal's envelope on a fund account is the fund's money too: count it once.
    let fund_stores: HashSet<&str> = fund
        .fund
        .scope
        .store_ids
        .iter()
        .map(String::as_str)
        .collect();
    let mut by_currency: Vec<CurrencySum> = Vec::new();
    let mut total = Amount::ZERO;
    for pot in &pots {
        let mut twice = Amount::ZERO;
        for balance in &pot.balances {
            let own = if balance.places.is_empty() {
                balance.saved
            } else {
                balance
                    .places
                    .iter()
                    .filter(|place| {
                        pot.kind == PotKind::Fund || !fund_stores.contains(place.store_id.as_str())
                    })
                    .fold(Amount::ZERO, |sum, place| sum + place.amount)
            };
            twice += valued(books, balance.saved - own, &balance.currency, currency, now);
            if own.is_zero() {
                continue;
            }
            match by_currency
                .iter_mut()
                .find(|sum| sum.currency == balance.currency)
            {
                Some(found) => found.amount += own,
                None => by_currency.push(CurrencySum {
                    currency: balance.currency.clone(),
                    amount: own,
                }),
            }
        }
        total += pot.total - twice;
    }
    fold_fund_goal(&mut pots, fund.fund.goal_id.as_deref());
    SavingsList {
        currency: currency.to_string(),
        total,
        by_currency,
        put_aside,
        unassigned: (put_aside - assigned).max(Amount::ZERO),
        rule,
        pots,
    }
}

/// The goal that is the fund gives its row to the fund: one pot with the goal's targets, date and plan.
fn fold_fund_goal(pots: &mut Vec<SavingsPot>, goal_id: Option<&str>) {
    let Some(goal_id) = goal_id else { return };
    let Some(at) = pots
        .iter()
        .position(|pot| pot.kind == PotKind::Goal && pot.id.as_deref() == Some(goal_id))
    else {
        return;
    };
    if !pots.iter().any(|pot| pot.kind == PotKind::Fund) {
        return;
    }
    let goal = pots.remove(at);
    if let Some(fund) = pots.iter_mut().find(|pot| pot.kind == PotKind::Fund) {
        fund.id = goal.id;
        fund.deadline = goal.deadline;
        fund.balances = goal.balances;
        fund.month_planned += goal.month_planned;
    }
}

/// The line of a pot in a rule, when it has one.
pub fn line_of<'rule>(rule: &'rule PutAsideRule, key: &str) -> Option<&'rule PotShare> {
    rule.pots.iter().find(|line| line.pot == key)
}

#[cfg(test)]
#[path = "savings_tests.rs"]
mod tests;
