//! A utility's price history (Q93): a meter's tariff and formula, a fixed
//! amount or the rent, each from a month on. A bill for a month uses the
//! entry in force then, so a change «from March» never reprices February.

use kopek_model::{UtilityItem, UtilityKind, UtilityRate};

/// The price part of a kind, as one history entry from `from`.
fn rate_of(kind: &UtilityKind, from: &str) -> UtilityRate {
    let (tariff, formula, amount) = match kind {
        UtilityKind::Metered {
            tariff, formula, ..
        } => (Some(*tariff), formula.clone(), None),
        UtilityKind::Static { amount } => (None, None, Some(*amount)),
        UtilityKind::Housing { amount, .. } => (None, None, Some(*amount)),
    };
    UtilityRate {
        from: from.to_string(),
        tariff,
        formula,
        amount,
    }
}

/// `kind` with the price of `rate`; what the rate does not carry stays.
fn priced(kind: &UtilityKind, rate: &UtilityRate) -> UtilityKind {
    let mut out = kind.clone();
    match &mut out {
        UtilityKind::Metered {
            tariff, formula, ..
        } => {
            if let Some(value) = rate.tariff {
                *tariff = value;
            }
            formula.clone_from(&rate.formula);
        }
        UtilityKind::Static { amount } | UtilityKind::Housing { amount, .. } => {
            if let Some(value) = rate.amount {
                *amount = value;
            }
        }
    }
    out
}

/// The entry in force in `period` (`YYYY-MM`): the last one starting at or
/// before it, else the first one.
pub(super) fn rate_in_force<'item>(
    item: &'item UtilityItem,
    period: &str,
) -> Option<&'item UtilityRate> {
    item.rates
        .iter()
        .rev()
        .find(|rate| rate.from.as_str() <= period)
        .or_else(|| item.rates.first())
}

/// The item as it was priced in `period`.
pub(super) fn item_at(item: &UtilityItem, period: &str) -> UtilityItem {
    let mut out = item.clone();
    if let Some(rate) = rate_in_force(item, period) {
        out.kind = priced(&item.kind, rate);
    }
    out
}

/// The month the price in force in `period` started; empty = from the beginning.
pub(super) fn rate_start(item: &UtilityItem, period: &str) -> String {
    rate_in_force(item, period).map_or_else(String::new, |rate| rate.from.clone())
}

fn same_variant(left: &UtilityKind, right: &UtilityKind) -> bool {
    std::mem::discriminant(left) == std::mem::discriminant(right)
}

/// The history `next` gets when it replaces `stored`. Same price: the
/// history stays. Another kind of bill: it starts over. `from` = the month
/// the new price holds from (later entries go); `None` corrects the price
/// in force now (the last entry), as an older app did.
pub(super) fn next_rates(
    stored: &UtilityItem,
    next: &UtilityKind,
    from: Option<&str>,
) -> Vec<UtilityRate> {
    if !same_variant(&stored.kind, next) {
        return Vec::new();
    }
    let current = rate_of(&stored.kind, "");
    let wanted = rate_of(next, "");
    if current == wanted {
        return stored.rates.clone();
    }
    let mut rates = stored.rates.clone();
    match from.map(str::trim).filter(|month| !month.is_empty()) {
        None => {
            if let Some(last) = rates.last_mut() {
                let start = std::mem::take(&mut last.from);
                *last = rate_of(next, &start);
            }
        }
        Some(month) => {
            if rates.is_empty() {
                rates.push(current);
            }
            rates.retain(|rate| rate.from.as_str() < month);
            rates.push(rate_of(next, month));
        }
    }
    rates
}
