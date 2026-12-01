use super::fault::{Fault, FaultKind};
use super::fault::{FaultIo, MemIo};
use super::io::ArchiveIo;
use super::locate::read_frame;
use super::test_support::{Built, PASSWORD, cheap_kdf};
use super::*;
use crate::vault_io::lease::{LeaseRead, LeaseState, decode};
use kopek_crypto::archive::{Codec, FOOTER_LEN, Footer};

fn open_plain(bytes: Vec<u8>) -> Result<Archive<MemIo>> {
    Archive::open_io(MemIo(bytes), Creds::None)
}

fn open_encrypted(bytes: Vec<u8>) -> Result<Archive<MemIo>> {
    Archive::open_io(MemIo(bytes), Creds::Password(PASSWORD))
}

fn two_commits(built: &mut Built) -> usize {
    built.put("doc/a", b"first", Codec::Raw).commit();
    let first_commit_end = built.len();
    built
        .put("doc/a", b"second", Codec::Zstd)
        .put("doc/b", &vec![9u8; 5000], Codec::Zstd)
        .commit();
    first_commit_end
}

#[test]
fn create_writes_a_free_lease_block_and_an_empty_committed_archive() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    let archive = Archive::create(&path, Creds::Password(PASSWORD), cheap_kdf(), 0).unwrap();
    assert_eq!(archive.generation(), 0);
    assert_eq!(archive.entries().count(), 0);
    let bytes = std::fs::read(&path).unwrap();
    assert_eq!(archive.committed_len(), bytes.len() as u64);
    assert_eq!(&bytes[..8], b"TRDWVLT\0");
    let LeaseRead::Block(block) = decode(bytes[64..128].try_into().unwrap()) else {
        panic!("an all-zero or damaged lease block");
    };
    assert_eq!(block.state, LeaseState::Free);
    let reopened = Archive::open(&path, Creds::Password(PASSWORD), OpenMode::ReadOnly).unwrap();
    assert_eq!(reopened.file_id(), archive.file_id());
}

#[test]
fn create_refuses_an_existing_file_and_open_a_missing_one() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    std::fs::write(&path, b"x").unwrap();
    assert!(matches!(
        Archive::create(&path, Creds::None, cheap_kdf(), 0),
        Err(Error::AlreadyExists(_))
    ));
    assert!(matches!(
        Archive::open(&dir.path().join("none"), Creds::None, OpenMode::ReadOnly),
        Err(Error::NotFound(_))
    ));
}

#[test]
fn a_plain_archive_is_never_an_encrypted_one_or_the_other_way() {
    let dir = tempfile::tempdir().unwrap();
    let plain = dir.path().join("p.wallet");
    Archive::create(&plain, Creds::None, cheap_kdf(), 0).unwrap();
    assert!(matches!(
        Archive::open(&plain, Creds::Password(PASSWORD), OpenMode::ReadOnly),
        Err(Error::Unsupported)
    ));
    let encrypted = dir.path().join("e.wallet");
    Archive::create(&encrypted, Creds::Password(PASSWORD), cheap_kdf(), 0).unwrap();
    assert!(matches!(
        Archive::open(&encrypted, Creds::None, OpenMode::ReadOnly),
        Err(Error::Secret)
    ));
    assert!(matches!(
        Archive::open(&encrypted, Creds::Password(b"wrong"), OpenMode::ReadOnly),
        Err(Error::Secret)
    ));
}

#[test]
fn get_returns_the_newest_committed_payloads_in_both_variants() {
    for (built, creds) in [
        (Built::plain(), Creds::None),
        (Built::encrypted(), Creds::Password(PASSWORD)),
    ] {
        let mut built = built;
        two_commits(&mut built);
        let archive = Archive::open_io(built.mem(), creds).unwrap();
        assert_eq!(archive.generation(), 2);
        assert_eq!(archive.get("doc/a").unwrap().unwrap().to_vec(), b"second");
        assert_eq!(
            archive.get("doc/b").unwrap().unwrap().to_vec(),
            vec![9u8; 5000]
        );
        assert_eq!(archive.get("doc/none").unwrap(), None);
        assert!(matches!(archive.get("Bad Id"), Err(Error::InvalidInput(_))));
        assert_eq!(archive.entries().count(), 2);
        assert_eq!(archive.committed_len(), built.len() as u64);
    }
}

#[test]
fn open_never_writes_and_reads_only_the_header_slots_and_index() {
    let mut built = Built::plain();
    two_commits(&mut built);
    let io = FaultIo::new(built.mem(), None);
    let archive = Archive::open_io(io, Creds::None).unwrap();
    assert!(archive.io.log().is_empty());
}

