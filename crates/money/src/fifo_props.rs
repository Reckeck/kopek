//! FIFO and the average cost differ per sale, never in the total once every unit is sold.

use proptest::prelude::*;

use super::cost_basis::{CostBook, Movement, PositionKey};
use super::fifo::FifoLots;
use kopek_base::Amount;
use kopek_testkit::props::amount;

#[derive(Debug, Clone)]
enum Step {
    Buy(Amount, Amount, Amount),
    Sell(Amount, Amount),
}

fn steps() -> impl Strategy<Value = Vec<Step>> {
    let quantity = || amount(1..=50, 0);
    let price = || amount(1..=1000, 2);
    prop::collection::vec(
        prop_oneof![
            (quantity(), price(), amount(0..=500, 2))
                .prop_map(|(quantity, price, fee)| Step::Buy(quantity, price, fee)),
            (quantity(), price()).prop_map(|(quantity, price)| Step::Sell(quantity, price)),
        ],
        1..20,
    )
}

proptest! {
    #[test]
    fn the_total_gain_is_the_same_once_every_lot_is_sold(plan in steps(), last_price in amount(1..=1000, 2)) {
        let key = PositionKey { store_id: "s".into(), asset_key: "BTC".into() };
        let mut book = CostBook::default();
        let mut lots = FifoLots::default();
        let (mut held, mut average_gain, mut fifo_gain) = (Amount::ZERO, Amount::ZERO, Amount::ZERO);
        let mut sell = |quantity: Amount, price: Amount, book: &mut CostBook, lots: &mut FifoLots| {
            let sale = book.apply(&key, -quantity, Movement::Outgoing { price_base: price, leaves: true });
            average_gain += sale.map_or(Amount::ZERO, |sale| sale.pnl_base);
            let sale = lots.take("BTC", quantity, price, true);
            fifo_gain += sale.realized.map_or(Amount::ZERO, |sale| sale.pnl_base);
        };
        for step in plan {
            match step {
                Step::Buy(quantity, price, fee) => {
                    // The fee is part of the acquisition cost: per unit on top of the price.
                    let unit_cost = price + fee / quantity;
                    book.apply(&key, quantity, Movement::Incoming { price_base: unit_cost });
                    lots.add("BTC", quantity, unit_cost);
                    held += quantity;
                }
                Step::Sell(quantity, price) => {
                    let part = quantity.min(held);
                    if part.is_positive() {
                        sell(part, price, &mut book, &mut lots);
                        held -= part;
                    }
                }
            }
        }
        if held.is_positive() {
            sell(held, last_price, &mut book, &mut lots);
        }
        let tolerance = Amount::parse("0.000001").unwrap();
        prop_assert!((average_gain - fifo_gain).abs() < tolerance, "{average_gain} vs {fifo_gain}");
    }
}
