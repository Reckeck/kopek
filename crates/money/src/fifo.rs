//! First-in-first-out cost of sold units: the lots of an asset are consumed oldest first.
//!
//! The counterpart of the average-cost `CostBook` for the tax return (owner decision 2026-12-02). The pool is one
//! per asset over the scope the caller replays (the personal accounts), so a move between two accounts of the scope
//! touches no lot. A buy fee is not part of a lot's cost, as it is not part of the average cost: a fee is the
//! transaction's own cost, reported next to the sale it belongs to.

use std::collections::{HashMap, VecDeque};

use kopek_base::Amount;

use crate::cost_basis::{Realized, Replayed};

#[derive(Debug, Clone, Copy)]
struct Lot {
    quantity: Amount,
    /// Per unit, base currency; `None` when unknown.
    cost: Option<Amount>,
}

/// What a sale closed: the gain of the units whose lot cost is known, the held quantity whose cost is not.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct FifoSale {
    pub realized: Option<Realized>,
    pub uncosted: Option<Amount>,
}

#[derive(Debug, Default)]
pub struct FifoLots {
    lots: HashMap<String, VecDeque<Lot>>,
}

impl FifoLots {
    /// A new lot at the back; a zero `unit_cost` is an unknown one.
    pub fn add(&mut self, asset: &str, quantity: Amount, unit_cost: Amount) {
        if !quantity.is_positive() {
            return;
        }
        let cost = (!unit_cost.is_zero()).then_some(unit_cost);
        self.lots
            .entry(asset.to_string())
            .or_default()
            .push_back(Lot { quantity, cost });
    }

    /// Whether a lot of known cost is held: a sale of `asset` now would get a row with a known cost.
    pub fn holds_known_cost(&self, asset: &str) -> bool {
        self.lots
            .get(asset)
            .is_some_and(|queue| queue.iter().any(|lot| lot.cost.is_some()))
    }

    /// Takes `quantity` from the oldest lots. A sale (`leaves`, with a known `price`) realizes the lots of known
    /// cost; the lots of unknown cost and the part beyond every lot are reported together as `uncosted`.
    pub fn take(&mut self, asset: &str, quantity: Amount, price: Amount, leaves: bool) -> FifoSale {
        let queue = self.lots.entry(asset.to_string()).or_default();
        let mut left = quantity.abs();
        let (mut known_quantity, mut known_cost, mut unknown) =
            (Amount::ZERO, Amount::ZERO, Amount::ZERO);
        while left.is_positive() {
            let Some(front) = queue.front_mut() else {
                break;
            };
            let part = left.min(front.quantity);
            match front.cost {
                Some(cost) => {
                    known_quantity += part;
                    known_cost += cost * part;
                }
                None => unknown += part,
            }
            front.quantity -= part;
            left -= part;
            if front.quantity.is_zero() {
                queue.pop_front();
            }
        }
        if !leaves || price.is_zero() {
            return FifoSale::default();
        }
        FifoSale {
            realized: known_quantity.is_positive().then(|| Realized {
                quantity: known_quantity,
                pnl_base: price * known_quantity - known_cost,
                proceeds_base: price * known_quantity,
                cost_base: known_cost,
            }),
            uncosted: (unknown + left).is_positive().then_some(unknown + left),
        }
    }

