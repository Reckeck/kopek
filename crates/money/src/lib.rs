//! Pure money rules: no vault, clock or I/O.
#![warn(unreachable_pub)]

pub mod adjustments;
pub mod asset_holdings;
pub mod books;
pub mod bulk;
pub mod cashback;
pub mod categories;
#[cfg(test)]
mod categories_tests;
pub mod category_removal;
pub mod category_tree;
pub mod cost_basis;
pub mod crypto_attach;
#[cfg(test)]
mod crypto_attach_tests;
pub mod crypto_purchases;
#[cfg(test)]
mod crypto_purchases_tests;
pub mod distribution;
#[cfg(test)]
mod distribution_tests;
pub mod enrichment;
pub mod fifo;
#[cfg(test)]
mod fifo_props;
pub mod foreign_spend;
pub mod inflation;
#[cfg(test)]
mod inflation_props;
pub mod interest;
pub mod interest_payout;
#[cfg(test)]
mod interest_props;
#[cfg(test)]
mod interest_tests;
pub mod investments;
pub mod investor_scale;
pub mod ledger;
pub mod mcc;
pub mod month_balance;
#[cfg(test)]
mod month_balance_tests;
pub mod payment_cost;
#[cfg(test)]
mod payment_cost_tests;
pub mod portfolio;
pub mod preview;
pub mod price_info;
pub mod products;
#[cfg(test)]
mod products_tests;
pub mod purchase_items;
pub mod purchase_tax;
pub mod rates;
pub mod rebase;
pub mod receipt;
pub mod search;
pub mod shared_ratios;
pub mod shared_split;
pub mod store_change;
pub mod store_links;
#[cfg(test)]
mod store_links_tests;
pub mod store_months;
pub mod store_undo;
pub mod stores;
#[cfg(test)]
mod stores_tests;
pub mod transactions;
pub mod tree;
pub mod txinfo;
#[cfg(test)]
mod txinfo_props;
pub mod validate;
pub mod valuation;
pub mod withheld;
pub mod worth;