#[test]
fn a_frame_stranded_after_the_last_commit_is_not_part_of_it() {
    let mut built = Built::encrypted();
    two_commits(&mut built);
    let committed = built.len();
    let mut writer = Archive::open_io(
        FaultIo::new(
            built.mem(),
            Some(Fault {
                at: 2,
                kind: FaultKind::Kill,
            }),
        ),
        Creds::Password(PASSWORD),
    )
    .unwrap();
    writer.mode = OpenMode::Write;
    writer.put("doc/c", b"uncommitted", Codec::Raw).unwrap();
    assert!(writer.commit().is_err());
    let stranded = writer.io.into_inner().0;
    assert!(stranded.len() > committed);
    let archive = open_encrypted(stranded).unwrap();
    assert_eq!(archive.generation(), 2);
    assert_eq!(archive.committed_len(), committed as u64);
    assert_eq!(archive.get("doc/c").unwrap(), None);
}

#[test]
fn a_torn_footer_falls_back_to_the_previous_commit_at_every_byte() {
    let mut built = Built::plain();
    let first_end = two_commits(&mut built);
    let full = built.len();
    for kept in 0..FOOTER_LEN {
        let cut = full - FOOTER_LEN + kept;
        let archive = open_plain(built.bytes()[..cut].to_vec()).unwrap();
        assert_eq!(archive.generation(), 1, "kept {kept}");
        assert_eq!(archive.committed_len(), first_end as u64);
        assert_eq!(archive.get("doc/a").unwrap().unwrap().to_vec(), b"first");
        assert_eq!(archive.get("doc/b").unwrap(), None);
    }
}

#[test]
fn a_file_cut_anywhere_inside_the_newest_commit_opens_the_previous_one() {
    let mut built = Built::plain();
    let first_end = two_commits(&mut built);
    for cut in first_end..built.len() {
        let archive = open_plain(built.bytes()[..cut].to_vec()).unwrap();
        assert_eq!(archive.generation(), 1, "cut {cut}");
        assert_eq!(archive.get("doc/a").unwrap().unwrap().to_vec(), b"first");
    }
}

#[test]
fn a_flipped_byte_in_the_footer_alone_is_recovered_by_the_scan() {
    for (mut built, creds) in [
        (Built::plain(), Creds::None),
        (Built::encrypted(), Creds::Password(PASSWORD)),
    ] {
        let first_end = two_commits(&mut built);
        let footer_start = built.len() - FOOTER_LEN;
        for position in footer_start..built.len() {
            let mut bytes = built.bytes().to_vec();
            bytes[position] ^= 0x01;
            let archive = Archive::open_io(MemIo(bytes), creds).unwrap();
            assert_eq!(archive.generation(), 1, "byte {position}");
            assert_eq!(archive.committed_len(), first_end as u64);
        }
    }
}

#[test]
fn the_scan_finds_the_footer_across_chunk_boundaries() {
    let mut built = Built::plain();
    two_commits(&mut built);
    let committed = built.len();
    for garbage in 65_500..65_580 {
        let mut bytes = built.bytes().to_vec();
        bytes.extend(std::iter::repeat_n(0xAB, garbage));
        let archive = open_plain(bytes).unwrap();
        assert_eq!(archive.generation(), 2, "garbage {garbage}");
        assert_eq!(archive.committed_len(), committed as u64);
    }
}

#[test]
fn a_damaged_only_index_is_corruption_not_a_wrong_password() {
    for (built, creds) in [
        (Built::plain(), Creds::None),
        (Built::encrypted(), Creds::Password(PASSWORD)),
    ] {
        let mut bytes = built.bytes().to_vec();
        let footer = Footer::parse(
            bytes[bytes.len() - FOOTER_LEN..].try_into().unwrap(),
            bytes.len() as u64,
        )
        .unwrap();
        bytes[footer.index_offset as usize + 40] ^= 0x01;
        assert!(matches!(
            Archive::open_io(MemIo(bytes), creds),
            Err(Error::Deserialize(_))
        ));
    }
}

#[test]
fn a_damaged_newest_index_opens_the_older_generation() {
    let mut built = Built::encrypted();
    let first_end = two_commits(&mut built);
    let mut bytes = built.bytes().to_vec();
    bytes[built.index_offset() as usize + 40] ^= 0x01;
    let archive = open_encrypted(bytes).unwrap();
    assert_eq!(archive.generation(), 1);
    assert_eq!(archive.committed_len(), first_end as u64);
}

