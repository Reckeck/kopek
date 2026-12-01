//! A-11: seeded random mutations of a valid file. `open` and every `get` on
//! what opens either answer or refuse; they never panic and never run away
//! (the whole loop has a time budget, and a lengthened file is only ever read
//! up to the caps the format sets).

use std::time::{Duration, Instant};

use super::fault::MemIo;
use super::test_support::{Built, PASSWORD};
use super::*;
use kopek_crypto::archive::Codec;

const PLAIN_CASES: usize = 10_000;
const ENCRYPTED_CASES: usize = 400;
const BUDGET: Duration = Duration::from_secs(120);

/// xorshift64: the same mutations on every run.
struct Seeded(u64);

impl Seeded {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }

    fn below(&mut self, bound: usize) -> usize {
        (self.next() % bound.max(1) as u64) as usize
    }
}

fn valid_file(encrypted: bool) -> Vec<u8> {
    let mut built = if encrypted {
        Built::encrypted()
    } else {
        Built::plain()
    };
    built.put("doc/a", b"first", Codec::Raw).commit();
    built
        .put("doc/a", b"second", Codec::Zstd)
        .put("doc/b", &vec![9u8; 5000], Codec::Zstd)
        .put("blob/c", &[7u8; 9000], Codec::Raw)
        .commit();
    built.archive.remove("doc/b").unwrap();
    built.put("doc/d", b"late", Codec::Raw).commit();
    built.bytes().to_vec()
}

fn mutate(bytes: &[u8], rng: &mut Seeded) -> Vec<u8> {
    let mut out = bytes.to_vec();
    for _ in 0..=rng.below(3) {
        let at = rng.below(out.len());
        match rng.below(7) {
            0 => out[at] ^= 1 << rng.below(8),
            1 => out[at] = rng.next() as u8,
            2 => out.truncate(at),
            3 => {
                let end = (at + rng.below(64)).min(out.len());
                out.drain(at..end);
            }
            4 => {
                let run: Vec<u8> = (0..rng.below(64)).map(|_| rng.next() as u8).collect();
                out.splice(at..at, run);
            }
            5 => {
                let end = (at + rng.below(256)).min(out.len());
                out[at..end].fill(0);
            }
            _ => {
                let end = (at + rng.below(256)).min(out.len());
                let copy = out[at..end].to_vec();
                let to = rng.below(out.len());
                out.splice(to..to, copy);
            }
        }
        if out.is_empty() {
            out.push(0);
        }
    }
    out
}

fn read_everything(archive: &Archive<MemIo>) {
    let ids: Vec<String> = archive.entries().map(|(id, _)| id.to_owned()).collect();
    for id in ids {
        let _ = archive.get(&id);
    }
}

fn fuzz(encrypted: bool, cases: usize, seed: u64) -> usize {
    let valid = valid_file(encrypted);
    let creds = if encrypted {
        Creds::Password(PASSWORD)
    } else {
        Creds::None
    };
    let mut rng = Seeded(seed);
    let started = Instant::now();
    let mut still_open = 0;
    for _ in 0..cases {
        let mutated = mutate(&valid, &mut rng);
        if let Ok(archive) = Archive::open_io(MemIo(mutated), creds) {
            read_everything(&archive);
            still_open += 1;
        }
    }
    assert!(started.elapsed() < BUDGET, "the mutations took too long");
    still_open
}

#[test]
fn ten_thousand_mutations_of_a_plain_file_never_panic_or_hang() {
    let still_open = fuzz(false, PLAIN_CASES, 0x9E37_79B9_7F4A_7C15);
    assert!(still_open > 0, "no mutation left the file readable");
    assert!(still_open < PLAIN_CASES, "no mutation was caught");
}

#[test]
fn mutations_of_an_encrypted_file_never_panic_or_hang() {
    let still_open = fuzz(true, ENCRYPTED_CASES, 0xD1B5_4A32_D192_ED03);
    assert!(still_open < ENCRYPTED_CASES, "no mutation was caught");
}
