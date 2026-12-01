//! Cashback (receipt-tax-cashback, module 2): the proposal a card rule makes, the link from an accrual to its
//! purchase, and the one switch that decides whether a still-expected cashback already reduces the purchase.

#[cfg(test)]
mod classify_tests;
mod link;
mod propose;
mod rule;

pub use link::{CashbackIndex, PurchaseCashback, cashback_of, linked_purchase};
pub use propose::{PurchaseQuery, expected_window, propose_cashback, rule_owner};
pub use rule::{check_cashback_link, check_rule};

/// Owner question Q1 (spec): does cashback that has not arrived yet already reduce the purchase's expense?
/// The proposal of the spec is `false`: only ARRIVED cashback counts, an expected one is shown on the card only.
/// This is the one place to flip it.
pub const EXPECTED_REDUCES_EXPENSE: bool = false;
