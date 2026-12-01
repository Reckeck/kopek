//! Issuing a document (T137, ADR 08 §2–3): the number comes from the documents of its kind and year, the issuer's and
//! the client's requisites and the template version are frozen. A number two devices took offline is flagged on read.

use std::collections::HashMap;

use chrono::{Datelike, NaiveDate};

use crate::error::{Error, Result};
use crate::model::vault::now_iso;
use crate::service::Session;
use kopek_model::{
    BankRequisites, CompanyRequisites, Document, DocumentIssue, DocumentKind, DocumentSettings,
    DocumentState, PartySnapshot, VaultDoc, format_number,
};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

/// The counter a document of `series` counts in: its own, or the kind's shared one (v36-q1).
fn scope(settings: &DocumentSettings, series: &str) -> Option<String> {
    settings
        .series(series)
        .own_counter
        .then(|| series.to_owned())
}

/// The next sequence of `kind` in `year` within the counter of `series`.
pub fn next_seq(doc: &VaultDoc, kind: DocumentKind, year: i32, series: &str) -> u32 {
    let wanted = scope(&doc.document_settings, series);
    doc.documents
        .iter()
        .filter(|item| item.kind == kind)
        .filter_map(|item| item.issue.as_ref())
        .filter(|issue| {
            issue.year == year && scope(&doc.document_settings, &issue.series) == wanted
        })
        .map(|issue| issue.seq)
        .max()
        .unwrap_or(0)
        + 1
}

/// The user's side as documents print it (ADR 07 «Мои реквизиты», read only).
pub(crate) fn issuer(doc: &VaultDoc, series: &str) -> PartySnapshot {
    let own = &doc.taxes.requisites;
    PartySnapshot {
        name: own.name.clone(),
        requisites: CompanyRequisites {
            country: series.to_owned(),
            tax_id: own.inn.clone(),
            registration_number: own.ogrnip.clone(),
            legal_address: own.address.clone(),
            bank: BankRequisites {
                bank_name: own.bank.bank.clone(),
                account: own.bank.account.clone(),
                bic: own.bank.bik.clone(),
                correspondent_account: own.bank.corr_account.clone(),
                ..BankRequisites::default()
            },
            ..CompanyRequisites::default()
        },
    }
}

/// Issue the draft `id` in `series`: number, snapshots, template version; the draft becomes `issued`.
pub fn issue_document(vault: &mut Session, id: &str, series: &str) -> Result<Document> {
    let draft = vault
        .doc
        .documents
        .iter()
        .find(|item| item.id == id)
        .ok_or_else(|| Error::NotFound(format!("document {id}")))?;
    if !draft.state.editable() {
        return Err(invalid("the document is already issued"));
    }
    if draft.lines.is_empty() {
        return Err(invalid("a document has at least one line"));
    }
    let series = series.trim().to_lowercase();
    if series.is_empty() {
        return Err(invalid("choose a series"));
    }
    let contact = vault
        .doc
        .contacts
        .iter()
        .find(|contact| contact.id == draft.contact_id)
        .ok_or_else(|| Error::NotFound(format!("contact {}", draft.contact_id)))?;
    let year = NaiveDate::parse_from_str(&draft.date, "%Y-%m-%d")
        .map_err(|_| invalid("the date is YYYY-MM-DD"))?
        .year();
    let seq = next_seq(&vault.doc, draft.kind, year, &series);
    let mask = vault
        .doc
        .document_settings
        .series(&series)
        .mask(draft.kind)
        .to_owned();
    let mut template = draft.template.clone();
    template.version = template.version.max(1);
    let issue = DocumentIssue {
        number: format_number(&mask, year, seq),
        seq,
        year,
        series: series.clone(),
        template,
        issuer: issuer(&vault.doc, &series),
        client: PartySnapshot {
            name: contact.name.clone(),
            requisites: contact
                .company
                .as_ref()
                .map(|company| company.requisites.clone())
                .unwrap_or_default(),
        },
        issued_at: now_iso(),
        number_taken: false,
    };
    vault.transact(|tx| {
        tx.collection::<Document>().update(id, |stored| {
            stored.state = DocumentState::Issued;
            stored.issue = Some(issue);
            stored.clone()
        })
    })
}

