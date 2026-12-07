//! Household: attachments, contacts, debts, losses, loyalty, property links, relations, shared events,
//! utilities and vehicles (spec crate-split, `kopek-household`). Pure rules over the vault document; the
//! scenarios that write live in `kopek-usecases` (`usecases::household`).
#![warn(unreachable_pub)]

pub mod amount_words;
pub mod attachments;
pub mod attachments_cleanup;
pub mod contact_kinds;
pub mod contacts;
pub mod debts;
pub mod document_fields;
pub mod document_packs;
pub mod document_pdf;
pub mod document_sheet;
pub mod losses;
pub mod loyalty;
pub mod operations_pdf;
mod pdf_sheet;
pub mod property_links;
pub mod relations;
pub mod requisites;
pub mod shared_events;
#[cfg(test)]
mod shared_events_tests;
pub mod utilities;
pub mod vehicle;
