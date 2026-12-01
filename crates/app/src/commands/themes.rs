//! Custom colour themes kept per device.
//!
//! The store lives in `<app config dir>/themes/`: `index.json` lists the
//! themes, each one's text is `<id>.css`. It is outside the vault, its sync and
//! its backups. Ids are made here (never taken from the user) and every id that
//! reaches the disk is checked against that shape, so no file name can leave
//! the directory. The text is stored as given; the front end validates it and
//! only the validated token map ever reaches the DOM.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::commands::app_settings::config_dir;
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;
use kopek_usecases::ipc_contract::{ThemeEntry, ThemeFetchResult, ThemeFilePicked, ThemeSaveInput};

/// Largest theme text, in bytes.
pub const MAX_THEME_BYTES: u64 = 64 * 1024;
/// Most custom themes on a device.
pub const MAX_THEMES: usize = 50;

const DIR_NAME: &str = "themes";
const INDEX_FILE: &str = "index.json";
const ID_PREFIX: &str = "theme-";

/// One store at a time: list/save/delete rewrite the index.
static STORE_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Default, Serialize, Deserialize)]
struct Index {
    #[serde(default)]
    themes: Vec<ThemeEntry>,
}

/// The theme directory.
pub struct ThemeStore {
    dir: PathBuf,
}

fn new_id() -> String {
    format!("{ID_PREFIX}{}", uuid::Uuid::new_v4().simple())
}

/// Only ids this module makes: the prefix and 32 hex digits.
fn is_generated_id(id: &str) -> bool {
    id.strip_prefix(ID_PREFIX)
        .is_some_and(|rest| rest.len() == 32 && rest.bytes().all(|byte| byte.is_ascii_hexdigit()))
}

/// Read at most `MAX_THEME_BYTES` of a file; a longer one is refused without
/// reading it to the end.
fn read_capped(path: &Path) -> Result<String, String> {
    let file = fs::File::open(path).map_err(|error| format!("cannot open the file: {error}"))?;
    let mut bytes = Vec::new();
    file.take(MAX_THEME_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("cannot read the file: {error}"))?;
    if bytes.len() as u64 > MAX_THEME_BYTES {
        return Err(format!(
            "the theme is larger than {} KiB",
            MAX_THEME_BYTES / 1024
        ));
    }
    String::from_utf8(bytes).map_err(|_| "the theme is not UTF-8 text".to_owned())
}

impl ThemeStore {
    pub fn new(config_dir: &Path) -> Self {
        Self {
            dir: config_dir.join(DIR_NAME),
        }
    }

    fn css_path(&self, id: &str) -> Result<PathBuf, String> {
        if !is_generated_id(id) {
            return Err("unknown theme".to_owned());
        }
        Ok(self.dir.join(format!("{id}.css")))
    }

    fn read_index(&self) -> Index {
        fs::read_to_string(self.dir.join(INDEX_FILE))
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }

    fn write_index(&self, index: &Index) -> Result<(), String> {
        fs::create_dir_all(&self.dir).map_err(|error| error.to_string())?;
        let text = serde_json::to_string_pretty(index).map_err(|error| error.to_string())?;
        write_atomic(&self.dir.join(INDEX_FILE), text.as_bytes())
    }

    /// The themes whose file exists; an entry without one is dropped from the
    /// index (and so are entries with an id this module could not have made).
    pub fn list(&self) -> Result<Vec<ThemeEntry>, String> {
        let mut index = self.read_index();
        let before = index.themes.len();
        index
            .themes
            .retain(|entry| self.css_path(&entry.id).is_ok_and(|path| path.is_file()));
        if index.themes.len() != before {
            self.write_index(&index)?;
        }
        Ok(index.themes)
    }

    pub fn save(&self, input: ThemeSaveInput) -> Result<ThemeEntry, String> {
        if input.text.len() as u64 > MAX_THEME_BYTES {
            return Err(format!(
                "the theme is larger than {} KiB",
                MAX_THEME_BYTES / 1024
            ));
        }
        if !matches!(input.mode.as_str(), "light" | "dark") {
            return Err("the mode must be light or dark".to_owned());
        }
        if !matches!(input.source.as_str(), "file" | "url" | "editor") {
            return Err("the source must be file, url or editor".to_owned());
        }
        let name = input.name.trim();
        if name.is_empty() {
            return Err("the theme needs a name".to_owned());
        }
        let mut index = Index {
            themes: self.list()?,
        };
        if index.themes.len() >= MAX_THEMES {
            return Err(format!("at most {MAX_THEMES} custom themes"));
        }
        let entry = ThemeEntry {
            id: new_id(),
            name: name.to_owned(),
            mode: input.mode,
            source: input.source,
            url: input.url,
            fetched_at: input.fetched_at,
            contrast_warning: input.contrast_warning,
        };
        fs::create_dir_all(&self.dir).map_err(|error| error.to_string())?;
        write_atomic(&self.css_path(&entry.id)?, input.text.as_bytes())?;
        index.themes.push(entry.clone());
        self.write_index(&index)?;
        Ok(entry)
    }

