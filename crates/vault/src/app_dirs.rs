//! Moving the app's own directories when its identifier changes (TradeApp →
//! Multi Wallet Tracker → Kopek): settings, the default vault and the webview data
//! follow the user instead of staying behind under the old name.

use std::io;
use std::path::{Path, PathBuf};

/// What `move_legacy_dir` did.
#[derive(Debug, PartialEq, Eq)]
pub enum LegacyMove {
    /// The old directory is now the new one.
    Moved,
    /// There was no old directory (or it is the new one).
    NothingToMove,
    /// The new directory already holds data: it wins, the old one is left untouched.
    KeptNew,
}

/// Move `old` to `new` unless there is nothing to move or `new` already holds
/// something (then the new place wins and `old` is left alone).
pub fn move_legacy_dir(old: &Path, new: &Path) -> io::Result<LegacyMove> {
    if old == new || !old.is_dir() {
        return Ok(LegacyMove::NothingToMove);
    }
    if new.exists() {
        if !is_empty_dir(new)? {
            return Ok(LegacyMove::KeptNew);
        }
        std::fs::remove_dir(new)?;
    }
    if let Some(parent) = new.parent() {
        std::fs::create_dir_all(parent)?;
    }
    // Same parent directory almost always, so a rename; a copy covers the rest.
    if std::fs::rename(old, new).is_err() {
        copy_then_swap(old, new)?;
    }
    Ok(LegacyMove::Moved)
}

/// The first of `olds` (newest name first) that exists moves to `new`; the others stay.
/// Returns the directory that was considered and what happened to it.
pub fn adopt_legacy_dirs(
    olds: &[PathBuf],
    new: &Path,
) -> io::Result<(Option<PathBuf>, LegacyMove)> {
    for old in olds {
        match move_legacy_dir(old, new)? {
            LegacyMove::NothingToMove => {}
            outcome => return Ok((Some(old.clone()), outcome)),
        }
    }
    Ok((None, LegacyMove::NothingToMove))
}

/// Copy `old` next to `new` and rename the copy into place, so a failure half way
/// never leaves a partial `new` (which the next start would take for real data).
/// `old` is removed only after `new` is complete.
fn copy_then_swap(old: &Path, new: &Path) -> io::Result<()> {
    let mut staging = new.as_os_str().to_owned();
    staging.push(".migrating");
    let staging = PathBuf::from(staging);
    if staging.exists() {
        std::fs::remove_dir_all(&staging)?;
    }
    if let Err(err) = copy_dir(old, &staging) {
        std::fs::remove_dir_all(&staging).ok();
        return Err(err);
    }
    std::fs::rename(&staging, new)?;
    if let Err(err) = std::fs::remove_dir_all(old) {
        eprintln!("moved {} but could not remove it: {err}", old.display());
    }
    Ok(())
}

/// `path` with a moved directory's prefix replaced, if it lay under one.
pub fn rebase_path(path: &str, moves: &[(PathBuf, PathBuf)]) -> Option<String> {
    let path = Path::new(path);
    moves.iter().find_map(|(old, new)| {
        path.strip_prefix(old)
            .ok()
            .map(|rest| new.join(rest).to_string_lossy().into_owned())
    })
}

fn is_empty_dir(dir: &Path) -> io::Result<bool> {
    Ok(dir.is_dir() && std::fs::read_dir(dir)?.next().is_none())
}