#[test]
fn a_swapped_or_damaged_entrsecond_frame_is_secret_never_a_wrong_payload() {
    let mut built = Built::encrypted();
    built
        .put("doc/x", b"xxxx", Codec::Raw)
        .put("doc/y", b"yyyy", Codec::Raw)
        .commit();
    let mut archive = open_encrypted(built.bytes().to_vec()).unwrap();
    let first = archive.index.entries["doc/x"].clone();
    let second = archive.index.entries["doc/y"].clone();
    for position in (0..first.len as usize).step_by(7) {
        let mut damaged = built.bytes().to_vec();
        damaged[first.offset as usize + position] ^= 0x01;
        archive.io = MemIo(damaged);
        assert!(
            matches!(archive.get("doc/x"), Err(Error::Secret)),
            "{position}"
        );
    }
    let mut swapped = built.bytes().to_vec();
    let (first_range, second_range) = (
        first.offset as usize..(first.offset + u64::from(first.len)) as usize,
        second.offset as usize..(second.offset + u64::from(second.len)) as usize,
    );
    let (first_frame, second_frame) = (
        swapped[first_range.clone()].to_vec(),
        swapped[second_range.clone()].to_vec(),
    );
    swapped[first_range].copy_from_slice(&second_frame);
    swapped[second_range].copy_from_slice(&first_frame);
    archive.io = MemIo(swapped);
    assert!(matches!(archive.get("doc/x"), Err(Error::Secret)));
    assert!(matches!(archive.get("doc/y"), Err(Error::Secret)));
}

#[test]
fn files_of_other_versions_or_too_short_are_unsupported() {
    let built = Built::plain();
    for version in [1u8, 2] {
        let mut bytes = built.bytes().to_vec();
        bytes[8] = version;
        assert!(
            matches!(open_plain(bytes), Err(Error::Unsupported)),
            "v{version}"
        );
    }
    assert!(matches!(open_plain(vec![0; 10]), Err(Error::Unsupported)));
    assert!(matches!(open_plain(Vec::new()), Err(Error::Unsupported)));
    let truncated = built.bytes()[..100].to_vec();
    assert!(open_plain(truncated).is_err());
}

#[test]
fn a_truncated_slot_region_is_secret() {
    let built = Built::encrypted();
    assert!(matches!(
        open_encrypted(built.bytes()[..5000].to_vec()),
        Err(Error::Secret)
    ));
}

struct NoBigReads(MemIo);

impl ArchiveIo for NoBigReads {
    fn file_len(&self) -> std::io::Result<u64> {
        self.0.file_len()
    }
    fn read_at(&self, buf: &mut [u8], offset: u64) -> std::io::Result<()> {
        assert!(buf.len() <= 1 << 20, "a {} byte read", buf.len());
        self.0.read_at(buf, offset)
    }
    fn write_at(&mut self, buf: &[u8], offset: u64) -> std::io::Result<()> {
        self.0.write_at(buf, offset)
    }
    fn set_len(&mut self, len: u64) -> std::io::Result<()> {
        self.0.set_len(len)
    }
    fn sync(&mut self) -> std::io::Result<()> {
        self.0.sync()
    }
}

#[test]
fn a_hostile_frame_length_is_refused_before_any_allocation() {
    let mut bytes = vec![0u8; 300];
    bytes[200..204].copy_from_slice(&u32::MAX.to_le_bytes());
    let io = NoBigReads(MemIo(bytes));
    for (len, limit) in [
        (u32::MAX, u64::MAX),
        (64 * 1024 * 1024 + 5, u64::MAX),
        (100, 250),
        (3, 300),
        (50, 300),
    ] {
        assert!(
            matches!(read_frame(&io, 200, len, limit), Err(Error::Secret)),
            "{len}"
        );
    }
}

#[test]
fn a_forged_footer_pointing_at_a_huge_index_never_reads_it() {
    let built = Built::plain();
    let mut bytes = built.bytes().to_vec();
    for generation in 5..80 {
        let forged = Footer {
            index_offset: 128,
            index_len: u32::MAX,
            generation,
        };
        bytes.extend_from_slice(&forged.bytes());
    }
    let archive = Archive::open_io(NoBigReads(MemIo(bytes)), Creds::None).unwrap();
    assert_eq!(archive.generation(), 0);
}

#[test]
fn a_flood_of_forged_footers_ends_in_corruption_not_a_long_scan() {
    let built = Built::plain();
    let frame_len = built.len() - 128 - FOOTER_LEN;
    let mut bytes = built.bytes().to_vec();
    let forged = Footer {
        index_offset: 128,
        index_len: frame_len as u32,
        generation: 99,
    };
    for _ in 0..200 {
        bytes.extend_from_slice(&forged.bytes());
    }
    assert!(matches!(open_plain(bytes), Err(Error::Deserialize(_))));
}

#[test]
fn a_create_that_fails_before_the_rename_leaves_no_vault_and_no_temp_file() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v.wallet");
    let result = Archive::create_replacing(&path, Creds::None, cheap_kdf(), 0, |tmp, _| {
        assert!(tmp.exists());
        Err(Error::Io("killed before the rename".into()))
    });
    assert!(result.is_err());
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    assert!(matches!(
        Archive::open(&path, Creds::None, OpenMode::ReadOnly),
        Err(Error::NotFound(_))
    ));
}
