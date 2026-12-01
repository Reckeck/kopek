//! What happens to an issued document (T138, ADR 08 §1): payments make it paid or partly paid, it can be cancelled, a
//! paid invoice gives its act, and an issued invoice plans its income as an expected item (ADR 06).

use chrono::NaiveDate;

use crate::error::{Error, Result};
use crate::ipc_contract::{DocumentDraftInput, ExpectedInput, SettleExpectedInput};
use crate::model::store::AssetRef;
use crate::service::Session;
use crate::usecases::documents::drafts::create_document;
use crate::usecases::planning::expected::{
    create_expected, set_expected_state, settle_expected, update_expected,
};
use kopek_base::Amount;
use kopek_model::{
    AccountRef, Document, DocumentKind, DocumentState, ExpectedKind, ExpectedState, Transaction,
};

fn invalid(message: &str) -> Error {
    Error::InvalidInput(message.into())
}

fn document(vault: &Session, id: &str) -> Result<Document> {
    vault
        .doc
        .documents
        .iter()
        .find(|doc| doc.id == id)
        .cloned()
        .ok_or_else(|| Error::NotFound(format!("document {id}")))
}

fn payable(doc: &Document) -> Result<()> {
    if matches!(
        doc.state,
        DocumentState::Issued | DocumentState::PartlyPaid | DocumentState::Paid
    ) && doc.kind == DocumentKind::Invoice
    {
        Ok(())
    } else {
        Err(invalid("only an issued invoice is paid"))
    }
}

/// An income in the invoice's currency: what a payment is.
fn paid_by(vault: &Session, doc: &Document, tx_id: &str) -> Result<Amount> {
    let tx = vault
        .doc
        .transactions
        .iter()
        .find(|tx| tx.meta().id == tx_id)
        .ok_or_else(|| Error::NotFound(format!("transaction {tx_id}")))?;
    match tx {
        Transaction::Topup(topup) if topup.asset.symbol.eq_ignore_ascii_case(&doc.currency) => {
            Ok(topup.amount)
        }
        _ => Err(invalid("a payment is an income in the invoice's currency")),
    }
}

fn paid_state(vault: &Session, doc: &Document, tx_ids: &[String]) -> Result<DocumentState> {
    let mut paid = Amount::ZERO;
    for tx_id in tx_ids {
        paid += paid_by(vault, doc, tx_id)?;
    }
    Ok(if tx_ids.is_empty() {
        DocumentState::Issued
    } else if paid >= doc.total() {
        DocumentState::Paid
    } else {
        DocumentState::PartlyPaid
    })
}

fn store_state(
    vault: &mut Session,
    id: &str,
    state: DocumentState,
    tx_ids: Vec<String>,
) -> Result<Document> {
    vault.transact(|tx| {
        tx.collection::<Document>().update(id, |stored| {
            stored.state = state;
            stored.payment_tx_ids = tx_ids;
            stored.clone()
        })
    })
}

/// Link a payment: the invoice is paid when the linked incomes reach its total, partly paid before. Its open expected
/// income shrinks to what is still due, and arrives with the payment that pays it in full.
pub fn link_payment(vault: &mut Session, id: &str, tx_id: &str) -> Result<Document> {
    let doc = document(vault, id)?;
    payable(&doc)?;
    if doc.payment_tx_ids.iter().any(|linked| linked == tx_id) {
        return Ok(doc);
    }
    let mut tx_ids = doc.payment_tx_ids.clone();
    tx_ids.push(tx_id.to_owned());
    let state = paid_state(vault, &doc, &tx_ids)?;
    let paid = tx_ids.iter().try_fold(Amount::ZERO, |sum, linked| {
        Ok::<_, Error>(sum + paid_by(vault, &doc, linked)?)
    })?;
    let stored = store_state(vault, id, state, tx_ids)?;
    let open_item = doc
        .expected_id
        .as_ref()
        .and_then(|expected_id| {
            vault
                .doc
                .expected
                .iter()
                .find(|item| &item.id == expected_id && item.state.open())
        })
        .cloned();
    if let Some(item) = open_item {
        if state == DocumentState::Paid {
            settle_expected(
                vault,
                SettleExpectedInput {
                    id: item.id,
                    amount: None,
                    timestamp: None,
                    tx_id: Some(tx_id.to_owned()),
                    categories: Vec::new(),
                    asset: None,
                },
            )?;
        } else {
            // What is still to come: the last payment then matches the item.
            update_expected(
                vault,
                &item.id,
                ExpectedInput {
                    purchase_tx_id: None,
                    kind: item.kind,
                    from: item.from,
                    to_store_id: item.to_store_id,
                    asset: item.asset,
                    amount: doc.total() - paid,
                    earliest: item.earliest,
                    latest: item.latest,
                    state: Some(item.state),
                    reserve: Some(item.reserve),
                    note: item.note,
                },
            )?;
        }
    }
    Ok(stored)
}