    pub fn read(&self, id: &str) -> Result<String, String> {
        let path = self.css_path(id)?;
        if !self.list()?.iter().any(|entry| entry.id == id) {
            return Err("unknown theme".to_owned());
        }
        read_capped(&path)
    }

    /// Deleting a theme that is already gone is not an error.
    pub fn delete(&self, id: &str) -> Result<(), String> {
        let path = self.css_path(id)?;
        let mut index = self.read_index();
        index.themes.retain(|entry| entry.id != id);
        self.write_index(&index)?;
        match fs::remove_file(path) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.to_string()),
            _ => Ok(()),
        }
    }
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let temp = path.with_extension("tmp");
    fs::write(&temp, bytes).map_err(|error| error.to_string())?;
    fs::rename(&temp, path).map_err(|error| error.to_string())
}

fn store(app: &AppHandle) -> ThemeStore {
    ThemeStore::new(&config_dir(app))
}

fn locked<T>(job: impl FnOnce() -> Result<T, String>) -> Result<T, IpcError> {
    let _guard = STORE_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    job().map_err(IpcError::from)
}

/// The custom themes of this device.
#[tauri::command]
pub async fn theme_list(app: AppHandle) -> Result<Vec<ThemeEntry>, IpcError> {
    locked(|| store(&app).list())
}

/// Store a theme under a new id.
#[tauri::command]
pub async fn theme_save(app: AppHandle, input: ThemeSaveInput) -> Result<ThemeEntry, IpcError> {
    locked(|| store(&app).save(input))
}

/// The CSS text of one theme.
#[tauri::command]
pub async fn theme_read(app: AppHandle, id: String) -> Result<String, IpcError> {
    locked(|| store(&app).read(&id))
}

/// Remove a theme and its file.
#[tauri::command]
pub async fn theme_delete(app: AppHandle, id: String) -> Result<(), IpcError> {
    locked(|| store(&app).delete(&id))
}

/// Open the native dialog and return the `.css` file the user picked (at most
/// 64 KiB); `None` when the dialog is closed. The path never comes from the
/// frontend, so no other file can be read through this command.
#[tauri::command]
pub async fn theme_import_file(app: AppHandle) -> Result<Option<ThemeFilePicked>, IpcError> {
    let picked = crate::platform_fs::pick_text_dialog(&app, "CSS", &["css"], MAX_THEME_BYTES)
        .map_err(IpcError::from)?;
    Ok(picked.map(|(file_name, text)| ThemeFilePicked { file_name, text }))
}

/// A file name for the save dialog: letters, digits, `-`, `_` and spaces only.
fn export_file_name(name: &str) -> String {
    let stem: String = name
        .chars()
        .map(|symbol| {
            if symbol.is_alphanumeric() || matches!(symbol, '-' | '_' | ' ') {
                symbol
            } else {
                '_'
            }
        })
        .collect();
    let stem = stem.trim();
    format!("{}.css", if stem.is_empty() { "theme" } else { stem })
}

/// Save a theme's text through the native save dialog; the path comes only
/// from the dialog. `None` when the user closed it.
#[tauri::command]
pub async fn theme_export_file(
    text: String,
    file_name: String,
    app: AppHandle,
) -> Result<Option<String>, IpcError> {
    if text.len() as u64 > MAX_THEME_BYTES {
        return Err(IpcError::from(format!(
            "the theme is larger than {} KiB",
            MAX_THEME_BYTES / 1024
        )));
    }
    crate::platform_fs::save_bytes_dialog(
        &app,
        &export_file_name(&file_name),
        "CSS",
        &["css"],
        text.as_bytes(),
    )
    .map_err(IpcError::from)
}

/// The text behind an `https://` address, fetched once with no side effects
/// (at most 64 KiB; redirects and private addresses are refused in `kopek-net`).
#[tauri::command]
pub async fn theme_fetch_url(url: String) -> Result<ThemeFetchResult, IpcError> {
    let fetched = kopek_net::fetch_theme_css(&url).await?;
    Ok(ThemeFetchResult {
        text: fetched.text,
        content_type_warning: fetched.content_type_warning,
    })
}

