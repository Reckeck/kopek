//! What was bought of each product in one currency, for «Моя инфляция»: its comparable prices (W3.2), the lines that
//! cannot be right (W3.6a), its weight and its price in every month of the window (W3.3).

use std::collections::BTreeMap;

use kopek_base::Amount;
use kopek_base::error::Result;
use kopek_model::{Product, PurchaseItem};
use kopek_money::products::{Bought, normalize_name};

use super::WINDOW_STEPS;
use super::math::{ok, scaled, sum};

/// A price this many times another (or that part of it) is another pack or a wrong quantity (W3.6, W3.6a).
const SUSPECT_TIMES: u32 = 5;
/// Wrong lines are left out alone while they are at most one of this many; above, nobody can tell which are right.
const SUSPECT_SHARE: usize = 4;
/// Units a line without a quantity counts as one of.
const PIECE_UNITS: [&str; 5] = ["шт", "штука", "pcs", "pc", "piece"];

/// One line with a comparable price.
struct PricedLine {
    /// 0 = the first month of the window, negative before it.
    month: i32,
    unit_price: Amount,
    quantity: Amount,
    price: Amount,
}

/// What the lines of one product say in one currency.
pub(super) struct Basket<'doc> {
    pub(super) product: &'doc Product,
    /// Bought in the window, priced or not.
    pub(super) lines: u32,
    /// Of those, the ones without the quantity their unit needs.
    pub(super) without_quantity: u32,
    priced: Vec<PricedLine>,
}

/// A product with a price in some months of the window.
pub(super) struct Priced<'doc> {
    pub(super) basket: Basket<'doc>,
    /// Lines left out for a price far from the product's others.
    pub(super) suspect_lines: u32,
    /// Bought in the window on the lines kept: the weight of the product.
    quantity: Amount,
    /// Spent in the window on the lines kept.
    pub(super) spent: Amount,
    /// Index = month of the window.
    pub(super) prices: Vec<Option<Amount>>,
}

/// What became of a product's lines.
pub(super) enum Outcome<'doc> {
    Priced(Priced<'doc>),
    /// No line of the window has a comparable price: `suspect_lines` of them were left out, the rest lack a quantity.
    Unpriced {
        basket: Basket<'doc>,
        suspect_lines: u32,
    },
    /// Nobody can tell which of its prices are right.
    Suspect(Basket<'doc>),
}

impl Priced<'_> {
    pub(super) fn links(&self, step: usize) -> bool {
        self.prices[step - 1].is_some() && self.prices[step].is_some()
    }

    /// What the product's part of the basket costs in `month`.
    pub(super) fn cost(&self, month: usize) -> Result<Amount> {
        let price = self.prices[month].unwrap_or(Amount::ZERO);
        ok(self.quantity.checked_mul(price))
    }
}

fn counted_in_pieces(unit: Option<&str>) -> bool {
    unit.is_none_or(|unit| {
        let unit = normalize_name(unit);
        unit.is_empty() || PIECE_UNITS.contains(&unit.trim_end_matches('.'))
    })
}

/// W3.2: the quantity a line's price is for; `None` when it cannot be told.
fn comparable_quantity(product: &Product, line: &PurchaseItem) -> Option<Amount> {
    line.quantity
        .filter(Amount::is_positive)
        .or_else(|| counted_in_pieces(product.unit.as_deref()).then(|| Amount::from(1u32)))
}

/// The middle price, so that one sale among several purchases does not swing the month.
fn median(prices: &[Amount]) -> Result<Amount> {
    let mut sorted = prices.to_vec();
    sorted.sort();
    let middle = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        return Ok(sorted[middle]);
    }
    ok(sorted[middle - 1]
        .checked_add(sorted[middle])
        .and_then(|both| both.checked_div(Amount::from(2u32))))
}

/// Whether one price is [`SUSPECT_TIMES`] the other or more.
fn far_apart(one: Amount, other: Amount) -> Result<bool> {
    let times = Amount::from(SUSPECT_TIMES);
    Ok(one >= ok(other.checked_mul(times))? || other >= ok(one.checked_mul(times))?)
}

