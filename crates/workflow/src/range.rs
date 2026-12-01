//! The values of a `loop.range` node.

use rust_decimal::Decimal;

/// `from`, `from + step`, … while inside `to`, at most `max` values. The walk
/// also ends when the next value does not fit a decimal: the bounds come from
/// the graph and may sit at the edge of the range, where `+` would panic.
pub(crate) fn range_values(from: Decimal, to: Decimal, step: Decimal, max: usize) -> Vec<Decimal> {
    let mut values = Vec::new();
    let mut current = from;
    while (step.is_sign_positive() && current <= to) || (step.is_sign_negative() && current >= to) {
        if values.len() >= max {
            break;
        }
        values.push(current);
        match current.checked_add(step) {
            Some(next) => current = next,
            None => break,
        }
    }
    values
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn walks_up_and_down() {
        let one = Decimal::ONE;
        assert_eq!(range_values(one, Decimal::from(3), one, 10).len(), 3);
        assert_eq!(range_values(Decimal::from(3), one, -one, 10).len(), 3);
        assert_eq!(range_values(one, Decimal::from(100), one, 5).len(), 5);
    }

    #[test]
    fn stops_instead_of_overflowing_at_the_edge_of_the_range() {
        let values = range_values(Decimal::MAX - Decimal::ONE, Decimal::MAX, Decimal::ONE, 200);
        assert_eq!(values, vec![Decimal::MAX - Decimal::ONE, Decimal::MAX]);
        let down = range_values(Decimal::MIN, Decimal::MIN, -Decimal::ONE, 200);
        assert_eq!(down, vec![Decimal::MIN]);
    }
}