    /// Replays the legs of one transaction (as `CostStrategy` returned them) into the lots; one outcome per leg.
    /// Only the legs of stores `in_scope` take part; a move between two of them carries nothing, the pool is shared.
    pub fn replay(&mut self, legs: &[Replayed], in_scope: &dyn Fn(&str) -> bool) -> Vec<FifoSale> {
        legs.iter()
            .map(|replayed| {
                let leg = &replayed.leg;
                let asset = leg.asset.key();
                if !in_scope(&leg.store_id) || leg.asset.is_fiat() || leg.asset.is_derivative() {
                    return FifoSale::default();
                }
                if leg.amount.is_positive() {
                    let from_scope = replayed.own_move
                        && legs.iter().any(|source| {
                            source.own_move
                                && source.leg.amount.is_negative()
                                && in_scope(&source.leg.store_id)
                                && source.leg.to_store_id.as_deref() == Some(leg.store_id.as_str())
                                && source.leg.asset.key() == asset
                        });
                    if !from_scope {
                        self.add(&asset, leg.amount, replayed.booked_price);
                    }
                    return FifoSale::default();
                }
                let to_scope =
                    replayed.own_move && leg.to_store_id.as_deref().is_some_and(in_scope);
                if to_scope {
                    return FifoSale::default();
                }
                self.take(&asset, leg.amount, replayed.booked_price, replayed.leaves)
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn gain(sale: FifoSale) -> Amount {
        sale.realized
            .map_or(Amount::ZERO, |realized| realized.pnl_base)
    }

    #[test]
    fn the_oldest_lot_is_sold_first() {
        let mut lots = FifoLots::default();
        lots.add("BTC", amount("1"), amount("3000000"));
        lots.add("BTC", amount("1"), amount("5000000"));
        let sale = lots.take("BTC", amount("1"), amount("6000000"), true);
        assert_eq!(gain(sale), amount("3000000"));
        let next = lots.take("BTC", amount("1"), amount("6000000"), true);
        assert_eq!(gain(next), amount("1000000"));
    }

    #[test]
    fn a_sale_splits_a_lot_and_spans_two() {
        let mut lots = FifoLots::default();
        lots.add("BTC", amount("1"), amount("100"));
        lots.add("BTC", amount("2"), amount("200"));
        let sale = lots.take("BTC", amount("2"), amount("300"), true);
        let realized = sale.realized.unwrap();
        assert_eq!(
            (realized.quantity, realized.cost_base, realized.pnl_base),
            (amount("2"), amount("300"), amount("300"))
        );
        let rest = lots.take("BTC", amount("1"), amount("300"), true);
        assert_eq!(
            gain(rest),
            amount("100"),
            "the second lot kept 1 of 2 units"
        );
    }

    #[test]
    fn units_of_unknown_cost_are_listed_not_counted() {
        let mut lots = FifoLots::default();
        lots.add("SOL", amount("1"), Amount::ZERO);
        lots.add("SOL", amount("1"), amount("10"));
        let sale = lots.take("SOL", amount("2"), amount("30"), true);
        assert_eq!(sale.uncosted, Some(amount("1")));
        assert_eq!(gain(sale), amount("20"));
    }

    #[test]
    fn a_part_beyond_every_lot_is_listed_as_unknown_cost() {
        let mut lots = FifoLots::default();
        lots.add("ETH", amount("1"), amount("10"));
        let sale = lots.take("ETH", amount("3"), amount("30"), true);
        assert_eq!(sale.realized.unwrap().quantity, amount("1"));
        assert_eq!(sale.uncosted, Some(amount("2")));
        let none = lots.take("ETH", amount("1"), amount("30"), true);
        assert_eq!((none.realized, none.uncosted), (None, Some(amount("1"))));
        let unseen = lots.take("DOGE", amount("5"), amount("1"), true);
        assert_eq!(unseen.uncosted, Some(amount("5")));
        assert_eq!(
            lots.take("DOGE", amount("5"), amount("1"), false),
            FifoSale::default()
        );
    }

    #[test]
    fn a_move_out_consumes_lots_and_realizes_nothing() {
        let mut lots = FifoLots::default();
        lots.add("BTC", amount("2"), amount("100"));
        assert_eq!(
            lots.take("BTC", amount("1"), amount("500"), false),
            FifoSale::default()
        );
        assert_eq!(
            lots.take("BTC", amount("1"), amount("500"), true)
                .realized
                .unwrap()
                .quantity,
            amount("1")
        );
    }
}
