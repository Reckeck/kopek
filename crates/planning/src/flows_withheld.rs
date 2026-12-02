//! The tax withheld from an income, valued like the income itself (receipt-tax-cashback D17): the flow value stays
//! what arrived (net, the budget math), `Flow::withheld` is the tax in the same report currency at the same moment,
//! so a report can show «до налога» beside the net.

use kopek_base::Amount;
use kopek_model::{LegRole, Transaction};
use kopek_money::withheld::withheld_amount;
use kopek_money::worth::FlowClass;

/// What arrived on an income: the sum of its incoming principal legs, in the income's own asset.
fn arrived(tx: &Transaction) -> Amount {
    tx.legs()
        .into_iter()
        .filter(|leg| leg.role == LegRole::Principal && leg.amount.is_positive())
        .fold(Amount::ZERO, |sum, leg| sum + leg.amount)
}

/// The withheld tax of the income `tx` in the currency `value` (its net) is in: `value × withheld / arrived`. Zero
/// for anything that is not an income, for an income without a tax and when the net has no rate (`value` is zero).
pub(crate) fn withheld_in(tx: &Transaction, class: FlowClass, value: Amount) -> Amount {
    if class != FlowClass::Income {
        return Amount::ZERO;
    }
    let tax = withheld_amount(tx);
    let net = arrived(tx);
    if !tax.is_positive() || !net.is_positive() {
        return Amount::ZERO;
    }
    value
        .checked_mul(tax)
        .and_then(|product| product.checked_div(net))
        .map_or(Amount::ZERO, |part| part.round(2))
}
