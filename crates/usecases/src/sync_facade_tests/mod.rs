//! Tests of `kopek-sync` items that need something only the facade has (`Session`,
//! `service::test_support`). They moved here from the crate with their assertions unchanged
//! (crate-split D6).

mod apply_tests;
mod cashback_sync_tests;
mod items_sync_tests;
mod sync_pins_tests;
mod transfer;
