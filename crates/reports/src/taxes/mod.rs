//! Tax estimates (redesign v3.5, ADR 07, decision 7): pure functions of the year's values and the operations, never
//! stored. The amounts are in the tax currency; the caller converts and sorts the operations.

pub mod crypto;
pub mod crypto_files;
pub mod export;
pub mod files;
pub mod npd;
pub mod paid;
pub mod personal;
pub mod reserve;
pub mod usn_expense;
pub mod usn_income;