/// Take a payment off (an undo, a wrong match); the state follows what stays linked.
pub fn unlink_payment(vault: &mut Session, id: &str, tx_id: &str) -> Result<Document> {
    let doc = document(vault, id)?;
    payable(&doc)?;
    let tx_ids: Vec<String> = doc
        .payment_tx_ids
        .iter()
        .filter(|linked| *linked != tx_id)
        .cloned()
        .collect();
    let state = paid_state(vault, &doc, &tx_ids)?;
    store_state(vault, id, state, tx_ids)
}

/// Cancel an issued document that is not paid in full; its number stays taken and its open expected income is
/// cancelled.
pub fn cancel_document(vault: &mut Session, id: &str) -> Result<Document> {
    let doc = document(vault, id)?;
    if !matches!(doc.state, DocumentState::Issued | DocumentState::PartlyPaid) {
        return Err(invalid(
            "only an issued document that is not paid in full is cancelled",
        ));
    }
    if let Some(expected_id) = &doc.expected_id
        && vault
            .doc
            .expected
            .iter()
            .any(|item| &item.id == expected_id && item.state.open())
    {
        set_expected_state(vault, expected_id, ExpectedState::Cancelled)?;
    }
    vault.transact(|tx| {
        tx.collection::<Document>().update(id, |stored| {
            stored.state = DocumentState::Cancelled;
            stored.clone()
        })
    })
}

/// «Сформировать акт»: a draft act of a paid invoice, its lines and client, dated `today`; one live act per invoice.
pub fn act_from_invoice(
    vault: &mut Session,
    invoice_id: &str,
    today: NaiveDate,
) -> Result<Document> {
    let invoice = document(vault, invoice_id)?;
    if invoice.kind != DocumentKind::Invoice || invoice.state != DocumentState::Paid {
        return Err(invalid("an act is made from a paid invoice"));
    }
    if vault.doc.documents.iter().any(|doc| {
        doc.kind == DocumentKind::Act
            && doc.invoice_id.as_deref() == Some(invoice_id)
            && doc.state != DocumentState::Cancelled
    }) {
        return Err(invalid("the invoice already has an act"));
    }
    create_document(
        vault,
        DocumentDraftInput {
            kind: DocumentKind::Act,
            contact_id: invoice.contact_id,
            date: today.format("%Y-%m-%d").to_string(),
            due_at: None,
            currency: invoice.currency,
            language: invoice.language,
            lines: invoice.lines,
            template: Default::default(),
            invoice_id: Some(invoice_id.to_owned()),
            contract_id: invoice.contract_id,
            note: String::new(),
        },
    )
}

