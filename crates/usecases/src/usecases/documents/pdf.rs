//! The PDF of a document (T142): its sheet drawn by `kopek-household::document_pdf`, kept in memory until the user saves
//! it (ADR 08 §4: no plaintext at rest).

use crate::error::{Error, Result};
use crate::service::Session;
use crate::usecases::documents::check::parties_of;
use crate::usecases::documents::sheet::sheet_of_document;
use kopek_household::document_packs::document_pack;
use kopek_household::document_pdf::render_document_pdf;

/// The PDF bytes and a file name («Счёт 2026-014.pdf» → `invoice-2026-014.pdf`).
pub fn document_pdf(
    vault: &Session,
    id: &str,
    pack_id: &str,
    facsimile: bool,
) -> Result<(String, Vec<u8>)> {
    let doc = vault
        .doc
        .documents
        .iter()
        .find(|doc| doc.id == id)
        .ok_or_else(|| Error::NotFound(format!("document {id}")))?;
    let pack_id = doc
        .issue
        .as_ref()
        .map_or(pack_id, |issue| issue.series.as_str());
    let pack =
        document_pack(pack_id).ok_or_else(|| Error::InvalidInput(format!("no pack {pack_id}")))?;
    let sheet = sheet_of_document(vault, id, pack_id, facsimile)?;
    let (issuer, client) = parties_of(vault, doc, pack_id);
    let bytes = render_document_pdf(doc, &sheet, &issuer, &client, &pack.paper)
        .map_err(Error::InvalidInput)?;
    let number = doc.issue.as_ref().map_or_else(
        || "draft".to_owned(),
        |issue| issue.number.replace('/', "-"),
    );
    let kind = serde_json::to_value(doc.kind)
        .ok()
        .and_then(|value| value.as_str().map(str::to_owned))
        .unwrap_or_default();
    Ok((format!("{kind}-{number}.pdf"), bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::service::test_support::*;
    use kopek_model::{Document, DocumentKind, DocumentLine};

    #[test]
    fn documents_a_draft_renders_to_pdf_in_memory() {
        let (_dir, mut vault) = empty_vault();
        vault.doc.documents.push(Document {
            id: "inv".into(),
            kind: DocumentKind::Invoice,
            date: "2026-11-27".into(),
            currency: "rub".into(),
            language: "ru".into(),
            lines: vec![DocumentLine {
                title: "Работы".into(),
                quantity: amount("1"),
                unit: String::new(),
                price: amount("85000"),
                vat: None,
            }],
            ..Document::default()
        });
        let (name, bytes) = document_pdf(&vault, "inv", "ru", false).unwrap();
        assert_eq!(name, "invoice-draft.pdf");
        assert!(bytes.starts_with(b"%PDF-"));
    }
}
