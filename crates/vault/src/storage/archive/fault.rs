//! Test utility: an in-memory archive file and a wrapper that fails, kills or
//! tears the n-th mutating operation (write, truncate, fsync). The crash tests
//! of `create`, `commit` and `compact` run an operation once per fault point,
//! take the bytes left behind with [`FaultIo::into_inner`] and reopen them.

use std::io;

use super::io::ArchiveIo;

/// A file held in memory; a write past the end zero-fills the gap.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MemIo(pub Vec<u8>);

impl ArchiveIo for MemIo {
    fn file_len(&self) -> io::Result<u64> {
        Ok(self.0.len() as u64)
    }

    fn read_at(&self, buf: &mut [u8], offset: u64) -> io::Result<()> {
        let start = usize::try_from(offset).map_err(|_| io::ErrorKind::UnexpectedEof)?;
        let end = start
            .checked_add(buf.len())
            .filter(|end| *end <= self.0.len())
            .ok_or(io::ErrorKind::UnexpectedEof)?;
        buf.copy_from_slice(&self.0[start..end]);
        Ok(())
    }

    fn write_at(&mut self, buf: &[u8], offset: u64) -> io::Result<()> {
        let start = usize::try_from(offset).map_err(|_| io::ErrorKind::InvalidInput)?;
        let end = start + buf.len();
        if self.0.len() < end {
            self.0.resize(end, 0);
        }
        self.0[start..end].copy_from_slice(buf);
        Ok(())
    }

    fn set_len(&mut self, len: u64) -> io::Result<()> {
        self.0.resize(
            usize::try_from(len).map_err(|_| io::ErrorKind::InvalidInput)?,
            0,
        );
        Ok(())
    }

    fn sync(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// What happens at the faulty operation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FaultKind {
    /// The operation returns an error and does nothing; later ones work.
    Fail,
    /// The operation and every later one (reads too) fail: the process died.
    Kill,
    /// A write puts down its first `n` bytes, then the process dies; any other
    /// operation behaves like `Kill`.
    Torn(usize),
}

/// The `at`-th (0-based) mutating operation misbehaves as `kind` says.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Fault {
    pub at: usize,
    pub kind: FaultKind,
}

/// One mutating operation that reached the file layer, in order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IoOp {
    Write { offset: u64, len: usize },
    SetLen(u64),
    Sync,
}

/// `Fail` and `Kill` at every one of `ops` operations.
pub fn fault_points(ops: usize) -> impl Iterator<Item = Fault> {
    (0..ops).flat_map(|at| {
        [FaultKind::Fail, FaultKind::Kill]
            .into_iter()
            .map(move |kind| Fault { at, kind })
    })
}

#[derive(Debug)]
pub struct FaultIo<I> {
    inner: I,
    fault: Option<Fault>,
    log: Vec<IoOp>,
    dead: bool,
    refusing: Option<io::ErrorKind>,
    refusing_cut: Option<io::ErrorKind>,
}

impl<I: ArchiveIo> FaultIo<I> {
    /// Without a fault it only records the operations (a dry run counts them).
    pub fn new(inner: I, fault: Option<Fault>) -> Self {
        Self {
            inner,
            fault,
            log: Vec::new(),
            dead: false,
            refusing: None,
            refusing_cut: None,
        }
    }

    /// A file that cannot grow in place or shrink (a Flatpak portal file may
    /// be one): a write past the end and every `set_len` fail with `kind`
    /// (`Unsupported` for ENOSYS/EOPNOTSUPP, `PermissionDenied` for EPERM).
    pub fn refusing_in_place(mut self, kind: io::ErrorKind) -> Self {
        self.refusing = Some(kind);
        self
    }

    /// A file that grows but cannot be cut back: only `set_len` fails, with `kind`.
    pub fn refusing_cut(mut self, kind: io::ErrorKind) -> Self {
        self.refusing_cut = Some(kind);
        self
    }

    pub fn log(&self) -> &[IoOp] {
        &self.log
    }

    /// What is on "disk" now.
    pub fn into_inner(self) -> I {
        self.inner
    }

