//! The fixed-basket index of «Моя инфляция» (W3.4, W3.5): the latest unbroken run of months and the chain over it.

use std::collections::{BTreeMap, BTreeSet};

use kopek_base::Amount;
use kopek_base::error::Result;

use super::basket::Priced;
use super::math::{ok, scaled, sum};
use super::{MIN_PRODUCTS, WINDOW_STEPS};

/// A stretch of the run over one set of products: inside it the chained links are one ratio of two sums.
struct Stretch {
    from: usize,
    members: BTreeSet<usize>,
    /// The index at `from`.
    index: Amount,
    /// The cost of the basket at `from`.
    cost: Amount,
}

/// The latest unbroken run of links, as its first and last month.
pub(super) fn latest_run(priced: &[Priced<'_>]) -> (u32, Option<(usize, usize)>) {
    let counts: Vec<u32> = (1..=WINDOW_STEPS as usize)
        .map(|step| priced.iter().filter(|entry| entry.links(step)).count() as u32)
        .collect();
    let ready = counts.iter().copied().max().unwrap_or(0);
    let run = counts
        .iter()
        .rposition(|count| *count >= MIN_PRODUCTS)
        .map(|last| {
            let first = counts[..last]
                .iter()
                .rposition(|count| *count < MIN_PRODUCTS)
                .map_or(0, |weak| weak + 1);
            (first, last + 1)
        });
    (ready, run)
}

/// The chained index over the run and each product's points in it (W3.4).
pub(super) struct Chain {
    pub(super) indexes: Vec<Amount>,
    pub(super) contributions: BTreeMap<usize, Amount>,
    pub(super) same_products: bool,
}

pub(super) fn chain(priced: &[Priced<'_>], first: usize, last: usize) -> Result<Chain> {
    let mut indexes = vec![Amount::from(100u32)];
    let mut stretches: Vec<Stretch> = Vec::new();
    for month in first + 1..=last {
        let members: BTreeSet<usize> = (0..priced.len())
            .filter(|at| priced[*at].links(month))
            .collect();
        if stretches
            .last()
            .is_none_or(|stretch| stretch.members != members)
        {
            stretches.push(Stretch {
                from: month - 1,
                index: indexes[month - 1 - first],
                cost: sum(members.iter().map(|at| priced[*at].cost(month - 1)))?,
                members,
            });
        }
        let stretch = &stretches[stretches.len() - 1];
        let cost = sum(stretch.members.iter().map(|at| priced[*at].cost(month)))?;
        indexes.push(scaled(stretch.index, cost, stretch.cost)?);
    }
    let mut contributions: BTreeMap<usize, Amount> = BTreeMap::new();
    for (at, stretch) in stretches.iter().enumerate() {
        let end = stretches.get(at + 1).map_or(last, |next| next.from);
        for member in &stretch.members {
            let entry = &priced[*member];
            let rise = ok(entry.cost(end)?.checked_sub(entry.cost(stretch.from)?))?;
            let points = scaled(rise, stretch.index, stretch.cost)?;
            let total = contributions.entry(*member).or_insert(Amount::ZERO);
            *total = ok(total.checked_add(points))?;
        }
    }
    Ok(Chain {
        indexes,
        contributions,
        same_products: stretches.len() == 1,
    })
}