ipc_commands!(themes_commands, THEMES_NAMES, commands::themes: [theme_list, theme_save, theme_read, theme_delete, theme_import_file, theme_export_file, theme_fetch_url]);

#[cfg(test)]
mod tests {
    use super::*;

    fn input(name: &str) -> ThemeSaveInput {
        ThemeSaveInput {
            text: ":root { --background: #fff; }".into(),
            name: name.into(),
            mode: "light".into(),
            source: "file".into(),
            url: None,
            fetched_at: None,
            contrast_warning: false,
        }
    }

    fn store_in(dir: &tempfile::TempDir) -> ThemeStore {
        ThemeStore::new(dir.path())
    }

    #[test]
    fn export_file_names_cannot_carry_a_path() {
        assert_eq!(export_file_name("Mine"), "Mine.css");
        assert_eq!(export_file_name("../../etc/x"), "______etc_x.css");
        assert_eq!(export_file_name("  "), "theme.css");
    }

    #[test]
    fn saves_lists_reads_and_deletes() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(&dir);
        let entry = store.save(input("Sky")).unwrap();
        assert!(is_generated_id(&entry.id));
        assert_eq!(store.list().unwrap(), vec![entry.clone()]);
        assert_eq!(store.read(&entry.id).unwrap(), input("x").text);
        store.delete(&entry.id).unwrap();
        assert!(store.list().unwrap().is_empty());
        assert!(store.read(&entry.id).is_err());
        store.delete(&entry.id).unwrap();
    }

    #[test]
    fn the_fifty_first_save_fails() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(&dir);
        for number in 0..MAX_THEMES {
            store.save(input(&format!("t{number}"))).unwrap();
        }
        assert!(store.save(input("one more")).is_err());
        assert_eq!(store.list().unwrap().len(), MAX_THEMES);
    }

    #[test]
    fn ids_cannot_leave_the_directory() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(&dir);
        let outside = dir.path().join("secret.css");
        fs::write(&outside, "x").unwrap();
        let absolute = outside.with_extension("").to_string_lossy().into_owned();
        for id in [
            "../secret",
            "..",
            "/etc/passwd",
            &absolute,
            "theme-../x",
            "a/b",
            "",
        ] {
            assert!(store.read(id).is_err(), "{id}");
            assert!(store.delete(id).is_err(), "{id}");
        }
        assert!(outside.exists());
    }

    #[test]
    fn an_entry_without_a_file_is_dropped() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(&dir);
        let kept = store.save(input("kept")).unwrap();
        let lost = store.save(input("lost")).unwrap();
        fs::remove_file(store.css_path(&lost.id).unwrap()).unwrap();
        assert_eq!(store.list().unwrap(), vec![kept.clone()]);
        let index = fs::read_to_string(dir.path().join("themes").join(INDEX_FILE)).unwrap();
        assert!(!index.contains(&lost.id));
    }

    #[test]
    fn a_forged_index_id_is_dropped() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(&dir);
        fs::create_dir_all(dir.path().join("themes")).unwrap();
        fs::write(
            dir.path().join("themes").join(INDEX_FILE),
            r#"{"themes":[{"id":"../index","name":"x","mode":"dark","source":"file"}]}"#,
        )
        .unwrap();
        assert!(store.list().unwrap().is_empty());
    }

    #[test]
    fn rejects_bad_input() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(&dir);
        let mut big = input("big");
        big.text = "a".repeat(MAX_THEME_BYTES as usize + 1);
        assert!(store.save(big).is_err());
        let mut mode = input("m");
        mode.mode = "sepia".into();
        assert!(store.save(mode).is_err());
        assert!(store.save(input("  ")).is_err());
        assert!(store.list().unwrap().is_empty());
    }

    #[test]
    fn import_caps_the_size_while_reading() {
        let dir = tempfile::tempdir().unwrap();
        let ok = dir.path().join("ok.css");
        fs::write(&ok, "a".repeat(MAX_THEME_BYTES as usize)).unwrap();
        assert!(read_capped(&ok).is_ok());
        let big = dir.path().join("big.css");
        fs::write(&big, "a".repeat(MAX_THEME_BYTES as usize + 1)).unwrap();
        assert!(read_capped(&big).is_err());
        let binary = dir.path().join("bin.css");
        fs::write(&binary, [0xff, 0xfe]).unwrap();
        assert!(read_capped(&binary).is_err());
        assert!(read_capped(&dir.path().join("none.css")).is_err());
    }
}
