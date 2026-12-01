//! Compaction (D7): the live frames, copied byte for byte (so their `seq` and
//! AAD stay valid), go into a temp file next to the vault with the same header
//! and slots, the lease block as it is now, and an INDEX of the next
//! generation. The temp file is read back and checked before it replaces the
//! vault; then the archive reopens the new file. Leftover temp files of a
//! killed compaction are swept by the next write-mode open.

use std::fs::{File, OpenOptions};
use std::path::Path;

use super::file_id::FileId;
use super::io::ArchiveIo;
use super::locate::{locate_index, read_frame};
use super::stage::{Sealed, live_bytes};
use super::{Archive, COMPACT_TAG, image::commit_tail};
use crate::vault_io::local::{replace_with, tagged_tmp_path};
use kopek_base::{Error, Result};
use kopek_crypto::archive::{EntryInfo, HEADER_LEN, Index, SLOTS_OFFSET};

/// A compacted archive as written: its INDEX, where that sits, the length.
struct Compacted {
    index: Index,
    index_offset: u64,
    len: u64,
}

impl Archive<File> {
    /// Rewrites the file without its garbage. Staged changes stay staged.
    pub fn compact(&mut self) -> Result<()> {
        self.compact_with(|file| file)
    }

    /// [`Archive::compact`] writing the temp file through `wrap` (the crash
    /// tests put a fault-injecting file there).
    pub(super) fn compact_with<D: ArchiveIo>(
        &mut self,
        wrap: impl FnOnce(File) -> D,
    ) -> Result<()> {
        self.compact_reopening(wrap, |tmp| {
            OpenOptions::new().read(true).write(true).open(tmp)
        })
    }

    /// [`Archive::compact_with`] also taking how the verified copy is opened
    /// for the archive to keep: that happens before the rename, so a failure
    /// leaves the vault and the archive as they were, and the handle is the
    /// very file the rename puts at `path`.
    pub(super) fn compact_reopening<D: ArchiveIo>(
        &mut self,
        wrap: impl FnOnce(File) -> D,
        reopen: impl FnOnce(&Path) -> std::io::Result<File>,
    ) -> Result<()> {
        self.require_write_mode()?;
        self.rewrite_file(self.index.clone(), &mut [], wrap, reopen)
    }

    /// Replaces the vault by a rewritten copy: `base`'s entries (frames copied
    /// from the vault) plus `sealed` ones (placed after them), under the next
    /// generation. The mechanism of compaction and of a `Rewrite` commit.
    pub(super) fn rewrite_file<D: ArchiveIo>(
        &mut self,
        base: Index,
        sealed: &mut [Sealed],
        wrap: impl FnOnce(File) -> D,
        reopen: impl FnOnce(&Path) -> std::io::Result<File>,
    ) -> Result<()> {
        let path = self
            .path
            .clone()
            .ok_or_else(|| Error::InvalidInput("archive has no path".into()))?;
        let tmp = tagged_tmp_path(&path, COMPACT_TAG);
        let generation = self.next_generation()?;
        self.burn_numbers(base.next_seq, generation)?;
        let (compacted, file) = self
            .write_verified_copy(&tmp, generation, &base, sealed, wrap)
            .and_then(|(done, written)| {
                let file = reopen(&tmp)?;
                check_is_written(&file, &tmp, written)?;
                replace_with(&tmp, &path)?;
                Ok((done, file))
            })
            .inspect_err(|_| {
                let _ = std::fs::remove_file(&tmp);
            })?;
        self.io = file;
        self.generation_floor = generation + 1;
        self.index = compacted.index;
        self.index_offset = compacted.index_offset;
        self.committed_len = compacted.len;
        Ok(())
    }

    /// The compacted archive in `tmp`, verified; its INDEX and length, and the
    /// identity of the file that was written.
    fn write_verified_copy<D: ArchiveIo>(
        &self,
        tmp: &Path,
        generation: u64,
        base: &Index,
        sealed: &mut [Sealed],
        wrap: impl FnOnce(File) -> D,
    ) -> Result<(Compacted, FileId)> {
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create_new(true)
            .open(tmp)?;
        let written = FileId::of_handle(&file)?;
        let mut dest = wrap(file);
        let compacted = self.write_compacted(&mut dest, generation, base, sealed)?;
        dest.sync()?;
        drop(dest);
        self.verify_copy(tmp, &compacted)?;
        Ok((compacted, written))
    }