/// Marks every issued document whose number another one of the same kind, year and counter took earlier (by
/// `issued_at`, then id): the later one is renumbered by the user, never silently (ADR 08 §3).
pub fn flag_taken_numbers(settings: &DocumentSettings, documents: &mut [Document]) {
    let mut order: Vec<usize> = (0..documents.len()).collect();
    order.sort_by(|left, right| {
        let key = |index: &usize| {
            let item = &documents[*index];
            (
                item.issue.as_ref().map(|issue| issue.issued_at.clone()),
                item.id.clone(),
            )
        };
        key(left).cmp(&key(right))
    });
    let mut seen: HashMap<(DocumentKind, i32, Option<String>, u32), ()> = HashMap::new();
    for index in order {
        let item = &mut documents[index];
        let kind = item.kind;
        let Some(issue) = item.issue.as_mut() else {
            continue;
        };
        let key = (kind, issue.year, scope(settings, &issue.series), issue.seq);
        issue.number_taken = seen.insert(key, ()).is_some();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ipc_contract::DocumentDraftInput;
    use crate::model::contact::{Contact, ContactKind};
    use crate::service::test_support::*;
    use crate::usecases::documents::drafts::{create_document, list_documents};
    use kopek_model::{CompanyProfile, DocumentLine, DocumentSeries};

    fn vault_with_client() -> (tempfile::TempDir, Session) {
        let (dir, mut vault) = empty_vault();
        vault.doc.taxes.requisites.name = "ИП Орлов М. А.".into();
        vault.doc.taxes.requisites.inn = "770100000001".into();
        let mut company = CompanyProfile::default();
        company.requisites.tax_id = "7702000002".into();
        vault.doc.contacts.push(Contact {
            id: "romashka".into(),
            name: "ООО «Ромашка»".into(),
            kind: ContactKind::Company,
            company: Some(company),
            created_at: now_iso(),
            ..Contact::default()
        });
        (dir, vault)
    }

    fn draft(vault: &mut Session, kind: DocumentKind, date: &str) -> String {
        create_document(
            vault,
            DocumentDraftInput {
                kind,
                contact_id: "romashka".into(),
                date: date.into(),
                due_at: None,
                currency: "rub".into(),
                language: "ru".into(),
                lines: vec![DocumentLine {
                    title: "Разработка сайта".into(),
                    quantity: amount("1"),
                    unit: String::new(),
                    price: amount("85000"),
                    vat: None,
                }],
                template: Default::default(),
                invoice_id: None,
                contract_id: None,
                note: String::new(),
            },
        )
        .unwrap()
        .id
    }

    #[test]
    fn documents_issue_numbers_per_kind_and_year_and_freezes_the_parties() {
        let (_dir, mut vault) = vault_with_client();
        let first = draft(&mut vault, DocumentKind::Invoice, "2026-11-27");
        let issued = issue_document(&mut vault, &first, "RU").unwrap();
        let issue = issued.issue.clone().unwrap();
        assert_eq!(issued.state, DocumentState::Issued);
        assert_eq!(issue.number, "2026-001");
        assert_eq!(issue.issuer.name, "ИП Орлов М. А.");
        assert_eq!(issue.client.requisites.tax_id, "7702000002");
        assert_eq!(issue.template.version, 1);
        assert!(issue_document(&mut vault, &first, "ru").is_err(), "once");

        let eu = draft(&mut vault, DocumentKind::Invoice, "2026-11-28");
        assert_eq!(
            issue_document(&mut vault, &eu, "eu")
                .unwrap()
                .issue
                .unwrap()
                .number,
            "INV-2026-0002",
            "the invoice counter is shared by the series"
        );
        let act = draft(&mut vault, DocumentKind::Act, "2026-11-28");
        assert_eq!(
            issue_document(&mut vault, &act, "ru")
                .unwrap()
                .issue
                .unwrap()
                .seq,
            1,
            "acts count apart"
        );
        let next_year = draft(&mut vault, DocumentKind::Invoice, "2027-01-10");
        assert_eq!(
            issue_document(&mut vault, &next_year, "ru")
                .unwrap()
                .issue
                .unwrap()
                .seq,
            1
        );

        vault.doc.contacts[0]
            .company
            .as_mut()
            .unwrap()
            .requisites
            .tax_id = "changed".into();
        let kept = list_documents(&vault)
            .into_iter()
            .find(|item| item.id == first)
            .unwrap();
        assert_eq!(
            kept.issue.unwrap().client.requisites.tax_id,
            "7702000002",
            "issued requisites stay"
        );
    }

    #[test]
    fn documents_a_series_with_its_own_counter_counts_apart() {
        let (_dir, mut vault) = vault_with_client();
        let mut eu = DocumentSeries::shipped("eu");
        eu.own_counter = true;
        vault.doc.document_settings.series.push(eu);
        let ru = draft(&mut vault, DocumentKind::Invoice, "2026-11-27");
        issue_document(&mut vault, &ru, "ru").unwrap();
        let first_eu = draft(&mut vault, DocumentKind::Invoice, "2026-11-27");
        assert_eq!(
            issue_document(&mut vault, &first_eu, "eu")
                .unwrap()
                .issue
                .unwrap()
                .seq,
            1
        );
    }

    #[test]
    fn documents_a_number_taken_twice_flags_the_later_one_on_read() {
        let (_dir, mut vault) = vault_with_client();
        let one = draft(&mut vault, DocumentKind::Invoice, "2026-11-27");
        issue_document(&mut vault, &one, "ru").unwrap();
        let mut twin = vault.doc.documents[0].clone();
        twin.id = "zz-other-device".into();
        twin.issue.as_mut().unwrap().issued_at = "2999-01-01T00:00:00Z".into();
        vault.doc.documents.push(twin);
        let listed = list_documents(&vault);
        let taken: Vec<_> = listed
            .iter()
            .filter(|item| item.issue.as_ref().is_some_and(|issue| issue.number_taken))
            .map(|item| item.id.as_str())
            .collect();
        assert_eq!(taken, vec!["zz-other-device"]);
    }
}
