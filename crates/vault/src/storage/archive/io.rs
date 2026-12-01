//! The file operations an archive needs, as a seam: the real file implements
//! it, and the tests put a fault-injecting wrapper (`fault`) in its place.

use std::fs::File;
use std::io;

use crate::vault_io::lease::claim::{read_at, write_at};
use crate::vault_io::local::sync_tolerant;

/// Positioned I/O on one archive file.
pub trait ArchiveIo {
    fn file_len(&self) -> io::Result<u64>;
    /// Fills `buf` from `offset`; a short file is `UnexpectedEof`.
    fn read_at(&self, buf: &mut [u8], offset: u64) -> io::Result<()>;
    fn write_at(&mut self, buf: &[u8], offset: u64) -> io::Result<()>;
    fn set_len(&mut self, len: u64) -> io::Result<()>;
    /// Forces written bytes out (tolerant of file systems without fsync).
    fn sync(&mut self) -> io::Result<()>;
}

impl ArchiveIo for File {
    fn file_len(&self) -> io::Result<u64> {
        self.metadata().map(|meta| meta.len())
    }

    fn read_at(&self, buf: &mut [u8], offset: u64) -> io::Result<()> {
        read_at(self, buf, offset)
    }

    fn write_at(&mut self, buf: &[u8], offset: u64) -> io::Result<()> {
        write_at(self, buf, offset)
    }

    fn set_len(&mut self, len: u64) -> io::Result<()> {
        File::set_len(self, len)
    }

    fn sync(&mut self) -> io::Result<()> {
        sync_tolerant(self.sync_all())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn a_file_reads_writes_truncates_and_syncs_at_offsets() {
        let mut file = tempfile::tempfile().unwrap();
        file.write_all(b"0123456789").unwrap();
        ArchiveIo::write_at(&mut file, b"ab", 4).unwrap();
        ArchiveIo::sync(&mut file).unwrap();
        let mut buf = [0u8; 4];
        ArchiveIo::read_at(&file, &mut buf, 3).unwrap();
        assert_eq!(&buf, b"3ab6");
        assert_eq!(ArchiveIo::file_len(&file).unwrap(), 10);
        ArchiveIo::set_len(&mut file, 6).unwrap();
        assert_eq!(ArchiveIo::file_len(&file).unwrap(), 6);
        let error = ArchiveIo::read_at(&file, &mut buf, 4).unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::UnexpectedEof);
    }
}
