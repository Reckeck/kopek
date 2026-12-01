//! A-13: `Debug` prints the shape of an archive, never a key, a password or a
//! payload; a payload read back is zeroed on drop (`Zeroizing`).

use zeroize::Zeroizing;

use super::test_support::{Built, PASSWORD};
use super::*;
use kopek_crypto::archive::Codec;

const MARKER: &[u8] = b"PAYLOAD-MARKER-4711";

fn assert_hides_secrets(debug: &str) {
    for secret in [MARKER, PASSWORD] {
        let text = String::from_utf8_lossy(secret);
        assert!(!debug.contains(text.as_ref()), "{debug} shows {text}");
    }
    let listed = format!("{:?}", MARKER);
    assert!(!debug.contains(&listed), "{debug} lists payload bytes");
}

#[test]
fn debug_of_an_archive_with_staged_payloads_shows_no_secret() {
    for mut built in [Built::plain(), Built::encrypted()] {
        built.put("doc/secret-id", MARKER, Codec::Raw);
        built.commit();
        built.put("doc/secret-id", MARKER, Codec::Zstd);
        let archive = &built.archive;
        for debug in [format!("{archive:?}"), format!("{archive:#?}")] {
            assert_hides_secrets(&debug);
            assert!(debug.contains("Archive"));
        }
        assert_hides_secrets(&format!("{:?}", archive.pending));
        assert_hides_secrets(&format!("{:?}", archive.sealing));
    }
}

#[test]
fn debug_of_the_sealed_staged_entries_shows_no_secret() {
    let mut built = Built::encrypted();
    built.put("doc/secret-id", MARKER, Codec::Raw);
    let mut next = built.archive.index.clone();
    let staged = built.archive.seal_pending(&mut next).unwrap();
    assert_hides_secrets(&format!("{staged:?}"));
    assert_hides_secrets(&format!("{:#?}", staged.sealed));
}

#[test]
fn debug_of_the_credentials_hides_the_password() {
    for debug in [
        format!("{:?}", Creds::Password(PASSWORD)),
        format!("{:#?}", Creds::Password(PASSWORD)),
    ] {
        assert_hides_secrets(&debug);
    }
    assert_eq!(format!("{:?}", Creds::None), "Creds::None");
}

#[test]
fn a_payload_read_back_is_a_zeroizing_buffer() {
    let mut built = Built::encrypted();
    built.put("doc/a", MARKER, Codec::Raw);
    built.commit();
    let payload: Zeroizing<Vec<u8>> = built.archive.get("doc/a").unwrap().unwrap();
    assert_eq!(payload.as_slice(), MARKER);
}
