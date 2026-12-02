//! Average-cost basis and realized profit, one rule for every replay.
//!
//! Depends only on `Amount` and the leg model. Prices are per unit, in the
//! base currency; a zero price means "cost unknown".
//!
//! `CostStrategy` is the one policy both the balance replay and the PnL replay
//! run: a move of an asset between the user's own wallets carries the source's
//! average cost to the destination and realizes nothing; a Convert or an
//! AssetSell realizes the gain on the outgoing leg, at the price of the leg.

use std::collections::HashMap;

use kopek_base::Amount;
use kopek_model::{Leg, LegRole};

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct PositionKey {
    pub store_id: String,
    pub asset_key: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Position {
    pub quantity: Amount,
    /// Per unit, base currency; `None` when unknown.
    pub cost: Option<Amount>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Movement {
    Incoming { price_base: Amount },
    Outgoing { price_base: Amount, leaves: bool },
}

/// Profit on the covered part of a sale only.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Realized {
    pub quantity: Amount,
    pub pnl_base: Amount,
    /// `price × quantity` of the covered part, base currency.
    pub proceeds_base: Amount,
    /// `average cost × quantity` of the covered part, base currency.
    pub cost_base: Amount,
}

#[derive(Debug, Default)]
pub struct CostBook {
    positions: HashMap<PositionKey, Position>,
}

impl CostBook {
    /// Applies a signed `delta` to the position; returns the realized part
    /// of a sale that leaves the user's wallets.
    pub fn apply(
        &mut self,
        key: &PositionKey,
        delta: Amount,
        movement: Movement,
    ) -> Option<Realized> {
        let position = self.positions.entry(key.clone()).or_default();
        match movement {
            Movement::Incoming { price_base } => {
                apply_incoming(position, delta, price_base);
                None
            }
            Movement::Outgoing { price_base, leaves } => {
                apply_outgoing(position, delta, price_base, leaves)
            }
        }
    }

    /// Zero quantity and unknown cost when the key was never seen.
    pub fn position(&self, key: &PositionKey) -> Position {
        self.positions.get(key).copied().unwrap_or_default()
    }
}

fn apply_incoming(position: &mut Position, delta: Amount, price_base: Amount) {
    let held = position.quantity.max(Amount::ZERO);
    let new_quantity = position.quantity + delta;
    if new_quantity.is_positive() && !price_base.is_zero() {
        position.cost = match (held.is_zero(), position.cost) {
            (true, _) => Some(price_base),
            (false, Some(cost)) => {
                Some((cost * held + price_base * (new_quantity - held)) / new_quantity)
            }
            // Held units of unknown cost: the mix stays unknown.
            (false, None) => None,
        };
    }
    position.quantity = new_quantity;
}

fn apply_outgoing(
    position: &mut Position,
    delta: Amount,
    price_base: Amount,
    leaves: bool,
) -> Option<Realized> {
    let outgoing = delta.abs();
    let covered = outgoing.min(position.quantity.max(Amount::ZERO));
    let realized = match position.cost {
        Some(cost) if leaves && !price_base.is_zero() && covered.is_positive() => Some(Realized {
            quantity: covered,
            pnl_base: (price_base - cost) * covered,
            proceeds_base: price_base * covered,
            cost_base: cost * covered,
        }),
        _ => None,
    };
    position.quantity -= outgoing;
    if !position.quantity.is_positive() {
        position.cost = None;
    }
    realized
}

#[derive(Debug, Clone, Copy)]
struct Outcome {
    market: Amount,
    booked_price: Amount,
    own_move: bool,
    leaves: bool,
    realized: Option<Realized>,
    uncosted: Option<Amount>,
}

/// One leg of a transaction after the replay.
#[derive(Debug, Clone, PartialEq)]
pub struct Replayed {
    pub leg: Leg,
    /// The leg's market price per unit in the base currency; zero when unknown.
    pub price: Amount,
    /// The covered gain of a sale that leaves the user's wallets.
    pub realized: Option<Realized>,
    /// The held quantity of a sale that leaves the user's wallets but whose cost is unknown: no gain is
    /// guessed, the caller lists it as «cost unknown».
    pub uncosted: Option<Amount>,
    /// The per-unit price the leg went into the cost book at: the carried cost on the incoming side of a move, else
    /// the leg's price; zero when the leg takes no part in cost basis or the price is unknown.
    pub booked_price: Amount,
    /// The leg is a side of a move between the user's own wallets: no sale, no new cost.
    pub own_move: bool,
    /// The leg is a principal outgoing leg that leaves the user's wallets: a sale.
    pub leaves: bool,
}

/// The cost-basis policy: replays the legs of a transaction into a `CostBook`.
#[derive(Debug, Default)]
pub struct CostStrategy {
    book: CostBook,
    buy_fees: bool,
}

impl CostStrategy {
    /// The tax replay: the fees of a purchase are part of what the bought units cost (a sale keeps its fee apart).
    pub fn with_buy_fees() -> Self {
        Self {
            buy_fees: true,
            ..Self::default()
        }
    }

    /// The factor by which the fees of a transaction raise the price of its priced incoming legs: `1 + fees / value`.
    /// The fee stays with the sale when one of the sold legs (`costed_sales[index]`) gets a row with a known cost, so
    /// exactly one of the sale row and the bought lots carries it; a transaction without a priced purchase has none.
    fn buy_fee_factor(
        &self,
        legs: &[Leg],
        carried: &HashMap<PositionKey, Option<Amount>>,
        price_of: &impl Fn(&Leg) -> Amount,
        costed_sales: &[bool],
    ) -> Amount {
        let one = Amount::from(1);
        if !self.buy_fees || costed_sales.iter().any(|costed| *costed) {
            return one;
        }
        let fees: Amount = legs
            .iter()
            .filter(|leg| leg.role == LegRole::Fee && leg.amount.is_negative())
            .map(|leg| leg.amount.abs() * price_of(leg))
            .fold(Amount::ZERO, |sum, fee| sum + fee);
        let value: Amount = legs
            .iter()
            .filter(|leg| {
                leg.amount.is_positive()
                    && takes_part(leg)
                    && !carried.contains_key(&position_key(leg))
            })
            .map(|leg| leg.amount * price_of(leg))
            .fold(Amount::ZERO, |sum, bought| sum + bought);
        if fees.is_zero() || !value.is_positive() {
            return one;
        }
        one + fees / value
    }

    /// Zero quantity and unknown cost when the key was never seen.
    pub fn position(&self, key: &PositionKey) -> Position {
        self.book.position(key)
    }

    /// The source's average cost per destination position of each move.
    fn source_costs(&self, legs: &[Leg]) -> HashMap<PositionKey, Option<Amount>> {
        legs.iter()
            .filter(|leg| leg.amount.is_negative() && moves_between_own_wallets(leg, legs))
            .map(|leg| {
                let destination = PositionKey {
                    store_id: leg.to_store_id.clone().unwrap_or_default(),
                    asset_key: leg.asset.key(),
                };
                (destination, self.book.position(&position_key(leg)).cost)
            })
            .collect()
    }

    /// The quantity a sale leaving the wallets closes without a known cost: the held units while the position's cost
    /// is unknown, and the part sold beyond everything held.
    fn uncosted_sale(
        &self,
        key: &PositionKey,
        delta: Amount,
        price_base: Amount,
        leaves: bool,
    ) -> Option<Amount> {
        if !leaves || price_base.is_zero() {
            return None;
        }
        let held = self.book.position(key);
        let outgoing = delta.abs();
        let covered = outgoing.min(held.quantity.max(Amount::ZERO));
        let unknown = if held.cost.is_none() {
            covered
        } else {
            Amount::ZERO
        };
        let uncosted = unknown + (outgoing - covered);
        uncosted.is_positive().then_some(uncosted)
    }

    /// Replays the legs of one transaction in their order. The source cost of
    /// every move is read before any leg is applied, so the incoming leg of a
    /// move finds it wherever it sits. Zero-amount legs are skipped.
    pub fn apply_transaction(
        &mut self,
        legs: Vec<Leg>,
        price_of: impl Fn(&Leg) -> Amount,
    ) -> Vec<Replayed> {
        self.apply_transaction_costed(legs, price_of, &[])
    }

    /// [`Self::apply_transaction`] for the tax replay: `costed_sales[index]` says the sold leg at `index` will get a
    /// row with a known cost, which keeps the transaction's fees with the sale instead of the bought lots.
    pub fn apply_transaction_costed(
        &mut self,
        legs: Vec<Leg>,
        price_of: impl Fn(&Leg) -> Amount,
        costed_sales: &[bool],
    ) -> Vec<Replayed> {
        let carried = self.source_costs(&legs);
        let fee_factor = self.buy_fee_factor(&legs, &carried, &price_of, costed_sales);
        let mut outcomes: Vec<Option<Outcome>> = vec![None; legs.len()];
        for (index, leg) in legs.iter().enumerate() {
            if leg.amount.is_zero() {
                continue;
            }
            let key = position_key(leg);
            let market = price_of(leg);
            let price = if takes_part(leg) {
                market
            } else {
                Amount::ZERO
            };
            let mut uncosted = None;
            let own_move = if leg.amount.is_positive() {
                carried.contains_key(&key)
            } else {
                moves_between_own_wallets(leg, &legs)
            };
            let (mut booked_price, mut leaves) = (price, false);
            let realized = if leg.amount.is_positive() {
                let price_base = match carried.get(&key) {
                    Some(cost) => cost.unwrap_or(Amount::ZERO),
                    None => price * fee_factor,
                };
                booked_price = price_base;
                let movement = Movement::Incoming { price_base };
                self.book.apply(&key, leg.amount, movement)
            } else {
                leaves = leg.role == LegRole::Principal && !own_move;
                uncosted = self.uncosted_sale(&key, leg.amount, price, leaves);
                self.book.apply(
                    &key,
                    leg.amount,
                    Movement::Outgoing {
                        price_base: price,
                        leaves,
                    },
                )
            };
            outcomes[index] = Some(Outcome {
                market,
                booked_price,
                own_move,
                leaves,
                realized,
                uncosted,
            });
        }
        legs.into_iter()
            .zip(outcomes)
            .filter_map(|(leg, outcome)| {
                outcome.map(|found| Replayed {
                    leg,
                    price: found.market,
                    realized: found.realized,
                    uncosted: found.uncosted,
                    booked_price: found.booked_price,
                    own_move: found.own_move,
                    leaves: found.leaves,
                })
            })
            .collect()
    }
}

/// The position a leg moves.
pub fn position_key(leg: &Leg) -> PositionKey {
    PositionKey {
        store_id: leg.store_id.clone(),
        asset_key: leg.asset.key(),
    }
}

/// A principal outgoing leg of a unit that takes part in cost basis and leaves the user's wallets: a sale.
pub fn is_sale(leg: &Leg, legs: &[Leg]) -> bool {
    leg.amount.is_negative()
        && leg.role == LegRole::Principal
        && takes_part(leg)
        && !moves_between_own_wallets(leg, legs)
}

/// A principal outgoing leg whose same asset arrives on `to_store_id` in the
/// same transaction: a move, not a sale.
fn moves_between_own_wallets(leg: &Leg, legs: &[Leg]) -> bool {
    leg.role == LegRole::Principal
        && leg.to_store_id.as_deref().is_some_and(|target| {
            legs.iter().any(|other| {
                other.amount.is_positive()
                    && other.role == LegRole::Principal
                    && other.store_id == target
                    && other.asset.key() == leg.asset.key()
            })
        })
}

/// Rule 1: only principal and adjustment legs of non-fiat, non-derivative
/// assets take part in cost basis.
pub fn takes_part(leg: &Leg) -> bool {
    matches!(leg.role, LegRole::Principal | LegRole::Adjustment)
        && !leg.asset.is_fiat()
        && !leg.asset.is_derivative()
}

/// Zero for a non-positive quantity or an unknown cost.
pub fn unrealized(quantity: Amount, cost: Option<Amount>, price_base: Amount) -> Amount {
    match cost {
        Some(cost) if quantity.is_positive() => (price_base - cost) * quantity,
        _ => Amount::ZERO,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::AssetRef;
    use kopek_model::Chain;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn key() -> PositionKey {
        PositionKey {
            store_id: "s".into(),
            asset_key: "BTC".into(),
        }
    }

    fn buy(book: &mut CostBook, quantity: &str, price: &str) {
        book.apply(
            &key(),
            amount(quantity),
            Movement::Incoming {
                price_base: amount(price),
            },
        );
    }

    fn sell(book: &mut CostBook, quantity: &str, price: &str) -> Option<Realized> {
        book.apply(
            &key(),
            -amount(quantity),
            Movement::Outgoing {
                price_base: amount(price),
                leaves: true,
            },
        )
    }

    fn short_book() -> CostBook {
        let mut book = CostBook::default();
        buy(&mut book, "1", "40000");
        sell(&mut book, "3", "60000");
        book
    }

    #[test]
    fn sale_realizes_only_the_covered_part() {
        let mut book = CostBook::default();
        buy(&mut book, "1", "40000");
        let realized = sell(&mut book, "3", "60000").unwrap();
        assert_eq!(realized.quantity, amount("1"));
        assert_eq!(realized.pnl_base, amount("20000"));
        let position = book.position(&key());
        assert_eq!(position.quantity, amount("-2"));
        assert_eq!(position.cost, None);
    }

    #[test]
    fn buy_that_stays_below_zero_keeps_no_cost() {
        let mut book = short_book();
        buy(&mut book, "1", "50000");
        let position = book.position(&key());
        assert_eq!(position.quantity, amount("-1"));
        assert_eq!(position.cost, None);
    }

    #[test]
    fn buy_that_crosses_zero_costs_only_the_part_above() {
        let mut book = short_book();
        buy(&mut book, "1", "50000");
        buy(&mut book, "3", "55000");
        let position = book.position(&key());
        assert_eq!(position.quantity, amount("2"));
        assert_eq!(position.cost, Some(amount("55000")));
    }

    #[test]
    fn unpriced_buy_does_not_dilute() {
        let mut book = CostBook::default();
        buy(&mut book, "1", "50000");
        buy(&mut book, "1", "0");
        assert_eq!(book.position(&key()).cost, Some(amount("50000")));
        let realized = sell(&mut book, "1", "60000").unwrap();
        assert_eq!(realized.pnl_base, amount("10000"));
    }

    #[test]
    fn held_units_of_unknown_cost_keep_the_mix_unknown() {
        let mut book = CostBook::default();
        buy(&mut book, "1", "0");
        buy(&mut book, "1", "50000");
        let position = book.position(&key());
        assert_eq!(position.quantity, amount("2"));
        assert_eq!(position.cost, None);
        assert_eq!(sell(&mut book, "1", "60000"), None);
    }

    #[test]
    fn own_wallet_move_realizes_nothing_but_moves_quantity() {
        let mut book = CostBook::default();
        buy(&mut book, "2", "40000");
        let moved = book.apply(
            &key(),
            amount("-1"),
            Movement::Outgoing {
                price_base: amount("60000"),
                leaves: false,
            },
        );
        assert_eq!(moved, None);
        let position = book.position(&key());
        assert_eq!(position.quantity, amount("1"));
        assert_eq!(position.cost, Some(amount("40000")));
    }

    #[test]
    fn unrealized_is_zero_for_non_positive_quantity_or_unknown_cost() {
        let cost = Some(amount("100"));
        assert_eq!(unrealized(amount("-2"), cost, amount("130")), Amount::ZERO);
        assert_eq!(unrealized(amount("2"), None, amount("130")), Amount::ZERO);
        assert_eq!(unrealized(amount("2"), cost, amount("130")), amount("60"));
    }

    fn leg(asset: AssetRef, role: LegRole) -> Leg {
        Leg {
            store_id: "s".into(),
            asset,
            amount: amount("1"),
            role,
            to_store_id: None,
            price_usd: None,
            price_base: None,
            price_base_currency: None,
            fx_override: None,
            timestamp: None,
        }
    }

    #[test]
    fn fiat_never_takes_part() {
        let usd = || AssetRef::fiat("USD", "US Dollar");
        let btc = || AssetRef::crypto("BTC", "Bitcoin", Some("bitcoin"), Chain::Bitcoin);
        assert!(!takes_part(&leg(usd(), LegRole::Principal)));
        assert!(takes_part(&leg(btc(), LegRole::Principal)));
        assert!(!takes_part(&leg(btc(), LegRole::Fee)));
        assert!(!takes_part(&leg(btc(), LegRole::Pnl)));
        assert!(!takes_part(&leg(
            AssetRef::perp("bybit", "BTCUSDT"),
            LegRole::Principal
        )));
    }
}
