//! Typed contacts through the scenarios (spec «Typed contacts»): a company
//! profile is created, versioned on edit, kept by a form that does not send it,
//! listed with filters, asked «as of a day» and offered as a duplicate.

use pretty_assertions::assert_eq;

use crate::household::contacts::ContactDraft;
use crate::household::requisites::duplicates::DuplicateReason;
use crate::household::requisites::{CompanyDraft, ContactFilter, ContactRole};
use crate::ipc_contract::UpdateContactInput;
use crate::model::contact::{BankRequisites, CompanyRequisites, Contact, ContactKind};
use crate::service::Session;
use crate::service::test_support::empty_vault;
use crate::usecases::household::contacts::{
    check_contact, contact_requisites_at, create_contact, dismiss_contact_duplicate,
    list_contact_duplicates, list_contact_overviews, update_contact,
};

fn romashka_requisites() -> CompanyRequisites {
    CompanyRequisites {
        country: "RU".into(),
        tax_id: "7701234560".into(),
        kpp: "770101001".into(),
        registration_number: "1157746123457".into(),
        legal_address: "Москва, ул. Покровка, д. 5".into(),
        bank: BankRequisites {
            account: "40702810938000012345".into(),
            bic: "044525225".into(),
            ..BankRequisites::default()
        },
        ..CompanyRequisites::default()
    }
}

fn romashka_draft(requisites: CompanyRequisites, changes_from: Option<&str>) -> ContactDraft {
    ContactDraft {
        name: "ООО «Ромашка»".into(),
        kind: ContactKind::Company,
        company: Some(CompanyDraft {
            client: true,
            requisites,
            changes_from: changes_from.map(str::to_string),
            docs_email: "docs@romashka.example".into(),
            ..CompanyDraft::default()
        }),
        ..ContactDraft::default()
    }
}

fn romashka(vault: &mut Session) -> Contact {
    create_contact(vault, romashka_draft(romashka_requisites(), None)).unwrap()
}

#[test]
fn a_company_is_created_with_its_profile() {
    let (_dir, mut vault) = empty_vault();
    let created = romashka(&mut vault);
    let profile = created.company.unwrap();
    assert!(profile.client);
    assert_eq!(profile.requisites.tax_id, "7701234560");
    assert!(profile.history.is_empty());
}

#[test]
fn a_person_draft_carries_no_profile() {
    let (_dir, mut vault) = empty_vault();
    let mut draft = romashka_draft(romashka_requisites(), None);
    draft.kind = ContactKind::Person;
    assert_eq!(create_contact(&mut vault, draft).unwrap().company, None);
}

#[test]
fn a_bad_inn_is_refused_with_its_code() {
    let (_dir, mut vault) = empty_vault();
    let mut requisites = romashka_requisites();
    requisites.tax_id = "7701234567".into();
    let refused = create_contact(&mut vault, romashka_draft(requisites, None)).unwrap_err();
    assert_eq!(refused.code(), "REQUISITE_CHECKSUM");
    assert!(vault.doc.contacts.is_empty());
}

#[test]
fn changed_requisites_keep_the_old_version_answerable_by_date() {
    let (_dir, mut vault) = empty_vault();
    let created = romashka(&mut vault);
    let mut moved = romashka_requisites();
    moved.legal_address = "Москва, ул. Мясницкая, д. 12, оф. 4".into();
    let saved = update_contact(
        &mut vault,
        &created.id,
        romashka_draft(moved, Some("2026-11-03")),
    )
    .unwrap();
    assert_eq!(saved.company.as_ref().unwrap().history.len(), 1);

    let issued = contact_requisites_at(&vault, &created.id, "2026-11-02")
        .unwrap()
        .unwrap();
    assert_eq!(
        issued.requisites.legal_address,
        "Москва, ул. Покровка, д. 5"
    );
    assert_eq!(issued.valid_until.as_deref(), Some("2026-11-02"));
    let now = contact_requisites_at(&vault, &created.id, "2026-11-27")
        .unwrap()
        .unwrap();
    assert!(now.current);
    let refused = update_contact(
        &mut vault,
        &created.id,
        romashka_draft(romashka_requisites(), Some("2026-10-01")),
    )
    .unwrap_err();
    assert_eq!(refused.code(), "REQUISITE_DATE");
}

#[test]
fn a_form_that_does_not_send_the_profile_keeps_it() {
    let (_dir, mut vault) = empty_vault();
    let created = romashka(&mut vault);
    let draft = ContactDraft {
        name: "ООО «Ромашка»".into(),
        kind: ContactKind::Company,
        note: "renamed note".into(),
        ..ContactDraft::default()
    };
    let saved = update_contact(&mut vault, &created.id, draft).unwrap();
    assert_eq!(saved.company, created.company);
    assert_eq!(saved.note, "renamed note");
}

