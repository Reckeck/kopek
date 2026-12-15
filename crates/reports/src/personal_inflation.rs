//! «Моя инфляция» (purchase-items W3): how the prices of what the user really buys moved, per price currency, over the
//! 12 month steps ending in the asked month. Pure: it reads the lines of the purchases and stores nothing.
//!
//! The rules, and why they are so:
//! - **A fixed basket** (W3.4). A product weighs by the quantity bought of it in the whole window, the same in every
//!   month, and a link between two months is `Σ q·p(t) / Σ q·p(t−1)`. Were the quantities of each month used, buying
//!   more of something would read as a rise, and a price that falls and returns would not give 100 again.
//! - **No carry-forward** (W3.3). Between two purchases the price runs in a straight line, so the rise of a thing bought
//!   twice a year is spread and not a jump; before the first and after the last purchase there is no price. The last
//!   price carried on would read as «no inflation» where nothing is known.
//! - **A minimum** (W3.5). A link over fewer than [`MIN_PRODUCTS`] products is one shop's whim: it breaks the chain,
//!   and the answer is the latest unbroken run with its own first and last month, never a yearly extrapolation.
//! - **A wrong quantity is not a price** (W3.6a). A line far from the product's usual price is left out with its
//!   quantity, since that quantity would also be the product's weight; when such lines are many, or a whole month is far
//!   from the next, the product is out as a whole.
//! - **Nothing is dropped silently** (W3.2, W3.6). A product left out is in `left_out` with the reason.
//! - Currencies are never mixed or converted: a rate would pass for a price.

mod basket;
mod index;
mod math;

use std::collections::{BTreeMap, BTreeSet};

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use kopek_base::Amount;
use kopek_base::calendar::{self, Calendar};
use kopek_base::error::{Error, Result};
use kopek_model::{InflationReading, VaultDoc};
use kopek_money::inflation::inflation_series;
use kopek_money::products::{Bought, purchases};

use basket::{Basket, Outcome, Priced, collect, price};
use index::{Chain, chain, latest_run};
use math::{ok, scaled, sum};

/// Products a link between two months needs (W3.5).
pub const MIN_PRODUCTS: u32 = 3;
/// Month steps of the window; also the longest gap between two purchases a price is drawn across.
const WINDOW_STEPS: i32 = 12;
/// Decimal places of the percents, the index and the prices of one unit of money and more in the answer.
const PLACES: u32 = 4;
/// Digits a price below one unit of money keeps: a gram may cost 0.00004, and that is not nothing.
const PRICE_DIGITS: u32 = 4;

/// The personal index of every currency the user buys products in.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflation {
    /// The asked month, `YYYY-MM`: the last of the window.
    pub month: String,
    /// The first month of the window, 12 steps before.
    pub window_start: String,
    /// Products two neighbouring months must share for a figure.
    pub products_needed: u32,
    /// The one with the most lines first. Empty when no line of the window names a product.
    pub currencies: Vec<PersonalInflationCurrency>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflationCurrency {
    /// Lower case.
    pub currency: String,
    /// The most products any two neighbouring months share: below `products_needed` exactly when there is no figure.
    pub products_ready: u32,
    /// `None` when no two neighbouring months share enough products.
    pub figure: Option<PersonalInflationFigure>,
    /// Products of the window the figure leaves out, or counts without some of their lines (`counted`). A product with
    /// both suspect lines and lines without a quantity has a row for each.
    pub left_out: Vec<PersonalInflationLeftOut>,
    /// The latest yearly reading of the official series not after the figure's last month (the asked month without a
    /// figure). It always spans a year: the same span as the figure only when `span_months` is 12.
    pub official: Option<InflationReading>,
}

