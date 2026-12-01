//! «Проверить» (T139): a document against its country pack. An issued one is checked with the requisites it left
//! with, a draft with the live ones. Never blocks issuing: an empty required field is shown amber.

use crate::error::{Error, Result};
use crate::service::Session;
use crate::usecases::documents::issue::issuer;
use kopek_household::document_packs::{DocumentCheck, check_document, document_pack};
use kopek_household::requisites::sets::{RequisiteSet, requisite_set};
use kopek_model::{Document, PartySnapshot};

/// The issuer and the client: frozen on an issued document, live on a draft.
pub(crate) fn parties_of(
    vault: &Session,
    doc: &Document,
    pack_id: &str,
) -> (PartySnapshot, PartySnapshot) {
    if let Some(issue) = &doc.issue {
        return (issue.issuer.clone(), issue.client.clone());
    }
    let contact = vault
        .doc
        .contacts
        .iter()
        .find(|contact| contact.id == doc.contact_id);
    (
        issuer(&vault.doc, pack_id),
        PartySnapshot {
            name: contact
                .map(|contact| contact.name.clone())
                .unwrap_or_default(),
            requisites: contact
                .and_then(|contact| contact.company.as_ref())
                .map(|company| company.requisites.clone())
                .unwrap_or_default(),
        },
    )
}

pub fn check_document_in_pack(vault: &Session, id: &str, pack_id: &str) -> Result<DocumentCheck> {
    let doc = vault
        .doc
        .documents
        .iter()
        .find(|doc| doc.id == id)
        .ok_or_else(|| Error::NotFound(format!("document {id}")))?;
    let pack =
        document_pack(pack_id).ok_or_else(|| Error::InvalidInput(format!("no pack {pack_id}")))?;
    let (own, client) = parties_of(vault, doc, pack_id);
    let client_eu = requisite_set(&client.requisites.country) == RequisiteSet::Eu;
    Ok(check_document(&pack, doc, &own, &client, client_eu))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::contact::{Contact, ContactKind};
    use crate::model::vault::now_iso;
    use crate::service::test_support::*;
    use kopek_model::{CompanyProfile, Document, DocumentKind};

    #[test]
    fn documents_check_reads_the_live_client_of_a_draft() {
        let (_dir, mut vault) = empty_vault();
        let mut company = CompanyProfile::default();
        company.requisites.country = "DE".into();
        vault.doc.contacts.push(Contact {
            id: "muller".into(),
            name: "Müller Design GmbH".into(),
            kind: ContactKind::Company,
            company: Some(company),
            created_at: now_iso(),
            ..Contact::default()
        });
        vault.doc.documents.push(Document {
            id: "inv".into(),
            kind: DocumentKind::Invoice,
            contact_id: "muller".into(),
            ..Document::default()
        });
        let check = check_document_in_pack(&vault, "inv", "eu").unwrap();
        assert!(
            check
                .missing
                .iter()
                .any(|gap| gap.why == "documents.why.eu_reverse_charge")
        );
        assert!(check.no_lines && check.no_term);
        vault.doc.contacts[0]
            .company
            .as_mut()
            .unwrap()
            .requisites
            .tax_id = "DE123456789".into();
        let fixed = check_document_in_pack(&vault, "inv", "eu").unwrap();
        assert!(
            !fixed
                .missing
                .iter()
                .any(|gap| gap.why == "documents.why.eu_reverse_charge")
        );
        assert!(check_document_in_pack(&vault, "inv", "xx").is_err());
    }
}