#[test]
fn a_rebased_old_form_keeps_the_profile_too() {
    let (_dir, mut vault) = empty_vault();
    let created = romashka(&mut vault);
    let loaded = ContactDraft {
        name: created.name.clone(),
        kind: ContactKind::Company,
        ..ContactDraft::default()
    };
    let input = crate::usecases::money::rebase::rebase_contact_input(
        &vault.doc,
        UpdateContactInput {
            id: created.id.clone(),
            contact: ContactDraft {
                note: "edited".into(),
                ..loaded.clone()
            },
            base: Some(loaded),
        },
    )
    .unwrap();
    let saved = update_contact(&mut vault, &input.id, input.contact).unwrap();
    assert_eq!(saved.company, created.company);
    assert_eq!(saved.note, "edited");
}

#[test]
fn the_list_filters_by_role_and_missing() {
    let (_dir, mut vault) = empty_vault();
    romashka(&mut vault);
    let bare = ContactDraft {
        name: "Банк Точка".into(),
        kind: ContactKind::Company,
        company: Some(CompanyDraft {
            supplier: true,
            requisites: CompanyRequisites {
                country: "RU".into(),
                ..CompanyRequisites::default()
            },
            ..CompanyDraft::default()
        }),
        ..ContactDraft::default()
    };
    create_contact(&mut vault, bare).unwrap();
    let names = |filter: ContactFilter| -> Vec<String> {
        list_contact_overviews(&vault, &filter)
            .into_iter()
            .map(|row| row.name)
            .collect()
    };
    assert_eq!(
        names(ContactFilter {
            role: Some(ContactRole::Supplier),
            ..ContactFilter::default()
        }),
        ["Банк Точка"]
    );
    assert_eq!(
        names(ContactFilter {
            missing_only: true,
            ..ContactFilter::default()
        }),
        ["Банк Точка"]
    );
}

#[test]
fn a_contact_made_on_the_fly_is_offered_until_marked_apart() {
    let (_dir, mut vault) = empty_vault();
    let client = romashka(&mut vault);
    let fly = create_contact(
        &mut vault,
        ContactDraft {
            name: "Ромашка".into(),
            kind: ContactKind::Company,
            ..ContactDraft::default()
        },
    )
    .unwrap();
    let pairs = list_contact_duplicates(&vault);
    assert_eq!(pairs.len(), 1);
    assert_eq!(pairs[0].reason, DuplicateReason::SimilarName);
    dismiss_contact_duplicate(&mut vault, &fly.id, &client.id).unwrap();
    assert!(list_contact_duplicates(&vault).is_empty());
    let stored = |id: &str| {
        vault
            .doc
            .contacts
            .iter()
            .find(|contact| contact.id == id)
            .unwrap()
            .clone()
    };
    assert_eq!(
        stored(&client.id).not_duplicates,
        std::slice::from_ref(&fly.id)
    );
    assert_eq!(
        stored(&fly.id).not_duplicates,
        std::slice::from_ref(&client.id)
    );
    assert_eq!(
        dismiss_contact_duplicate(&mut vault, &fly.id, &fly.id)
            .unwrap_err()
            .code(),
        "INVALID_INPUT"
    );
}

#[test]
fn the_check_answers_without_writing() {
    let (_dir, vault) = empty_vault();
    let mut requisites = romashka_requisites();
    requisites.legal_address = String::new();
    requisites.kpp = "12".into();
    let check = check_contact(&romashka_draft(requisites, None));
    assert_eq!(check.problems.len(), 1);
    assert_eq!(check.missing.len(), 1);
    assert!(vault.doc.contacts.is_empty());
}

#[test]
fn a_person_gets_a_birthday_and_a_form_without_it_keeps_it() {
    use crate::model::contact::PersonProfile;
    let (_dir, mut vault) = empty_vault();
    let draft = ContactDraft {
        name: "Оля".into(),
        person: Some(PersonProfile {
            birthday: Some("1990-04-12".into()),
        }),
        ..ContactDraft::default()
    };
    let created = create_contact(&mut vault, draft).unwrap();
    assert_eq!(
        created.person.clone().unwrap().birthday.as_deref(),
        Some("1990-04-12")
    );
    let renamed = ContactDraft {
        name: "Ольга".into(),
        ..ContactDraft::default()
    };
    let updated = update_contact(&mut vault, &created.id, renamed).unwrap();
    assert_eq!(updated.person, created.person);
}

#[test]
fn an_exchanger_keeps_its_platform() {
    use crate::model::contact::ExchangerProfile;
    let (_dir, mut vault) = empty_vault();
    let draft = ContactDraft {
        name: "Ашот".into(),
        kind: ContactKind::Exchanger,
        exchanger: Some(ExchangerProfile {
            platform: " Bybit P2P ".into(),
            p2p: true,
        }),
        ..ContactDraft::default()
    };
    let created = create_contact(&mut vault, draft).unwrap();
    let exchanger = created.exchanger.unwrap();
    assert_eq!(exchanger.platform, "Bybit P2P");
    assert!(exchanger.p2p);
}