/// An issued invoice's income as a planned item from the client to `to_store_id`, due between the invoice's date
/// and its term (ADR 06); the document keeps the link.
pub fn plan_invoice_income(vault: &mut Session, id: &str, to_store_id: &str) -> Result<Document> {
    let doc = document(vault, id)?;
    if doc.kind != DocumentKind::Invoice || doc.state != DocumentState::Issued {
        return Err(invalid("only an issued, unpaid invoice plans its income"));
    }
    if doc.expected_id.as_ref().is_some_and(|expected_id| {
        vault
            .doc
            .expected
            .iter()
            .any(|item| &item.id == expected_id && item.state.open())
    }) {
        return Err(invalid("the invoice's income is already planned"));
    }
    let code = doc.currency.to_uppercase();
    let item = create_expected(
        vault,
        ExpectedInput {
            purchase_tx_id: None,
            kind: ExpectedKind::Income,
            from: Some(AccountRef::Contact {
                contact_id: doc.contact_id.clone(),
                account_id: None,
            }),
            to_store_id: to_store_id.to_owned(),
            asset: AssetRef::fiat(&code, &code),
            amount: doc.total(),
            earliest: doc.date.clone(),
            latest: doc.due_at.clone().unwrap_or_else(|| doc.date.clone()),
            state: None,
            reserve: None,
            note: doc
                .issue
                .as_ref()
                .map(|issue| issue.number.clone())
                .unwrap_or_default(),
        },
    )?;
    vault.transact(|tx| {
        tx.collection::<Document>().update(id, |stored| {
            stored.expected_id = Some(item.id.clone());
            stored.clone()
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::contact::{Contact, ContactKind};
    use crate::model::store::StoreKind;
    use crate::model::vault::now_iso;
    use crate::service::test_support::*;
    use crate::usecases::documents::issue::issue_document;
    use crate::usecases::money::transactions::add_transaction;
    use kopek_model::DocumentLine;

    fn rub() -> AssetRef {
        AssetRef::fiat("RUB", "RUB")
    }

    fn setup() -> (tempfile::TempDir, Session, String, String) {
        let (dir, mut vault) = empty_vault();
        let card = store(&mut vault, "Р/с", StoreKind::Bank, None);
        vault.doc.contacts.push(Contact {
            id: "romashka".into(),
            name: "ООО «Ромашка»".into(),
            kind: ContactKind::Company,
            created_at: now_iso(),
            ..Contact::default()
        });
        let draft = create_document(
            &mut vault,
            DocumentDraftInput {
                kind: DocumentKind::Invoice,
                contact_id: "romashka".into(),
                date: "2026-11-27".into(),
                due_at: Some("2026-12-11".into()),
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
        .unwrap();
        issue_document(&mut vault, &draft.id, "ru").unwrap();
        (dir, vault, card, draft.id)
    }

    fn pay(vault: &mut Session, card: &str, raw: &str) -> String {
        let mut tx = income_of(card, rub(), raw, "0.01", "salary");
        if let Transaction::Topup(topup) = &mut tx {
            topup.meta.timestamp = "2026-11-30T09:00:00Z".into();
        }
        add_transaction(vault, tx).unwrap().meta().id.clone()
    }

    #[test]
    fn documents_payments_make_an_invoice_partly_then_fully_paid_and_settle_its_income() {
        let (_dir, mut vault, card, id) = setup();
        let planned = plan_invoice_income(&mut vault, &id, &card).unwrap();
        let expected_id = planned.expected_id.clone().unwrap();
        let first = pay(&mut vault, &card, "35000");
        assert_eq!(
            link_payment(&mut vault, &id, &first).unwrap().state,
            DocumentState::PartlyPaid
        );
        let second = pay(&mut vault, &card, "50000");
        assert_eq!(
            link_payment(&mut vault, &id, &second).unwrap().state,
            DocumentState::Paid
        );
        let item = vault
            .doc
            .expected
            .iter()
            .find(|item| item.id == expected_id)
            .unwrap();
        assert_eq!(item.state, ExpectedState::Arrived);
        assert_eq!(item.settled_tx_id.as_deref(), Some(second.as_str()));

        let act = act_from_invoice(
            &mut vault,
            &id,
            NaiveDate::from_ymd_opt(2026, 12, 1).unwrap(),
        )
        .unwrap();
        assert_eq!(act.kind, DocumentKind::Act);
        assert_eq!(act.invoice_id.as_deref(), Some(id.as_str()));
        assert_eq!(act.total(), amount("85000"));
        assert!(
            act_from_invoice(
                &mut vault,
                &id,
                NaiveDate::from_ymd_opt(2026, 12, 1).unwrap()
            )
            .is_err(),
            "one act"
        );
        assert!(
            cancel_document(&mut vault, &id).is_err(),
            "a paid invoice stays"
        );
    }

    #[test]
    fn documents_unlinking_and_cancelling_follow_what_is_left() {
        let (_dir, mut vault, card, id) = setup();
        let planned = plan_invoice_income(&mut vault, &id, &card).unwrap();
        let part = pay(&mut vault, &card, "35000");
        link_payment(&mut vault, &id, &part).unwrap();
        assert_eq!(
            unlink_payment(&mut vault, &id, &part).unwrap().state,
            DocumentState::Issued
        );
        assert!(
            act_from_invoice(
                &mut vault,
                &id,
                NaiveDate::from_ymd_opt(2026, 12, 1).unwrap()
            )
            .is_err()
        );
        assert_eq!(
            cancel_document(&mut vault, &id).unwrap().state,
            DocumentState::Cancelled
        );
        let item = vault
            .doc
            .expected
            .iter()
            .find(|item| Some(&item.id) == planned.expected_id.as_ref())
            .unwrap();
        assert_eq!(item.state, ExpectedState::Cancelled);
    }
}