    fn injected() -> io::Error {
        io::Error::other("injected fault")
    }

    /// Records `op`; `Some(kind)` when this is the faulty one.
    fn step(&mut self, op: IoOp) -> io::Result<Option<FaultKind>> {
        if self.dead {
            return Err(Self::injected());
        }
        let index = self.log.len();
        self.log.push(op);
        let hit = self.fault.filter(|fault| fault.at == index);
        match hit.map(|fault| fault.kind) {
            Some(FaultKind::Fail) => Err(Self::injected()),
            Some(kind @ (FaultKind::Kill | FaultKind::Torn(_))) => {
                self.dead = true;
                Ok(Some(kind))
            }
            None => Ok(None),
        }
    }
}

impl<I: ArchiveIo> ArchiveIo for FaultIo<I> {
    fn file_len(&self) -> io::Result<u64> {
        if self.dead {
            return Err(Self::injected());
        }
        self.inner.file_len()
    }

    fn read_at(&self, buf: &mut [u8], offset: u64) -> io::Result<()> {
        if self.dead {
            return Err(Self::injected());
        }
        self.inner.read_at(buf, offset)
    }

    fn write_at(&mut self, buf: &[u8], offset: u64) -> io::Result<()> {
        if let Some(kind) = self.refusing
            && offset + buf.len() as u64 > self.inner.file_len()?
        {
            return Err(kind.into());
        }
        match self.step(IoOp::Write {
            offset,
            len: buf.len(),
        })? {
            None => self.inner.write_at(buf, offset),
            Some(FaultKind::Torn(keep)) => {
                self.inner.write_at(&buf[..keep.min(buf.len())], offset)?;
                Err(Self::injected())
            }
            Some(_) => Err(Self::injected()),
        }
    }

    fn set_len(&mut self, len: u64) -> io::Result<()> {
        if let Some(kind) = self.refusing.or(self.refusing_cut) {
            return Err(kind.into());
        }
        match self.step(IoOp::SetLen(len))? {
            None => self.inner.set_len(len),
            Some(_) => Err(Self::injected()),
        }
    }

    fn sync(&mut self) -> io::Result<()> {
        match self.step(IoOp::Sync)? {
            None => self.inner.sync(),
            Some(_) => Err(Self::injected()),
        }
    }
}

/// A file that silently drops its n-th write (a lying disk).
pub struct LossyIo {
    file: std::fs::File,
    lost_write: usize,
    writes: usize,
}

impl LossyIo {
    pub fn new(file: std::fs::File, lost_write: usize) -> Self {
        Self {
            file,
            lost_write,
            writes: 0,
        }
    }
}

