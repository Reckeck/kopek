#![warn(unreachable_pub)]
//! `kopek-testkit`: test support that needs the model, the base and the vault only. It is a
//! dev-only crate: no crate lists it as a normal dependency (`kopek-usecases` reaches
//! it through its `testkit` feature and its dev-dependencies).
//!
//! The helpers that need `Session` or `service::test_support` stay in `kopek-usecases`'s
//! `testkit` module, which re-exports this crate.

pub mod builders;
mod memory;
pub mod props;

/// The money-blockers' clock: the one from `kopek-base`, not a copy.
pub use kopek_base::time::FixedClock;
pub use memory::InMemoryPersistence;
