//! Document drafts (T136): created, edited and deleted while `draft`; an issued document is never edited (ADR 08 §2).

use chrono::NaiveDate;

use crate::error::{Error, Result};
use crate::ipc_contract::DocumentDraftInput;
use crate::model::vault::now_iso;
use crate::service::Session;
use kopek_base::Amount;
use kopek_model::{Document, DocumentState};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn missing(id: &str) -> Error {
    Error::NotFound(format!("document {id}"))
}

fn is_date(raw: &str) -> bool {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d").is_ok()
}

fn checked(vault: &Session, input: &DocumentDraftInput) -> Result<()> {
    let contact = vault
        .doc
        .contacts
        .iter()
        .find(|contact| contact.id == input.contact_id)
        .ok_or_else(|| Error::NotFound(format!("contact {}", input.contact_id)))?;
    if contact.archived {
        return Err(invalid("the contact is archived"));
    }
    if !is_date(&input.date) {
        return Err(invalid("the date is YYYY-MM-DD"));
    }
    if let Some(due) = &input.due_at
        && (!is_date(due) || due.as_str() < input.date.as_str())
    {
        return Err(invalid("the term is a date on or after the document's"));
    }
    if input.currency.trim().is_empty() {
        return Err(invalid("choose a currency"));
    }
    for line in &input.lines {
        if line.title.trim().is_empty() {
            return Err(invalid("a line has a title"));
        }
        if !line.quantity.is_positive() || line.price < Amount::ZERO {
            return Err(invalid(
                "a line has a quantity above zero and a price not below zero",
            ));
        }
        if line.vat.is_some_and(|vat| vat < Amount::ZERO) {
            return Err(invalid("VAT cannot be negative"));
        }
    }
    for (link, kind) in [
        (&input.invoice_id, "invoice"),
        (&input.contract_id, "contract"),
    ] {
        if let Some(id) = link
            && !vault.doc.documents.iter().any(|doc| &doc.id == id)
        {
            return Err(Error::NotFound(format!("{kind} {id}")));
        }
    }
    Ok(())
}

fn apply(doc: &mut Document, input: DocumentDraftInput) {
    doc.kind = input.kind;
    doc.contact_id = input.contact_id;
    doc.date = input.date;
    doc.due_at = input.due_at;
    doc.currency = input.currency.trim().to_lowercase();
    doc.language = input.language;
    doc.lines = input.lines;
    doc.template = input.template;
    doc.invoice_id = input.invoice_id;
    doc.contract_id = input.contract_id;
    doc.note = input.note;
}

fn draft_of<'doc>(vault: &'doc Session, id: &str) -> Result<&'doc Document> {
    let doc = vault
        .doc
        .documents
        .iter()
        .find(|doc| doc.id == id)
        .ok_or_else(|| missing(id))?;
    if !doc.state.editable() {
        return Err(invalid("only a draft is edited or deleted"));
    }
    Ok(doc)
}

/// Every document, newest date first.
pub fn list_documents(vault: &Session) -> Vec<Document> {
    let mut all = vault.doc.documents.clone();
    super::issue::flag_taken_numbers(&vault.doc.document_settings, &mut all);
    all.sort_by(|left, right| {
        right
            .date
            .cmp(&left.date)
            .then(right.created_at.cmp(&left.created_at))
    });
    all
}

pub fn create_document(vault: &mut Session, input: DocumentDraftInput) -> Result<Document> {
    checked(vault, &input)?;
    let mut doc = Document {
        id: uuid::Uuid::new_v4().to_string(),
        state: DocumentState::Draft,
        created_at: now_iso(),
        ..Document::default()
    };
    apply(&mut doc, input);
    vault.transact(|tx| {
        tx.collection::<Document>().insert(doc.clone())?;
        Ok(doc)
    })
}

pub fn update_document(
    vault: &mut Session,
    id: &str,
    input: DocumentDraftInput,
) -> Result<Document> {
    draft_of(vault, id)?;
    checked(vault, &input)?;
    if input.invoice_id.as_deref() == Some(id) || input.contract_id.as_deref() == Some(id) {
        return Err(invalid("a document does not link to itself"));
    }
    vault.transact(|tx| {
        tx.collection::<Document>().update(id, |doc| {
            apply(doc, input);
            doc.clone()
        })
    })
}

