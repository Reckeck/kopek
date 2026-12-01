//! The printable sheet of a document (T141): its pack (the series it was issued in, else the one asked), its template
//! blocks (the pinned version of an own template, else the pack's), the client's pack by the client's country.

use crate::error::{Error, Result};
use crate::service::Session;
use kopek_household::document_packs::{DocumentPack, document_pack, pack_blocks};
use kopek_household::document_sheet::{DocumentSheet, SheetContext, document_sheet};
use kopek_household::requisites::sets::{RequisiteSet, requisite_set};
use kopek_model::{Document, DocumentKind, TemplateBlock};

fn pack_of_set(set: RequisiteSet) -> &'static str {
    match set {
        RequisiteSet::Ru => "ru",
        RequisiteSet::Kz => "kz",
        RequisiteSet::By => "by",
        RequisiteSet::Ge => "ge",
        RequisiteSet::Rs => "rs",
        RequisiteSet::Eu => "eu",
        RequisiteSet::Other => "int",
    }
}

fn blocks_of(vault: &Session, doc: &Document, pack: &DocumentPack) -> Vec<TemplateBlock> {
    let own = vault
        .doc
        .document_templates
        .iter()
        .find(|item| item.id == doc.template.id);
    let pinned = doc
        .issue
        .as_ref()
        .map_or(doc.template.version, |issue| issue.template.version);
    own.and_then(|item| {
        item.versions
            .iter()
            .filter(|version| pinned == 0 || version.version == pinned)
            .max_by(|left, right| {
                (left.version, &left.created_at).cmp(&(right.version, &right.created_at))
            })
            .map(|version| version.blocks.clone())
    })
    .unwrap_or_else(|| pack_blocks(pack, doc.kind).0)
}

/// The sheet of document `id` in `pack_id` (an issued document keeps its own series); `facsimile` is the send
/// sheet's toggle.
pub fn sheet_of_document(
    vault: &Session,
    id: &str,
    pack_id: &str,
    facsimile: bool,
) -> Result<DocumentSheet> {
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
    let client_country = match &doc.issue {
        Some(issue) => issue.client.requisites.country.clone(),
        None => vault
            .doc
            .contacts
            .iter()
            .find(|contact| contact.id == doc.contact_id)
            .and_then(|contact| contact.company.as_ref())
            .map(|company| company.requisites.country.clone())
            .unwrap_or_default(),
    };
    let client_set = requisite_set(&client_country);
    let client_pack = (!client_country.trim().is_empty())
        .then(|| document_pack(pack_of_set(client_set)))
        .flatten();
    let contract_allows_facsimile = if doc.kind == DocumentKind::Contract {
        doc.facsimile
    } else {
        doc.contract_id
            .as_ref()
            .and_then(|contract_id| {
                vault
                    .doc
                    .documents
                    .iter()
                    .find(|item| &item.id == contract_id)
            })
            .is_some_and(|contract| contract.facsimile)
    };
    let blocks = blocks_of(vault, doc, &pack);
    Ok(document_sheet(
        doc,
        &blocks,
        &SheetContext {
            pack: &pack,
            client_pack: client_pack.as_ref(),
            signing: &vault.doc.document_settings.signing,
            client_eu: client_set == RequisiteSet::Eu,
            contract_allows_facsimile,
            facsimile_requested: facsimile,
        },
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::contact::{Contact, ContactKind};
    use crate::model::vault::now_iso;
    use crate::service::test_support::*;
    use crate::usecases::documents::templates::{duplicate_pack_template, save_template_version};
    use kopek_model::{BlockKind, CompanyProfile, DocumentLine, TemplateRef};

    #[test]
    fn documents_the_sheet_reads_the_own_template_and_the_contract_facsimile() {
        let (_dir, mut vault) = empty_vault();
        let mut company = CompanyProfile::default();
        company.requisites.country = "RU".into();
        vault.doc.contacts.push(Contact {
            id: "romashka".into(),
            name: "ООО «Ромашка»".into(),
            kind: ContactKind::Company,
            company: Some(company),
            created_at: now_iso(),
            ..Contact::default()
        });
        vault.doc.document_settings.signing.stamp = true;
        vault.doc.document_settings.signing.facsimile_attachment = Some("att".into());
        let own =
            duplicate_pack_template(&mut vault, "ru", DocumentKind::Invoice, "Мой счёт").unwrap();
        let mut blocks = own.latest().unwrap().blocks.clone();
        blocks
            .iter_mut()
            .find(|block| block.kind == BlockKind::Footer)
            .unwrap()
            .hidden = true;
        save_template_version(&mut vault, &own.id, blocks).unwrap();
        vault.doc.documents.push(Document {
            id: "contract".into(),
            kind: DocumentKind::Contract,
            contact_id: "romashka".into(),
            facsimile: true,
            ..Document::default()
        });
        vault.doc.documents.push(Document {
            id: "inv".into(),
            kind: DocumentKind::Invoice,
            contact_id: "romashka".into(),
            currency: "rub".into(),
            contract_id: Some("contract".into()),
            template: TemplateRef {
                id: own.id.clone(),
                version: 0,
            },
            lines: vec![DocumentLine {
                title: "Работы".into(),
                quantity: amount("1"),
                unit: String::new(),
                price: amount("85000"),
                vat: None,
            }],
            ..Document::default()
        });
        let sheet = sheet_of_document(&vault, "inv", "ru", true).unwrap();
        assert!(
            !sheet
                .blocks
                .iter()
                .any(|block| block.kind == BlockKind::Footer),
            "the own template's version 2"
        );
        assert!(sheet.issuer_stamp && sheet.client_stamp && sheet.facsimile);
        assert!(
            !sheet_of_document(&vault, "inv", "ru", false)
                .unwrap()
                .facsimile,
            "never unasked"
        );
    }
}