fn copy_dir(from: &Path, to: &Path) -> io::Result<()> {
    std::fs::create_dir_all(to)?;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else {
            std::fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moves_the_old_directory_with_its_contents() {
        let root = tempfile::tempdir().unwrap();
        let old = root.path().join("dev.tradeapp.desktop");
        let new = root.path().join("dev.kopek.desktop");
        std::fs::create_dir_all(old.join("nested")).unwrap();
        std::fs::write(old.join("vault.wallet"), b"sealed").unwrap();
        std::fs::write(old.join("nested/settings.json"), b"{}").unwrap();

        assert_eq!(move_legacy_dir(&old, &new).unwrap(), LegacyMove::Moved);
        assert!(!old.exists());
        assert_eq!(std::fs::read(new.join("vault.wallet")).unwrap(), b"sealed");
        assert!(new.join("nested/settings.json").exists());
    }

    #[test]
    fn an_empty_new_directory_does_not_block_the_move() {
        let root = tempfile::tempdir().unwrap();
        let old = root.path().join("old");
        let new = root.path().join("new");
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("file"), b"x").unwrap();
        std::fs::create_dir_all(&new).unwrap();

        assert_eq!(move_legacy_dir(&old, &new).unwrap(), LegacyMove::Moved);
        assert!(new.join("file").exists());
    }

    #[test]
    fn existing_new_data_is_never_overwritten() {
        let root = tempfile::tempdir().unwrap();
        let old = root.path().join("old");
        let new = root.path().join("new");
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("vault.wallet"), b"old").unwrap();
        std::fs::create_dir_all(&new).unwrap();
        std::fs::write(new.join("vault.wallet"), b"new").unwrap();

        assert_eq!(move_legacy_dir(&old, &new).unwrap(), LegacyMove::KeptNew);
        assert_eq!(std::fs::read(new.join("vault.wallet")).unwrap(), b"new");
        assert_eq!(std::fs::read(old.join("vault.wallet")).unwrap(), b"old");
    }

    #[test]
    fn nothing_to_move_is_not_an_error() {
        let root = tempfile::tempdir().unwrap();
        let moved =
            move_legacy_dir(&root.path().join("missing"), &root.path().join("new")).unwrap();
        assert_eq!(moved, LegacyMove::NothingToMove);
        assert!(!root.path().join("new").exists());
    }

    #[test]
    fn paths_under_a_moved_directory_are_rebased() {
        let moves = vec![(
            PathBuf::from("/home/user/.local/share/dev.tradeapp.desktop"),
            PathBuf::from("/home/user/.local/share/dev.kopek.desktop"),
        )];
        assert_eq!(
            rebase_path(
                "/home/user/.local/share/dev.tradeapp.desktop/vault.wallet",
                &moves
            )
            .as_deref(),
            Some("/home/user/.local/share/dev.kopek.desktop/vault.wallet"),
        );
        assert_eq!(rebase_path("/home/user/Documents/my.wallet", &moves), None);
        // A sibling whose name only starts the same is not inside the moved dir.
        assert_eq!(
            rebase_path("/home/user/.local/share/dev.tradeapp.desktop2/a", &moves),
            None
        );
    }

    fn dir_with(root: &Path, name: &str, file: &str, bytes: &[u8]) -> PathBuf {
        let dir = root.join(name);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(file), bytes).unwrap();
        dir
    }

    #[test]
    fn the_newest_old_name_wins_and_the_older_one_stays() {
        let root = tempfile::tempdir().unwrap();
        let newer = dir_with(root.path(), "dev.mwt.desktop", "vault.wallet", b"mwt");
        let older = dir_with(
            root.path(),
            "dev.tradeapp.desktop",
            "vault.wallet",
            b"trade",
        );
        let new = root.path().join("kopek");

        let (from, outcome) = adopt_legacy_dirs(&[newer.clone(), older.clone()], &new).unwrap();
        assert_eq!((from, outcome), (Some(newer.clone()), LegacyMove::Moved));
        assert_eq!(std::fs::read(new.join("vault.wallet")).unwrap(), b"mwt");
        assert!(!newer.exists());
        assert!(older.exists());
    }

    #[test]
    fn an_older_name_is_used_when_the_newer_one_is_absent() {
        let root = tempfile::tempdir().unwrap();
        let older = dir_with(
            root.path(),
            "dev.tradeapp.desktop",
            "vault.wallet",
            b"trade",
        );
        let new = root.path().join("kopek");

        let (from, outcome) =
            adopt_legacy_dirs(&[root.path().join("dev.mwt.desktop"), older.clone()], &new).unwrap();
        assert_eq!((from, outcome), (Some(older), LegacyMove::Moved));
        assert!(new.join("vault.wallet").exists());
    }

    #[test]
    fn existing_new_data_keeps_every_old_directory() {
        let root = tempfile::tempdir().unwrap();
        let old = dir_with(root.path(), "mwt", "vault.wallet", b"old");
        let new = dir_with(root.path(), "kopek", "vault.wallet", b"new");

        let (from, outcome) = adopt_legacy_dirs(std::slice::from_ref(&old), &new).unwrap();
        assert_eq!((from, outcome), (Some(old.clone()), LegacyMove::KeptNew));
        assert_eq!(std::fs::read(new.join("vault.wallet")).unwrap(), b"new");
        assert_eq!(std::fs::read(old.join("vault.wallet")).unwrap(), b"old");
    }

    #[test]
    fn no_old_directory_is_a_no_op() {
        let root = tempfile::tempdir().unwrap();
        let new = root.path().join("kopek");
        let olds = [root.path().join("a"), root.path().join("b")];
        assert_eq!(
            adopt_legacy_dirs(&olds, &new).unwrap(),
            (None, LegacyMove::NothingToMove)
        );
        assert!(!new.exists());
    }

    #[test]
    fn the_copy_fallback_leaves_a_complete_new_and_no_old() {
        let root = tempfile::tempdir().unwrap();
        let old = dir_with(root.path(), "old", "vault.wallet", b"sealed");
        std::fs::create_dir_all(old.join("nested")).unwrap();
        std::fs::write(old.join("nested/settings.json"), b"{}").unwrap();
        let new = root.path().join("new");
        // A leftover of an interrupted earlier copy does not get in the way.
        dir_with(root.path(), "new.migrating", "stale", b"x");

        copy_then_swap(&old, &new).unwrap();
        assert_eq!(std::fs::read(new.join("vault.wallet")).unwrap(), b"sealed");
        assert!(new.join("nested/settings.json").exists());
        assert!(!new.join("stale").exists());
        assert!(!old.exists());
        assert!(!root.path().join("new.migrating").exists());
    }

    #[test]
    fn a_failed_copy_keeps_the_old_directory_and_leaves_no_new_one() {
        let root = tempfile::tempdir().unwrap();
        let old = dir_with(root.path(), "old", "vault.wallet", b"sealed");
        // A dangling symlink cannot be copied as a file.
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(root.path().join("gone"), old.join("broken")).unwrap();
            let new = root.path().join("new");
            assert!(copy_then_swap(&old, &new).is_err());
            assert!(old.join("vault.wallet").exists());
            assert!(!new.exists());
            assert!(!root.path().join("new.migrating").exists());
        }
    }
}