    /// Everything a reader needs of `tmp` is there: the INDEX is the one
    /// written, nothing follows it, every entry frame opens.
    fn verify_copy(&self, tmp: &Path, compacted: &Compacted) -> Result<()> {
        let (expected, len) = (&compacted.index, compacted.len);
        let copy = File::open(tmp)?;
        let broken = || Error::Io(format!("{} does not verify", tmp.display()));
        if copy.file_len()? != len {
            return Err(broken());
        }
        self.verify_head(&copy, broken)?;
        let located = locate_index(&copy, &self.header_bytes, &self.sealing, self.frames_start)?;
        if located.index != *expected || located.committed_len != len {
            return Err(broken());
        }
        for (id, info) in &expected.entries {
            self.for_each_part(&copy, id, info, len, |_| Ok(()))?;
        }
        Ok(())
    }

    /// The copy's header and slot region are the vault's own (the lease block
    /// between them is the writer's, which may have moved on since).
    fn verify_head(&self, copy: &File, broken: impl Fn() -> Error) -> Result<()> {
        let read = |io: &dyn Fn(&mut [u8], u64) -> std::io::Result<()>, from: u64, to: u64| {
            let mut bytes = vec![0u8; (to - from) as usize];
            io(&mut bytes, from).map(|()| bytes)
        };
        let (header_end, slots_start) = (HEADER_LEN as u64, SLOTS_OFFSET);
        for (from, to) in [(0, header_end), (slots_start, self.frames_start)] {
            let ours = read(&|buf, at| self.io.read_at(buf, at), from, to)?;
            let theirs = read(&|buf, at| copy.read_at(buf, at), from, to)?;
            if ours != theirs {
                return Err(broken());
            }
        }
        Ok(())
    }

    /// Writes header, lease block, slots, live frames and the next INDEX to
    /// `dest`.
    fn write_compacted<D: ArchiveIo>(
        &self,
        dest: &mut D,
        generation: u64,
        base: &Index,
        sealed: &mut [Sealed],
    ) -> Result<Compacted> {
        let mut head = vec![0u8; usize::try_from(self.frames_start).map_err(|_| Error::Secret)?];
        self.io.read_at(&mut head, 0)?;
        dest.write_at(&head, 0)?;
        let mut cursor = self.frames_start;
        let mut index = base.clone();
        let mut order: Vec<&String> = base.entries.keys().collect();
        order.sort_by_key(|id| first_offset(&base.entries[*id]));
        for id in order {
            let entry = self.copy_entry(dest, &base.entries[id], &mut cursor)?;
            index.entries.insert(id.clone(), entry);
        }
        for entry in sealed.iter_mut() {
            entry.place(&mut cursor);
            for (offset, frame) in entry.placed() {
                dest.write_at(frame, offset)?;
            }
            index.entries.insert(entry.id.clone(), entry.info.clone());
        }
        index.prev_index = 0;
        index.generation = generation;
        index.live_bytes = live_bytes(&index);
        index.garbage_bytes = 0;
        let tail = commit_tail(&self.header_bytes, &self.sealing, &index, cursor)?;
        dest.write_at(&tail, cursor)?;
        Ok(Compacted {
            index,
            index_offset: cursor,
            len: cursor + tail.len() as u64,
        })
    }

    /// The frames of `entry` appended at `cursor`; the entry with new offsets.
    fn copy_entry<D: ArchiveIo>(
        &self,
        dest: &mut D,
        entry: &EntryInfo,
        cursor: &mut u64,
    ) -> Result<EntryInfo> {
        let mut moved = entry.clone();
        if entry.parts.is_empty() {
            moved.offset = self.copy_frame(dest, entry.offset, entry.len, cursor)?;
        }
        for (part, new_part) in entry.parts.iter().zip(&mut moved.parts) {
            new_part.offset = self.copy_frame(dest, part.offset, part.len, cursor)?;
        }
        Ok(moved)
    }

    fn copy_frame<D: ArchiveIo>(
        &self,
        dest: &mut D,
        offset: u64,
        len: u32,
        cursor: &mut u64,
    ) -> Result<u64> {
        let frame = read_frame(&self.io, offset, len, self.committed_len)?;
        let at = *cursor;
        dest.write_at(&frame, at)?;
        *cursor += frame.len() as u64;
        Ok(at)
    }
}

/// The handle the archive will keep and the path about to be renamed over the
/// vault are both the file that was written and verified.
fn check_is_written(handle: &File, tmp: &Path, written: FileId) -> Result<()> {
    if FileId::of_handle(handle)? == written && FileId::of_path(tmp)? == written {
        Ok(())
    } else {
        Err(Error::Io(format!(
            "{} is not the file that was written",
            tmp.display()
        )))
    }
}

/// Where an entry's first frame is.
fn first_offset(entry: &EntryInfo) -> u64 {
    entry.parts.first().map_or(entry.offset, |part| part.offset)
}