/// The index over the latest unbroken run of months.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflationFigure {
    /// `YYYY-MM`: the index is 100 here.
    pub first_month: String,
    pub last_month: String,
    /// Month steps from the first to the last: the span `change_pct` is over. Never annualised.
    pub span_months: u32,
    /// Every month of the run, oldest first.
    pub points: Vec<PersonalInflationPoint>,
    /// The last index less 100.
    pub change_pct: Amount,
    pub products_counted: u32,
    /// What the counted products' priced lines are of the spending on all named lines (a product or a free title) in
    /// the window, percent.
    pub covered_pct: Amount,
    /// One set of products holds through the run: the contributions may be shown as adding up to `change_pct` (up to
    /// the last decimal place). Otherwise they only rank the products.
    pub same_products: bool,
    /// What pushed the index up most first, what pulled it down most last.
    pub products: Vec<PersonalInflationProduct>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflationPoint {
    /// `YYYY-MM`.
    pub month: String,
    pub index: Amount,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflationProduct {
    pub product_id: String,
    pub name: String,
    pub unit: Option<String>,
    pub archived: bool,
    /// The first month of the run the product has a price in, `YYYY-MM`.
    pub first_month: String,
    pub last_month: String,
    /// Per unit, to 4 places, below one to 4 digits; drawn between two purchases when the month itself has none.
    pub first_price: Amount,
    pub last_price: Amount,
    pub change_pct: Amount,
    /// Points of the index this product moved.
    pub contribution: Amount,
}

/// Why a product is in `left_out`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum PersonalInflationReason {
    /// A price 5 times the product's usual one or a fifth of it: most likely another pack or a wrong quantity. With
    /// `counted` only those `lines` are left out; without it most often the whole product is, since nobody can tell
    /// which of its prices are right.
    Suspect,
    /// Lines without a quantity of a product sold by weight or volume: they have no comparable price.
    NoQuantity,
    /// Bought in one month only: nothing to compare with.
    OneMonth,
    /// It has prices, but not in two neighbouring months of the run shown. Without a figure there is no run: then
    /// every product with prices in two months or more and nothing to fix has this reason, and it waits for others.
    OutsideRun,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalInflationLeftOut {
    pub product_id: String,
    pub name: String,
    pub unit: Option<String>,
    pub archived: bool,
    pub reason: PersonalInflationReason,
    /// The lines left out.
    pub lines: u32,
    /// The figure still counts the product by its other lines (only with `no_quantity` and `suspect`).
    pub counted: bool,
}

fn shown_price(price: Amount) -> Amount {
    if price >= Amount::from(1u32) {
        return price.round(PLACES);
    }
    let digits = price.into_inner().round_sf(PRICE_DIGITS);
    digits.map_or(price, |rounded| Amount::new(rounded.normalize()))
}

/// The window the asked month closes.
struct Window {
    start: NaiveDate,
}

impl Window {
    fn key(&self, month: usize) -> String {
        calendar::month_key(self.start + chrono::Months::new(month as u32))
    }
}

/// The products of the figure: the change of each between its first and last price inside the run.
fn moved_products(
    priced: &[Priced<'_>],
    contributions: &BTreeMap<usize, Amount>,
    window: &Window,
    (first, last): (usize, usize),
) -> Result<Vec<PersonalInflationProduct>> {
    let hundred = Amount::from(100u32);
    let mut rows = Vec::new();
    for (at, contribution) in contributions {
        let entry = &priced[*at];
        let mut known = (first..=last).filter_map(|month| Some((month, entry.prices[month]?)));
        let Some((first_month, first_price)) = known.next() else {
            continue;
        };
        let (last_month, last_price) = known.next_back().unwrap_or((first_month, first_price));
        let product = entry.basket.product;
        let change = ok(scaled(hundred, last_price, first_price)?.checked_sub(hundred))?;
        rows.push(PersonalInflationProduct {
            product_id: product.id.clone(),
            name: product.name.clone(),
            unit: product.unit.clone(),
            archived: product.archived,
            first_month: window.key(first_month),
            last_month: window.key(last_month),
            first_price: shown_price(first_price),
            last_price: shown_price(last_price),
            change_pct: change.round(PLACES),
            contribution: contribution.round(PLACES),
        });
    }
    rows.sort_by(|left, right| {
        right
            .contribution
            .cmp(&left.contribution)
            .then(left.name.cmp(&right.name))
    });
    Ok(rows)
}

fn left_out(
    basket: &Basket<'_>,
    reason: PersonalInflationReason,
    lines: u32,
    counted: bool,
) -> PersonalInflationLeftOut {
    PersonalInflationLeftOut {
        product_id: basket.product.id.clone(),
        name: basket.product.name.clone(),
        unit: basket.product.unit.clone(),
        archived: basket.product.archived,
        reason,
        lines,
        counted,
    }
}

/// The rows of the lines a product lost: what the user can fix.
fn lost_lines(
    basket: &Basket<'_>,
    suspect_lines: u32,
    counted: bool,
) -> Vec<PersonalInflationLeftOut> {
    [
        (PersonalInflationReason::Suspect, suspect_lines),
        (PersonalInflationReason::NoQuantity, basket.without_quantity),
    ]
    .into_iter()
    .filter(|(_, lines)| *lines > 0)
    .map(|(reason, lines)| left_out(basket, reason, lines, counted))
    .collect()
}

/// What is to be said of a product with a price: the lines it lost, else why it is not in the figure.
fn remarks(entry: &Priced<'_>, counted: bool) -> Vec<PersonalInflationLeftOut> {
    let lost = lost_lines(&entry.basket, entry.suspect_lines, counted);
    if counted || !lost.is_empty() {
        return lost;
    }
    let reason = if entry.prices.iter().flatten().count() > 1 {
        PersonalInflationReason::OutsideRun
    } else {
        PersonalInflationReason::OneMonth
    };
    vec![left_out(&entry.basket, reason, entry.basket.lines, false)]
}

/// What was spent in the window on lines that name anything, a product or a free title.
fn named_spending(bought: &[(i32, &Bought<'_>)]) -> Result<Amount> {
    let named = bought.iter().filter(|(month, item)| {
        *month >= 0 && (item.product.is_some() || !item.free_title.is_empty())
    });
    sum(named.map(|(_, item)| Ok(item.line.price)))
}

/// The figure of the run, from its chained index.
fn figure_of(
    priced: &[Priced<'_>],
    chain: &Chain,
    named: Amount,
    window: &Window,
    (first, last): (usize, usize),
) -> Result<PersonalInflationFigure> {
    let hundred = Amount::from(100u32);
    let counted = chain.contributions.keys();
    let covered = sum(counted.map(|at| Ok(priced[*at].spent)))?;
    let end = chain.indexes[chain.indexes.len() - 1];
    Ok(PersonalInflationFigure {
        first_month: window.key(first),
        last_month: window.key(last),
        span_months: (last - first) as u32,
        points: chain
            .indexes
            .iter()
            .enumerate()
            .map(|(step, index)| PersonalInflationPoint {
                month: window.key(first + step),
                index: index.round(PLACES),
            })
            .collect(),
        change_pct: ok(end.checked_sub(hundred))?.round(PLACES),
        products_counted: chain.contributions.len() as u32,
        covered_pct: scaled(hundred, covered, named)?.round(PLACES),
        same_products: chain.same_products,
        products: moved_products(priced, &chain.contributions, window, (first, last))?,
    })
}

/// One currency: `bought` are its lines up to the end of the asked month with their month indexes.
fn currency_inflation(
    doc: &VaultDoc,
    currency: &str,
    bought: &[(i32, &Bought<'_>)],
    window: &Window,
) -> Result<PersonalInflationCurrency> {
    let mut left = Vec::new();
    let mut priced: Vec<Priced<'_>> = Vec::new();
    for basket in collect(bought)? {
        match price(basket)? {
            Outcome::Priced(entry) => priced.push(entry),
            Outcome::Unpriced {
                basket,
                suspect_lines,
            } => left.extend(lost_lines(&basket, suspect_lines, false)),
            Outcome::Suspect(basket) => left.push(left_out(
                &basket,
                PersonalInflationReason::Suspect,
                basket.lines,
                false,
            )),
        }
    }
    let (products_ready, run) = latest_run(&priced);
    let mut counted: BTreeSet<usize> = BTreeSet::new();
    let mut figure = None;
    if let Some(run) = run {
        let chain = chain(&priced, run.0, run.1)?;
        counted = chain.contributions.keys().copied().collect();
        figure = Some(figure_of(
            &priced,
            &chain,
            named_spending(bought)?,
            window,
            run,
        )?);
    }
    for (at, entry) in priced.iter().enumerate() {
        left.extend(remarks(entry, counted.contains(&at)));
    }
    left.sort_by(|one, other| one.name.cmp(&other.name));

    let until = window.key(run.map_or(WINDOW_STEPS as usize, |(_, last)| last));
    let official = inflation_series(doc, currency)
        .into_iter()
        .rfind(|reading| reading.month <= until);
    Ok(PersonalInflationCurrency {
        currency: currency.to_owned(),
        products_ready,
        figure,
        left_out: left,
        official,
    })
}

fn month_number(date: NaiveDate) -> i32 {
    date.year() * 12 + date.month0() as i32
}

/// W3: the personal index of the 12 month steps ending in `month` (`YYYY-MM`), the months by `zone`. Purchases up to
/// 12 months before the window only give the price a line starts from; later ones are not used.
pub fn personal_inflation(doc: &VaultDoc, month: &str, zone: &str) -> Result<PersonalInflation> {
    let last = calendar::parse_month(month)
        .ok_or_else(|| Error::InvalidInput(format!("month {month}: expected YYYY-MM")))?;
    let start = last
        .checked_sub_months(chrono::Months::new(WINDOW_STEPS as u32))
        .ok_or_else(|| Error::InvalidInput(format!("month {month}: out of range")))?;
    let window = Window { start };
    let cal = Calendar::new(zone);
    let bought = purchases(doc);
    let mut by_currency: BTreeMap<&str, Vec<(i32, &Bought<'_>)>> = BTreeMap::new();
    for item in &bought {
        let at = month_number(cal.date_of(item.secs)) - month_number(start);
        if (-WINDOW_STEPS..=WINDOW_STEPS).contains(&at) {
            by_currency
                .entry(&item.currency)
                .or_default()
                .push((at, item));
        }
    }
    let mut currencies: Vec<(usize, PersonalInflationCurrency)> = Vec::new();
    for (currency, lines) in &by_currency {
        let of_products = lines
            .iter()
            .filter(|(at, item)| *at >= 0 && item.line.price.is_positive())
            .filter(|(_, item)| item.product.is_some())
            .count();
        if of_products > 0 {
            currencies.push((
                of_products,
                currency_inflation(doc, currency, lines, &window)?,
            ));
        }
    }
    currencies.sort_by_key(|(lines, _)| std::cmp::Reverse(*lines));
    Ok(PersonalInflation {
        month: calendar::month_key(last),
        window_start: calendar::month_key(start),
        products_needed: MIN_PRODUCTS,
        currencies: currencies.into_iter().map(|(_, entry)| entry).collect(),
    })
}
