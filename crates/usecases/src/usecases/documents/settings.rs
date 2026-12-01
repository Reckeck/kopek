//! Settings › «Документы» (T143): the packs, the own templates, numbering and signing.

use crate::error::{Error, Result};
use crate::service::Session;
use kopek_household::document_packs::{DocumentPack, PACK_IDS, document_pack};
use kopek_model::{DocumentSettings, DocumentTemplate};

/// Every shipped pack, in the boards' order.
pub fn list_document_packs() -> Vec<DocumentPack> {
    PACK_IDS.iter().filter_map(|id| document_pack(id)).collect()
}

/// Own templates that are not archived, by name.
pub fn list_document_templates(vault: &Session) -> Vec<DocumentTemplate> {
    let mut all: Vec<DocumentTemplate> = vault
        .doc
        .document_templates
        .iter()
        .filter(|item| !item.archived)
        .cloned()
        .collect();
    all.sort_by(|left, right| left.name.cmp(&right.name));
    all
}

pub fn get_document_settings(vault: &Session) -> DocumentSettings {
    vault.doc.document_settings.clone()
}

/// Replace the settings: series ids are unique and each mask holds the sequence (`{N…}`).
pub fn set_document_settings(
    vault: &mut Session,
    settings: DocumentSettings,
) -> Result<DocumentSettings> {
    let mut ids: Vec<&str> = Vec::new();
    for series in &settings.series {
        if series.id.trim().is_empty() || ids.contains(&series.id.as_str()) {
            return Err(Error::InvalidInput("a series has an id of its own".into()));
        }
        ids.push(&series.id);
        for mask in [
            &series.invoice_mask,
            &series.act_mask,
            &series.contract_mask,
        ] {
            if !mask.contains("{N") {
                return Err(Error::InvalidInput("a number mask holds {NNN}".into()));
            }
        }
    }
    vault.transact(|tx| {
        tx.doc_mut().document_settings = settings.clone();
        tx.touch();
        Ok(settings)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::service::test_support::*;
    use kopek_model::DocumentSeries;

    #[test]
    fn documents_settings_keep_unique_series_with_a_sequence_in_each_mask() {
        let (_dir, mut vault) = empty_vault();
        assert_eq!(list_document_packs().len(), 7);
        let mut settings = get_document_settings(&vault);
        settings.series.push(DocumentSeries::shipped("ru"));
        settings.signing.stamp = true;
        assert!(
            set_document_settings(&mut vault, settings.clone())
                .unwrap()
                .signing
                .stamp
        );
        let mut twice = settings.clone();
        twice.series.push(DocumentSeries::shipped("ru"));
        assert!(set_document_settings(&mut vault, twice).is_err());
        let mut no_seq = settings;
        no_seq.series[0].act_mask = "ACT-{YYYY}".into();
        assert!(set_document_settings(&mut vault, no_seq).is_err());
    }
}