/// The products of `bought` (one currency, with the month indexes of the lines) that the window has a line of.
pub(super) fn collect<'doc>(bought: &[(i32, &Bought<'doc>)]) -> Result<Vec<Basket<'doc>>> {
    let mut baskets: BTreeMap<&str, Basket<'doc>> = BTreeMap::new();
    for (month, item) in bought {
        let line = item.line;
        let Some(product) = item.product.filter(|_| line.price.is_positive()) else {
            continue;
        };
        let inside = u32::from(*month >= 0);
        let basket = baskets.entry(&product.id).or_insert_with(|| Basket {
            product,
            lines: 0,
            without_quantity: 0,
            priced: Vec::new(),
        });
        basket.lines += inside;
        let Some(quantity) = comparable_quantity(product, line) else {
            basket.without_quantity += inside;
            continue;
        };
        basket.priced.push(PricedLine {
            month: *month,
            unit_price: ok(line.price.checked_div(quantity))?,
            quantity,
            price: line.price,
        });
    }
    Ok(baskets
        .into_values()
        .filter(|basket| basket.lines > 0)
        .collect())
}

/// W3.6a: the lines without the few whose price is far from the median of them all; `None` when they are not few.
/// A wrong quantity is left out with the line: it would be in the weight of the product as well as in its price.
fn plausible(lines: Vec<PricedLine>) -> Result<Option<(Vec<PricedLine>, u32)>> {
    let all = lines.len();
    if all == 0 {
        return Ok(Some((lines, 0)));
    }
    let unit_prices: Vec<Amount> = lines.iter().map(|line| line.unit_price).collect();
    let usual = median(&unit_prices)?;
    let mut kept = Vec::with_capacity(all);
    for line in lines {
        if !far_apart(line.unit_price, usual)? {
            kept.push(line);
        }
    }
    let wrong = all - kept.len();
    Ok((wrong * SUSPECT_SHARE <= all).then_some((kept, wrong as u32)))
}

/// The prices of the months bought in and, between two of them, the straight line (W3.3). `None` when two prices of
/// one month, or two months in a row the window reads, are far apart (W3.6, W3.6a).
fn month_prices(lines: &[PricedLine]) -> Result<Option<Vec<Option<Amount>>>> {
    let mut by_month: BTreeMap<i32, Vec<Amount>> = BTreeMap::new();
    for line in lines {
        by_month
            .entry(line.month)
            .or_default()
            .push(line.unit_price);
    }
    let mut prices = vec![None; WINDOW_STEPS as usize + 1];
    let mut before: Option<(i32, Amount)> = None;
    for (month, unit_prices) in by_month {
        let lowest = unit_prices.iter().min().copied().unwrap_or(Amount::ZERO);
        let highest = unit_prices.iter().max().copied().unwrap_or(Amount::ZERO);
        if far_apart(highest, lowest)? {
            return Ok(None);
        }
        let price = median(&unit_prices)?;
        if month >= 0 {
            prices[month as usize] = Some(price);
        }
        if let Some((from, start)) = before
            && month >= 0
            && month - from <= WINDOW_STEPS
        {
            if far_apart(price, start)? {
                return Ok(None);
            }
            let rise = ok(price.checked_sub(start))?;
            let steps = Amount::from((month - from) as u32);
            for between in (from + 1).max(0)..month {
                let part = scaled(rise, Amount::from((between - from) as u32), steps)?;
                prices[between as usize] = Some(ok(start.checked_add(part))?);
            }
        }
        before = Some((month, price));
    }
    Ok(Some(prices))
}

/// Weigh and price one product.
pub(super) fn price(mut basket: Basket<'_>) -> Result<Outcome<'_>> {
    let lines = std::mem::take(&mut basket.priced);
    let Some((kept, suspect_lines)) = plausible(lines)? else {
        return Ok(Outcome::Suspect(basket));
    };
    let Some(prices) = month_prices(&kept)? else {
        return Ok(Outcome::Suspect(basket));
    };
    let inside = || kept.iter().filter(|line| line.month >= 0);
    let quantity = sum(inside().map(|line| Ok(line.quantity)))?;
    let spent = sum(inside().map(|line| Ok(line.price)))?;
    Ok(if quantity.is_positive() {
        Outcome::Priced(Priced {
            basket,
            suspect_lines,
            quantity,
            spent,
            prices,
        })
    } else {
        Outcome::Unpriced {
            basket,
            suspect_lines,
        }
    })
}
