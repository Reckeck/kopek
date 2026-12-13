//! The `money` module group (spec core-strangler, D1).

pub mod adjustments;
pub mod asset_holdings;
pub mod bulk;
pub mod capital;
pub mod cashback_booking;
pub mod cashback_rule;
#[cfg(test)]
mod cashback_tests;
pub mod conversion;
#[cfg(test)]
mod conversion_tests;
pub mod enrichment;
pub mod inflation;
pub mod interest;
pub mod investments;
#[cfg(test)]
mod items_tests;
pub mod portfolio;
pub mod preview;
pub mod price_info;
pub mod products;
#[cfg(test)]
mod products_tests;
pub mod property_purchase;
#[cfg(test)]
mod purchase_tax_tests;
pub mod rates;
pub mod rebase;
#[cfg(test)]
mod receipt_tests;
pub mod store_change;
pub mod stores;
#[cfg(test)]
mod stores_delete_tests;
pub mod transactions;
pub mod valuation;
#[cfg(test)]
mod withheld_tests;
pub mod worth;
