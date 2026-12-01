//! «Приложить файлы операций · архив zip» (board 374518 «Экспорт»): the filtered operations as CSV and the files
//! attached to them, opened, for one archive the user saves through the dialog. Links have no bytes and stay out;
//! a file that is not on this device is named in the list of the missed ones instead of failing the export.

use std::collections::HashSet;

use crate::error::Result;
use crate::model::attachment::AttachmentKind;
use crate::model::entity_ref::EntityKind;
use crate::money::ledger::{self, TxFilter};
use crate::service::Session;
use crate::usecases::household::attachments::read_attachment;
use crate::usecases::household::ledger::VaultSources;

/// The CSV, the files as `files/<operation id>/<title>` with their bytes, and the titles that could not be read.
pub struct ExportBundle {
    pub csv: String,
    pub files: Vec<(String, Vec<u8>)>,
    pub missed: Vec<String>,
}

/// A file name that stays inside its folder in any archive reader.
fn safe(title: &str) -> String {
    let name: String = title
        .chars()
        .map(|letter| {
            if matches!(letter, '/' | '\\' | ':' | '\0') {
                '_'
            } else {
                letter
            }
        })
        .collect();
    match name.trim_matches('.').trim() {
        "" => "file".into(),
        kept => kept.into(),
    }
}

pub fn export_bundle(vault: &Session, filter: &TxFilter, zone: &str) -> Result<ExportBundle> {
    let lines = ledger::transaction_lines(&vault.books(), &VaultSources(vault), filter, zone)?;
    let ids: HashSet<String> = lines
        .iter()
        .skip(1)
        .filter_map(|line| line.get(1).cloned())
        .collect();
    let csv = kopek_reports::overview::csv_text(lines);
    let mut files = Vec::new();
    let mut missed = Vec::new();
    let mut taken = HashSet::new();
    for item in &vault.doc.attachments {
        let owned = item.owner.kind == EntityKind::Tx && ids.contains(&item.owner.id);
        if !owned || item.kind != AttachmentKind::File || item.removed_at.is_some() {
            continue;
        }
        match read_attachment(vault, &item.id) {
            Ok((_, bytes)) => {
                let base = format!("files/{}/{}", item.owner.id, safe(&item.title));
                let mut name = base.clone();
                let mut copy = 2;
                while !taken.insert(name.clone()) {
                    name = format!("{base} ({copy})");
                    copy += 1;
                }
                files.push((name, bytes));
            }
            Err(_) => missed.push(item.title.clone()),
        }
    }
    Ok(ExportBundle { csv, files, missed })
}
