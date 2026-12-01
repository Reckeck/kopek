//! The INDEX: one MessagePack (named) map of the committed state, sealed in a
//! frame with id `"index"` under the index key and the footer's generation as
//! seq. Every field has a default, so a reader of today accepts an INDEX that
//! lacks a field a later build adds. Entry ids unknown to the caller are kept
//! as they are. Sealing the frame (encrypted or plain) is the file layer's job.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::codec::Codec;
use super::frame::MAX_FRAME_LEN;
use super::header::SLOTS_OFFSET;
use super::limits::{MAX_ENTRIES, MAX_INDEX_LEN, check_entry_id};
use super::parts::part_count;
use kopek_base::error::{Error, Result};

/// The entry id of the INDEX frame.
pub const INDEX_ID: &str = "index";

/// One frame of a chunked entry (`blob/<id>#<n>`).
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Part {
    pub offset: u64,
    /// Bytes of the whole frame, its length field included.
    pub len: u32,
    pub seq: u64,
}

/// Where an entry lives and how to read it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct EntryInfo {
    pub seq: u64,
    pub offset: u64,
    /// Bytes of the whole frame, its length field included.
    pub len: u32,
    /// Length of the payload after decoding (the whole entry when chunked).
    pub raw_len: u64,
    pub codec: Codec,
    /// Empty: the entry is the single frame at `offset`.
    pub parts: Vec<Part>,
}

