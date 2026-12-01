//! The v2 archive container: pure format code (header, keys, frames). File
//! handling lives in `kopek-vault`; nothing calls this from the app yet.
//!
//! ```text
//! HEADER(64) | LEASE(64) | SLOT frames | frames ... | INDEX frame | FOOTER(32)
//! ```

pub mod codec;
pub mod footer;
pub mod frame;
pub mod header;
pub mod index;
pub mod keys;
pub mod limits;
pub mod parts;
pub mod plain_frame;
pub mod slot;

pub use codec::Codec;
pub use footer::{FOOTER_LEN, Footer, TAIL_MAGIC};
pub use frame::{FrameAad, MAX_FRAME_LEN, open_frame, open_frame_up_to, seal_frame};
pub use header::{ArchiveHeader, HEADER_LEN, LEASE_LEN, LEASE_OFFSET, SLOTS_OFFSET};
pub use index::{EntryInfo, INDEX_ID, Index, Part};
pub use keys::{ArchiveKeys, CTX_ENTRY, CTX_INDEX, KeyClass};
pub use limits::{MAX_ENTRIES, MAX_ID_LEN, MAX_INDEX_LEN, check_entry_id};
pub use parts::{MAX_PARTS, PART_LEN, part_count, part_id, part_raw_len};
pub use plain_frame::{open_plain_frame, open_plain_frame_up_to, seal_plain_frame};
pub use slot::{SLOT_LEN, open_slot, open_slots, seal_password_slots, seal_slot};
