//! The bytes of a new archive and of one commit tail (INDEX frame + FOOTER).

use rand::Rng;
use zeroize::Zeroizing;

use super::sealing::Sealing;
use crate::vault_io::lease::LeaseBlock;
use kopek_base::{Error, Result};
use kopek_crypto::archive::{
    ArchiveHeader, ArchiveKeys, Codec, Footer, FrameAad, HEADER_LEN, INDEX_ID, Index, KeyClass,
    MAX_INDEX_LEN, SLOTS_OFFSET, seal_password_slots,
};
use kopek_crypto::kdf_profile::KdfParams;
use kopek_crypto::{KEY_LEN, SALT_LEN, derive_key};

/// The lease a fresh archive carries until someone claims it (vault-lock D9).
const FREE_LEASE_SECS: u32 = 120;
/// Copy A and copy B.
const PASSWORD_SLOTS: u8 = 2;

/// A new archive: its bytes and the state they describe.
pub(super) struct NewArchive {
    pub bytes: Vec<u8>,
    pub header: ArchiveHeader,
    pub sealing: Sealing,
    pub index: Index,
    /// Where the frames start (after the slot region).
    pub frames_start: u64,
    /// Where the first INDEX frame sits.
    pub index_offset: u64,
}

/// `password: None` makes a KDF_NONE archive (`kdf` is then unused).
pub(super) fn build(
    password: Option<&[u8]>,
    kdf: KdfParams,
    doc_schema: u32,
) -> Result<NewArchive> {
    let mut file_id = [0u8; 16];
    rand::rng().fill_bytes(&mut file_id);
    let (header, sealing, slots) = match password {
        None => (ArchiveHeader::plain(file_id), Sealing::Plain, Vec::new()),
        Some(password) => {
            let mut salt = [0u8; SALT_LEN];
            rand::rng().fill_bytes(&mut salt);
            let mut dek = Zeroizing::new([0u8; KEY_LEN]);
            rand::rng().fill_bytes(dek.as_mut_slice());
            let header = ArchiveHeader::encrypted(kdf, salt, file_id, PASSWORD_SLOTS);
            let kek = Zeroizing::new(derive_key(password, &salt, &kdf)?);
            let slots = seal_password_slots(&kek, &header, &dek)?;
            (
                header,
                Sealing::Encrypted(ArchiveKeys::from_dek(&dek)?),
                slots,
            )
        }
    };
    let header_bytes = header.bytes();
    let mut bytes = Vec::with_capacity(SLOTS_OFFSET as usize + slots.len());
    bytes.extend_from_slice(&header_bytes);
    bytes.extend_from_slice(&LeaseBlock::free(0, FREE_LEASE_SECS).encode());
    bytes.extend_from_slice(&slots);
    let index = Index {
        doc_schema,
        ..Index::default()
    };
    let frames_start = bytes.len() as u64;
    let tail = commit_tail(&header_bytes, &sealing, &index, frames_start)?;
    bytes.extend_from_slice(&tail);
    Ok(NewArchive {
        bytes,
        header,
        sealing,
        index,
        frames_start,
        index_offset: frames_start,
    })
}

/// The INDEX frame (at `index_offset`) followed by its FOOTER.
pub(super) fn commit_tail(
    header: &[u8; HEADER_LEN],
    sealing: &Sealing,
    index: &Index,
    index_offset: u64,
) -> Result<Vec<u8>> {
    let aad = FrameAad {
        header,
        seq: index.generation,
        id: INDEX_ID,
    };
    let frame = sealing.seal(&KeyClass::Index, &aad, Codec::Raw, &index.encode()?)?;
    if frame.len() > MAX_INDEX_LEN {
        return Err(Error::InvalidInput("index too large".into()));
    }
    let footer = Footer {
        index_offset,
        index_len: u32::try_from(frame.len())
            .map_err(|_| Error::InvalidInput("index too large".into()))?,
        generation: index.generation,
    };
    let mut tail = frame;
    tail.extend_from_slice(&footer.bytes());
    Ok(tail)
}