impl Default for EntryInfo {
    fn default() -> Self {
        Self {
            seq: 0,
            offset: 0,
            len: 0,
            raw_len: 0,
            codec: Codec::Raw,
            parts: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Index {
    pub generation: u64,
    /// File offset of the previous INDEX frame (0: none).
    pub prev_index: u64,
    /// Opaque to the container; the caller's document schema.
    pub doc_schema: u32,
    pub next_seq: u64,
    pub live_bytes: u64,
    pub garbage_bytes: u64,
    pub entries: BTreeMap<String, EntryInfo>,
}

impl Index {
    /// The next entry seq; the counter never goes back and overflow is an error.
    pub fn allocate_seq(&mut self) -> Result<u64> {
        let seq = self.next_seq;
        self.next_seq = seq
            .checked_add(1)
            .ok_or_else(|| Error::InvalidInput("seq overflow".into()))?;
        Ok(seq)
    }

    /// The generation of the commit that follows this one.
    pub fn next_generation(&self) -> Result<u64> {
        self.generation
            .checked_add(1)
            .ok_or_else(|| Error::InvalidInput("generation overflow".into()))
    }

    pub fn encode(&self) -> Result<Vec<u8>> {
        let bytes =
            rmp_serde::to_vec_named(self).map_err(|err| Error::Serialize(err.to_string()))?;
        if bytes.len() > MAX_INDEX_LEN || self.entries.len() > MAX_ENTRIES {
            return Err(Error::InvalidInput("index too large".into()));
        }
        Ok(bytes)
    }

    /// Decodes and checks an authenticated INDEX; any violation is a
    /// `Deserialize` error (a corruption-class answer, see OQ-A7).
    pub fn decode(bytes: &[u8]) -> Result<Self> {
        if bytes.len() > MAX_INDEX_LEN {
            return Err(Error::Deserialize("index too large".into()));
        }
        let index: Self =
            rmp_serde::from_slice(bytes).map_err(|err| Error::Deserialize(err.to_string()))?;
        index.check()?;
        Ok(index)
    }

    fn check(&self) -> Result<()> {
        if self.entries.len() > MAX_ENTRIES {
            return Err(Error::Deserialize("too many entries".into()));
        }
        for (id, entry) in &self.entries {
            check_entry_id(id).map_err(|_| Error::Deserialize("bad entry id".into()))?;
            entry.check(self.next_seq)?;
        }
        Ok(())
    }
}

impl EntryInfo {
    fn check(&self, next_seq: u64) -> Result<()> {
        let bad = |what: &str| Err(Error::Deserialize(what.into()));
        if !self.parts.is_empty() && part_count(self.raw_len) != Some(self.parts.len()) {
            return bad("parts do not match the length");
        }
        if !self.parts.is_empty() && (self.offset, self.len, self.seq) != (0, 0, 0) {
            return bad("an entry with parts has a frame of its own");
        }
        if self.parts.is_empty() {
            if self.raw_len > MAX_FRAME_LEN as u64 {
                return bad("entry too large");
            }
            if !frame_is_sane(self.offset, self.len, self.seq, next_seq) {
                return bad("bad entry frame");
            }
        }
        if self
            .parts
            .iter()
            .any(|part| !frame_is_sane(part.offset, part.len, part.seq, next_seq))
        {
            return bad("bad part frame");
        }
        Ok(())
    }
}

fn frame_is_sane(offset: u64, len: u32, seq: u64, next_seq: u64) -> bool {
    offset >= SLOTS_OFFSET
        && offset.checked_add(u64::from(len)).is_some()
        && usize::try_from(len).is_ok_and(|len| len <= MAX_FRAME_LEN + 4)
        && seq < next_seq
}

#[cfg(test)]
mod tests {
    use super::super::parts::PART_LEN;
    use super::*;

    fn entry(seq: u64, offset: u64) -> EntryInfo {
        EntryInfo {
            seq,
            offset,
            len: 4096,
            raw_len: 10,
            codec: Codec::Zstd,
            parts: Vec::new(),
        }
    }

    fn index() -> Index {
        let mut index = Index {
            generation: 3,
            prev_index: 9000,
            doc_schema: 5,
            next_seq: 2,
            live_bytes: 8192,
            garbage_bytes: 100,
            ..Index::default()
        };
        index.entries.insert("doc/meta".into(), entry(0, 128));
        index.entries.insert("doc/g1".into(), entry(1, 4224));
        index
    }

    #[test]
    fn an_index_round_trips_in_a_stable_order() {
        let bytes = index().encode().unwrap();
        assert_eq!(Index::decode(&bytes).unwrap(), index());
        assert_eq!(bytes, index().encode().unwrap());
    }

    #[test]
    fn the_index_format_vector() {
        let mut small = Index {
            next_seq: 1,
            ..Index::default()
        };
        small.entries.insert("a".into(), entry(0, 128));
        let bytes = small.encode().unwrap();
        assert_eq!(
            bytes,
            [
                0x87, 0xAA, b'g', b'e', b'n', b'e', b'r', b'a', b't', b'i', b'o', b'n', 0, 0xAA,
                b'p', b'r', b'e', b'v', b'_', b'i', b'n', b'd', b'e', b'x', 0, 0xAA, b'd', b'o',
                b'c', b'_', b's', b'c', b'h', b'e', b'm', b'a', 0, 0xA8, b'n', b'e', b'x', b't',
                b'_', b's', b'e', b'q', 1, 0xAA, b'l', b'i', b'v', b'e', b'_', b'b', b'y', b't',
                b'e', b's', 0, 0xAD, b'g', b'a', b'r', b'b', b'a', b'g', b'e', b'_', b'b', b'y',
                b't', b'e', b's', 0, 0xA7, b'e', b'n', b't', b'r', b'i', b'e', b's', 0x81, 0xA1,
                b'a', 0x86, 0xA3, b's', b'e', b'q', 0, 0xA6, b'o', b'f', b'f', b's', b'e', b't',
                0xCC, 128, 0xA3, b'l', b'e', b'n', 0xCD, 0x10, 0x00, 0xA7, b'r', b'a', b'w', b'_',
                b'l', b'e', b'n', 10, 0xA5, b'c', b'o', b'd', b'e', b'c', 1, 0xA5, b'p', b'a',
                b'r', b't', b's', 0x90,
            ]
        );
    }

    #[test]
    fn a_missing_field_takes_its_default_and_an_unknown_one_is_ignored() {
        #[derive(Serialize)]
        struct Future {
            generation: u64,
            from_the_future: u8,
        }
        let bytes = rmp_serde::to_vec_named(&Future {
            generation: 4,
            from_the_future: 1,
        })
        .unwrap();
        let decoded = Index::decode(&bytes).unwrap();
        assert_eq!(decoded.generation, 4);
        assert!(decoded.entries.is_empty());
    }

    #[test]
    fn chunked_parts_round_trip() {
        let mut chunked = index();
        let mut info = entry(0, 0);
        info.len = 0;
        info.raw_len = 2 * super::super::parts::PART_LEN as u64;
        info.parts = vec![
            Part {
                offset: 128,
                len: 4096,
                seq: 0,
            },
            Part {
                offset: 4224,
                len: 4096,
                seq: 1,
            },
        ];
        chunked.entries.insert("blob/x".into(), info);
        let bytes = chunked.encode().unwrap();
        assert_eq!(Index::decode(&bytes).unwrap(), chunked);
    }

    fn good_part() -> Part {
        Part {
            offset: 128,
            len: 4096,
            seq: 0,
        }
    }

    fn with_entry(id: &str, info: EntryInfo) -> Vec<u8> {
        let mut bad = index();
        bad.entries.insert(id.into(), info);
        rmp_serde::to_vec_named(&bad).unwrap()
    }

    #[test]
    fn an_entry_with_parts_must_carry_no_frame_of_its_own() {
        let two_parts = || EntryInfo {
            raw_len: 2 * PART_LEN as u64,
            parts: vec![good_part(), good_part()],
            ..entry(0, 0)
        };
        let clean = EntryInfo {
            len: 0,
            ..two_parts()
        };
        assert!(Index::decode(&with_entry("x", clean.clone())).is_ok());
        for stray in [
            EntryInfo {
                offset: 128,
                ..clean.clone()
            },
            EntryInfo {
                len: 4096,
                ..clean.clone()
            },
            EntryInfo { seq: 1, ..clean },
        ] {
            assert!(
                matches!(
                    Index::decode(&with_entry("x", stray.clone())),
                    Err(Error::Deserialize(_))
                ),
                "{stray:?}"
            );
        }
    }

    #[test]
    fn a_hostile_index_is_refused_with_a_deserialize_error() {
        let cases = [
            ("a/../b", entry(0, 128)),
            ("A", entry(0, 128)),
            ("x", entry(0, 10)),
            ("x", entry(5, 128)),
            (
                "x",
                EntryInfo {
                    raw_len: u64::MAX,
                    ..entry(0, 128)
                },
            ),
            (
                "x",
                EntryInfo {
                    len: u32::MAX,
                    ..entry(0, 128)
                },
            ),
            (
                "x",
                EntryInfo {
                    offset: u64::MAX,
                    ..entry(0, 128)
                },
            ),
            (
                "x",
                EntryInfo {
                    raw_len: 2 * PART_LEN as u64 + 1,
                    parts: vec![good_part(), good_part()],
                    ..entry(0, 128)
                },
            ),
            (
                "x",
                EntryInfo {
                    raw_len: 0,
                    parts: vec![good_part()],
                    ..entry(0, 128)
                },
            ),
            (
                "x",
                EntryInfo {
                    raw_len: u64::MAX,
                    parts: vec![good_part()],
                    ..entry(0, 128)
                },
            ),
            (
                "x",
                EntryInfo {
                    parts: vec![Part {
                        offset: 128,
                        len: 10,
                        seq: 99,
                    }],
                    ..entry(0, 128)
                },
            ),
        ];
        for (id, info) in cases {
            assert!(
                matches!(
                    Index::decode(&with_entry(id, info.clone())),
                    Err(Error::Deserialize(_))
                ),
                "{id} {info:?}"
            );
        }
        assert!(matches!(Index::decode(&[0xC1]), Err(Error::Deserialize(_))));
        assert!(matches!(
            Index::decode(b"garbage"),
            Err(Error::Deserialize(_))
        ));
    }

    #[test]
    fn an_index_over_the_size_limit_is_refused_unread() {
        let big = vec![0u8; MAX_INDEX_LEN + 1];
        assert!(matches!(Index::decode(&big), Err(Error::Deserialize(_))));
    }

    #[test]
    fn counters_never_wrap() {
        let mut full = Index {
            next_seq: u64::MAX,
            generation: u64::MAX,
            ..Index::default()
        };
        assert!(full.allocate_seq().is_err());
        assert!(full.next_generation().is_err());
        let mut fresh = Index::default();
        assert_eq!(fresh.allocate_seq().unwrap(), 0);
        assert_eq!(fresh.allocate_seq().unwrap(), 1);
        assert_eq!(fresh.next_generation().unwrap(), 1);
    }
}