/// Delete a draft; its undo is `restore_document` with the returned draft.
pub fn delete_document(vault: &mut Session, id: &str) -> Result<Document> {
    draft_of(vault, id)?;
    vault.transact(|tx| tx.collection::<Document>().remove(id))
}

/// The undo of `delete_document`: the same draft back.
pub fn restore_document(vault: &mut Session, doc: Document) -> Result<Document> {
    if !doc.state.editable() || vault.doc.documents.iter().any(|stored| stored.id == doc.id) {
        return Err(invalid("only a deleted draft comes back"));
    }
    vault.transact(|tx| {
        tx.collection::<Document>().insert(doc.clone())?;
        Ok(doc)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::contact::{Contact, ContactKind};
    use crate::service::test_support::*;
    use kopek_model::{DocumentKind, DocumentLine};

    fn romashka(vault: &mut Session) -> String {
        vault.doc.contacts.push(Contact {
            id: "romashka".into(),
            name: "ООО «Ромашка»".into(),
            kind: ContactKind::Company,
            created_at: now_iso(),
            ..Contact::default()
        });
        "romashka".into()
    }

    fn invoice(contact: &str) -> DocumentDraftInput {
        DocumentDraftInput {
            kind: DocumentKind::Invoice,
            contact_id: contact.into(),
            date: "2026-11-27".into(),
            due_at: Some("2026-12-11".into()),
            currency: "RUB".into(),
            language: "ru".into(),
            lines: vec![DocumentLine {
                title: "Разработка сайта".into(),
                quantity: amount("1"),
                unit: "усл.".into(),
                price: amount("85000"),
                vat: None,
            }],
            template: Default::default(),
            invoice_id: None,
            contract_id: None,
            note: String::new(),
        }
    }

    #[test]
    fn documents_a_draft_is_created_edited_deleted_and_restored() {
        let (_dir, mut vault) = empty_vault();
        let client = romashka(&mut vault);
        let draft = create_document(&mut vault, invoice(&client)).unwrap();
        assert_eq!(draft.state, DocumentState::Draft);
        assert_eq!(draft.currency, "rub");
        assert_eq!(draft.total(), amount("85000"));
        assert_eq!(draft.issue, None);

        let mut edit = invoice(&client);
        edit.lines[0].quantity = amount("2");
        let edited = update_document(&mut vault, &draft.id, edit).unwrap();
        assert_eq!(edited.total(), amount("170000"));
        assert_eq!(edited.created_at, draft.created_at);

        let gone = delete_document(&mut vault, &draft.id).unwrap();
        assert!(list_documents(&vault).is_empty());
        restore_document(&mut vault, gone).unwrap();
        assert_eq!(list_documents(&vault).len(), 1);
    }

    #[test]
    fn documents_a_draft_is_refused_without_a_contact_date_or_sane_lines() {
        let (_dir, mut vault) = empty_vault();
        let client = romashka(&mut vault);
        assert!(create_document(&mut vault, invoice("nobody")).is_err());
        let mut bad_date = invoice(&client);
        bad_date.date = "27.11.2026".into();
        assert!(create_document(&mut vault, bad_date).is_err());
        let mut early_term = invoice(&client);
        early_term.due_at = Some("2026-11-01".into());
        assert!(create_document(&mut vault, early_term).is_err());
        let mut zero = invoice(&client);
        zero.lines[0].quantity = Amount::ZERO;
        assert!(create_document(&mut vault, zero).is_err());
        let mut act = invoice(&client);
        act.kind = DocumentKind::Act;
        act.invoice_id = Some("missing".into());
        assert!(create_document(&mut vault, act).is_err());
    }

    #[test]
    fn documents_an_issued_one_is_not_edited_or_deleted() {
        let (_dir, mut vault) = empty_vault();
        let client = romashka(&mut vault);
        let draft = create_document(&mut vault, invoice(&client)).unwrap();
        vault.doc.documents[0].state = DocumentState::Issued;
        assert!(update_document(&mut vault, &draft.id, invoice(&client)).is_err());
        assert!(delete_document(&mut vault, &draft.id).is_err());
    }
}
