//! The v2 archive container: pure format code (header, keys, frames). File
//! handling lives in `kopek-vault`; nothing calls this from the app yet.
//!
//! ```text
//! HEADER(64) | LEASE(64) | SLOT frames | frames ... | INDEX frame | FOOTER(32)
//! ```

pub mod frame;
pub mod header;
pub mod keys;

pub use frame::{Codec, FrameAad, open_frame, seal_frame};
pub use header::{ArchiveHeader, HEADER_LEN, LEASE_LEN, LEASE_OFFSET, SLOTS_OFFSET};
pub use keys::{ArchiveKeys, CTX_ENTRY, CTX_INDEX, KeyClass};
