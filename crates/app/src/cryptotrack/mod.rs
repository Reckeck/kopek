//! The application side of the crypto module: the background work that reads
//! the followed addresses (stage 2, spec E0 opens it, spec E6 fills it).
//!
//! What is stored lives in `kopek_model::cryptotrack`, the engine's
//! traits in `kopek_cryptotrack`, and the commands in
//! `crate::commands::cryptotrack`.

pub mod jobs;