impl ArchiveIo for LossyIo {
    fn file_len(&self) -> std::io::Result<u64> {
        ArchiveIo::file_len(&self.file)
    }
    fn read_at(&self, buf: &mut [u8], offset: u64) -> std::io::Result<()> {
        ArchiveIo::read_at(&self.file, buf, offset)
    }
    fn write_at(&mut self, buf: &[u8], offset: u64) -> std::io::Result<()> {
        self.writes += 1;
        if self.writes - 1 == self.lost_write {
            return Ok(());
        }
        ArchiveIo::write_at(&mut self.file, buf, offset)
    }
    fn set_len(&mut self, len: u64) -> std::io::Result<()> {
        ArchiveIo::set_len(&mut self.file, len)
    }
    fn sync(&mut self) -> std::io::Result<()> {
        ArchiveIo::sync(&mut self.file)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(io: &mut impl ArchiveIo) -> io::Result<()> {
        io.write_at(b"aaaa", 0)?;
        io.sync()?;
        io.write_at(b"bbbb", 4)?;
        io.set_len(6)?;
        io.sync()
    }

    fn bytes_after(fault: Option<Fault>) -> (Vec<u8>, bool, usize) {
        let mut io = FaultIo::new(MemIo::default(), fault);
        let failed = run(&mut io).is_err();
        let ops = io.log().len();
        (io.into_inner().0, failed, ops)
    }

    #[test]
    fn a_dry_run_records_every_mutating_operation() {
        let mut io = FaultIo::new(MemIo::default(), None);
        run(&mut io).unwrap();
        assert_eq!(
            io.log(),
            [
                IoOp::Write { offset: 0, len: 4 },
                IoOp::Sync,
                IoOp::Write { offset: 4, len: 4 },
                IoOp::SetLen(6),
                IoOp::Sync,
            ]
        );
        assert_eq!(io.into_inner().0, b"aaaabb");
    }

    #[test]
    fn a_failed_write_changes_nothing_and_later_operations_work() {
        let mut io = FaultIo::new(
            MemIo::default(),
            Some(Fault {
                at: 0,
                kind: FaultKind::Fail,
            }),
        );
        assert!(io.write_at(b"aaaa", 0).is_err());
        io.write_at(b"bb", 0).unwrap();
        assert_eq!(io.into_inner().0, b"bb");
    }

    #[test]
    fn a_kill_stops_everything_after_it_including_reads() {
        let fault = Fault {
            at: 2,
            kind: FaultKind::Kill,
        };
        let (bytes, failed, ops) = bytes_after(Some(fault));
        assert!(failed);
        assert_eq!((bytes.as_slice(), ops), (b"aaaa".as_slice(), 3));
        let mut io = FaultIo::new(MemIo(b"xy".to_vec()), Some(fault));
        io.write_at(b"z", 0).unwrap();
        io.sync().unwrap();
        assert!(io.write_at(b"q", 0).is_err());
        assert!(io.sync().is_err());
        assert!(io.file_len().is_err());
        assert!(io.read_at(&mut [0u8; 1], 0).is_err());
        assert_eq!(io.into_inner().0, b"zy");
    }

    #[test]
    fn a_failed_fsync_or_truncate_is_a_fault_point_like_a_write() {
        for (at, kind, written) in [
            (1, FaultKind::Fail, 4),
            (3, FaultKind::Kill, 8),
            (4, FaultKind::Kill, 6),
        ] {
            let (bytes, failed, _) = bytes_after(Some(Fault { at, kind }));
            assert!(failed, "{at}");
            assert_eq!(bytes.len(), written, "{at}");
        }
    }

    #[test]
    fn a_torn_write_keeps_a_prefix_and_then_the_process_is_dead() {
        for keep in [0, 1, 3, 4, 9] {
            let (bytes, failed, ops) = bytes_after(Some(Fault {
                at: 2,
                kind: FaultKind::Torn(keep),
            }));
            assert!(failed);
            assert_eq!(ops, 3);
            let mut expected = b"aaaa".to_vec();
            expected.extend(&b"bbbb"[..keep.min(4)]);
            assert_eq!(bytes, expected, "keep {keep}");
        }
    }

    #[test]
    fn a_torn_fault_on_a_sync_acts_as_a_kill() {
        let (bytes, failed, _) = bytes_after(Some(Fault {
            at: 1,
            kind: FaultKind::Torn(2),
        }));
        assert!((failed, bytes.as_slice()) == (true, b"aaaa".as_slice()));
    }

    #[test]
    fn fault_points_cover_every_operation_with_fail_and_kill() {
        let (_, _, total) = bytes_after(None);
        let points: Vec<Fault> = fault_points(total).collect();
        assert_eq!(points.len(), 2 * total);
        for point in points {
            let (_, failed, _) = bytes_after(Some(point));
            assert!(failed, "{point:?}");
        }
    }

    #[test]
    fn mem_io_reads_writes_and_zero_fills_like_a_file() {
        let mut mem = MemIo::default();
        mem.write_at(b"ab", 3).unwrap();
        assert_eq!(mem.0, [0, 0, 0, b'a', b'b']);
        let mut buf = [0u8; 3];
        mem.read_at(&mut buf, 2).unwrap();
        assert_eq!(buf, [0, b'a', b'b']);
        assert_eq!(
            mem.read_at(&mut buf, 3).unwrap_err().kind(),
            io::ErrorKind::UnexpectedEof
        );
        mem.set_len(1).unwrap();
        assert_eq!(mem.file_len().unwrap(), 1);
    }
}
