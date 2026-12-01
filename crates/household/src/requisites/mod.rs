//! Typed contacts: the business profile of a «Компания / ИП» — its country set,
//! the checks of its requisites, their dated history, «Дозаполнить», the
//! duplicates and the filtered list (spec «Typed contacts»). Pure rules over
//! the document; the writes are `usecases::household::contacts`.

pub mod check;
pub mod checksums;
pub mod duplicates;
pub mod missing;
pub mod sets;
pub mod versions;

#[cfg(test)]
mod checksums_props;

use kopek_base::error::{Error, Result};
use kopek_base::requisite::{RequisiteField, RequisiteViolation};
use kopek_model::{CompanyProfile, CompanyRequisites, Contact, ContactKind, DocumentDefaults};
use serde::{Deserialize, Serialize};

use check::{normalize_profile, profile_problems};
use missing::{contact_missing, profile_missing};
use versions::{VersionedPart, apply_version, parse_day};

/// The company part of a contact form. The history is not sent: the core
/// keeps it, and a changed `(name, requisites)` becomes a new version.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(default)]
pub struct CompanyDraft {
    pub client: bool,
    pub supplier: bool,
    pub requisites: CompanyRequisites,
    /// `YYYY-MM-DD` the changed requisites take effect («действует с»);
    /// `None` = today (UTC) on an edit, «always» on a new contact.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub changes_from: Option<String>,
    pub contact_person: String,
    pub docs_email: String,
    pub defaults: DocumentDefaults,
}

/// What `check_contact` finds in a form: every refused field and what a
/// client or supplier still lacks.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ContactCheck {
    pub problems: Vec<RequisiteViolation>,
    pub missing: Vec<RequisiteField>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum ContactRole {
    Client,
    Supplier,
}

/// The chips of the contacts list. Every condition that is set must hold.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(default)]
pub struct ContactFilter {
    #[cfg_attr(feature = "ts", ts(optional))]
    pub kind: Option<ContactKind>,
    /// «Клиенты» / «Поставщики»: companies with that role.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub role: Option<ContactRole>,
    /// «Дозаполнить»: only contacts that lack a required field.
    pub missing_only: bool,
    /// Archived contacts are left out unless asked for.
    pub include_archived: bool,
}

/// One row of the contacts list with the company columns (Страна, ИНН/VAT)
/// and what it lacks.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ContactOverview {
    pub contact_id: String,
    pub name: String,
    pub kind: ContactKind,
    pub group: String,
    pub archived: bool,
    /// Empty for a person or an exchanger.
    pub country: String,
    pub tax_id: String,
    pub client: bool,
    pub supplier: bool,
    pub missing: Vec<RequisiteField>,
}

fn first_problem(problems: Vec<RequisiteViolation>) -> Result<()> {
    match problems.into_iter().next() {
        Some(violation) => Err(Error::Requisite(violation)),
        None => Ok(()),
    }
}

/// The profile a draft gives a contact. `stored` is the contact as it is (an
/// edit) or `None` (a new one). A draft without a company section keeps what
/// is stored; a draft of another kind keeps the stored profile too.
pub fn plan_company(
    stored: Option<&Contact>,
    kind: ContactKind,
    name: &str,
    draft: Option<CompanyDraft>,
    now: &str,
) -> Result<Option<CompanyProfile>> {
    let kept = stored.and_then(|contact| contact.company.clone());
    let Some(draft) = draft.filter(|_| kind == ContactKind::Company) else {
        return Ok(kept);
    };
    let mut fresh = CompanyProfile {
        client: draft.client,
        supplier: draft.supplier,
        requisites: draft.requisites,
        contact_person: draft.contact_person,
        docs_email: draft.docs_email,
        defaults: draft.defaults,
        ..CompanyProfile::default()
    };
    normalize_profile(&mut fresh);
    first_problem(profile_problems(&fresh))?;
    let changes_from = draft
        .changes_from
        .map(|day| day.trim().to_string())
        .filter(|day| !day.is_empty());
    let Some(stored) = stored else {
        if let Some(day) = &changes_from {
            parse_day(day)?;
        }
        fresh.requisites_from = changes_from;
        return Ok(Some(fresh));
    };
    let mut profile = kept.unwrap_or_default();
    let from = changes_from.unwrap_or_else(|| now.get(..10).unwrap_or(now).to_string());
    apply_version(
        &mut profile,
        &stored.name,
        VersionedPart {
            name,
            requisites: &fresh.requisites,
        },
        &from,
        now,
    )?;
    Ok(Some(CompanyProfile {
        requisites: profile.requisites,
        requisites_from: profile.requisites_from,
        history: profile.history,
        ..fresh
    }))
}

/// Every problem and the missing fields of a form, without writing.
pub fn check_company_draft(kind: ContactKind, draft: Option<&CompanyDraft>) -> ContactCheck {
    let Some(draft) = draft.filter(|_| kind == ContactKind::Company) else {
        return ContactCheck::default();
    };
    let mut profile = CompanyProfile {
        client: draft.client,
        supplier: draft.supplier,
        requisites: draft.requisites.clone(),
        docs_email: draft.docs_email.clone(),
        ..CompanyProfile::default()
    };
    normalize_profile(&mut profile);
    let mut problems = profile_problems(&profile);
    if let Some(day) = draft
        .changes_from
        .as_deref()
        .filter(|day| !day.trim().is_empty())
        && let Err(Error::Requisite(violation)) = parse_day(day)
    {
        problems.push(violation);
    }
    ContactCheck {
        problems,
        missing: profile_missing(&profile),
    }
}

fn has_role(contact: &Contact, role: ContactRole) -> bool {
    contact.kind == ContactKind::Company
        && contact.company.as_ref().is_some_and(|profile| match role {
            ContactRole::Client => profile.client,
            ContactRole::Supplier => profile.supplier,
        })
}

/// The rows of the contacts list that pass the filter, in the stored order.
pub fn contact_overviews(contacts: &[Contact], filter: &ContactFilter) -> Vec<ContactOverview> {
    contacts
        .iter()
        .filter(|contact| filter.include_archived || !contact.archived)
        .filter(|contact| filter.kind.is_none_or(|kind| contact.kind == kind))
        .filter(|contact| filter.role.is_none_or(|role| has_role(contact, role)))
        .map(|contact| {
            let company = contact
                .company
                .as_ref()
                .filter(|_| contact.kind == ContactKind::Company);
            ContactOverview {
                contact_id: contact.id.clone(),
                name: contact.name.clone(),
                kind: contact.kind,
                group: contact.group.clone(),
                archived: contact.archived,
                country: company
                    .map(|profile| profile.requisites.country.clone())
                    .unwrap_or_default(),
                tax_id: company
                    .map(|profile| profile.requisites.tax_id.clone())
                    .unwrap_or_default(),
                client: company.is_some_and(|profile| profile.client),
                supplier: company.is_some_and(|profile| profile.supplier),
                missing: contact_missing(contact),
            }
        })
        .filter(|row| !filter.missing_only || !row.missing.is_empty())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_base::requisite::RequisiteProblem;
    use kopek_model::BankRequisites;
    use pretty_assertions::assert_eq;

    fn romashka() -> CompanyDraft {
        CompanyDraft {
            client: true,
            requisites: CompanyRequisites {
                country: "ru".into(),
                tax_id: "7701 234560".into(),
                kpp: "770101001".into(),
                registration_number: "1157746123457".into(),
                legal_address: " Москва, ул. Мясницкая, д. 12, оф. 4 ".into(),
                bank: BankRequisites {
                    account: "40702810938000012345".into(),
                    bic: "044525225".into(),
                    ..BankRequisites::default()
                },
                ..CompanyRequisites::default()
            },
            docs_email: "docs@romashka.example".into(),
            ..CompanyDraft::default()
        }
    }

    fn stored(profile: Option<CompanyProfile>) -> Contact {
        Contact {
            id: "romashka".into(),
            name: "ООО «Ромашка»".into(),
            kind: ContactKind::Company,
            company: profile,
            ..Contact::default()
        }
    }

    #[test]
    fn a_new_company_is_normalised_and_checked() {
        let profile = plan_company(
            None,
            ContactKind::Company,
            "ООО «Ромашка»",
            Some(romashka()),
            "2026-11-27T10:00:00Z",
        )
        .unwrap()
        .unwrap();
        assert_eq!(profile.requisites.country, "RU");
        assert_eq!(profile.requisites.tax_id, "7701234560");
        assert_eq!(
            profile.requisites.legal_address,
            "Москва, ул. Мясницкая, д. 12, оф. 4"
        );
        assert_eq!(profile.requisites_from, None);
        assert!(profile.client);
    }

    #[test]
    fn a_bad_checksum_refuses_the_save_naming_the_field() {
        let mut draft = romashka();
        draft.requisites.tax_id = "7701234567".into();
        let refused =
            plan_company(None, ContactKind::Company, "Р", Some(draft), "now").unwrap_err();
        assert_eq!(refused.code(), "REQUISITE_CHECKSUM");
        assert!(refused.to_string().starts_with("tax_id: "));
    }

    #[test]
    fn a_draft_without_a_company_section_keeps_the_stored_profile() {
        let kept = CompanyProfile {
            client: true,
            ..CompanyProfile::default()
        };
        let contact = stored(Some(kept.clone()));
        let profile = plan_company(
            Some(&contact),
            ContactKind::Company,
            "ООО «Ромашка»",
            None,
            "now",
        )
        .unwrap();
        assert_eq!(profile, Some(kept.clone()));
        // A kind switch keeps it as well.
        let profile = plan_company(
            Some(&contact),
            ContactKind::Person,
            "Ромашка",
            Some(romashka()),
            "now",
        )
        .unwrap();
        assert_eq!(profile, Some(kept));
    }

    #[test]
    fn an_edit_of_the_requisites_makes_a_version_from_its_date() {
        let first = plan_company(
            None,
            ContactKind::Company,
            "ООО «Ромашка»",
            Some(romashka()),
            "now",
        )
        .unwrap();
        let contact = stored(first);
        let mut draft = romashka();
        draft.requisites.legal_address = "Москва, ул. Покровка, д. 5".into();
        draft.changes_from = Some("2026-11-03".into());
        draft.supplier = true;
        let profile = plan_company(
            Some(&contact),
            ContactKind::Company,
            "ООО «Ромашка»",
            Some(draft),
            "2026-11-27T10:00:00Z",
        )
        .unwrap()
        .unwrap();
        assert_eq!(profile.history.len(), 1);
        assert_eq!(profile.requisites_from.as_deref(), Some("2026-11-03"));
        assert!(profile.supplier, "the roles are taken from the draft");
        assert_eq!(profile.history[0].replaced_at, "2026-11-27T10:00:00Z");
    }

    #[test]
    fn an_edit_without_a_date_starts_today() {
        let contact = stored(
            plan_company(
                None,
                ContactKind::Company,
                "ООО «Ромашка»",
                Some(romashka()),
                "now",
            )
            .unwrap(),
        );
        let mut draft = romashka();
        draft.requisites.kpp = "770901001".into();
        let profile = plan_company(
            Some(&contact),
            ContactKind::Company,
            "ООО «Ромашка»",
            Some(draft),
            "2026-11-27T10:00:00Z",
        )
        .unwrap()
        .unwrap();
        assert_eq!(profile.requisites_from.as_deref(), Some("2026-11-27"));
    }

    #[test]
    fn the_check_lists_every_problem_and_what_is_missing() {
        let mut draft = romashka();
        draft.requisites.tax_id = "7701234567".into();
        draft.requisites.kpp = "77".into();
        draft.requisites.legal_address = String::new();
        draft.changes_from = Some("3 ноября".into());
        let check = check_company_draft(ContactKind::Company, Some(&draft));
        let fields: Vec<_> = check
            .problems
            .iter()
            .map(|problem| (problem.field, problem.problem))
            .collect();
        assert_eq!(
            fields,
            vec![
                (RequisiteField::TaxId, RequisiteProblem::Checksum),
                (RequisiteField::Kpp, RequisiteProblem::Format),
                (RequisiteField::RequisitesFrom, RequisiteProblem::Date),
            ]
        );
        assert_eq!(check.missing, vec![RequisiteField::LegalAddress]);
        assert_eq!(
            check_company_draft(ContactKind::Person, Some(&draft)),
            ContactCheck::default()
        );
    }

    #[test]
    fn the_list_filters_by_kind_role_missing_and_archive() {
        let client = stored(
            plan_company(
                None,
                ContactKind::Company,
                "ООО «Ромашка»",
                Some(romashka()),
                "now",
            )
            .unwrap(),
        );
        let mut bare_supplier = stored(Some(CompanyProfile {
            supplier: true,
            ..CompanyProfile::default()
        }));
        bare_supplier.id = "bank".into();
        let person = Contact {
            id: "oleg".into(),
            kind: ContactKind::Person,
            ..Contact::default()
        };
        let mut gone = person.clone();
        gone.id = "gone".into();
        gone.archived = true;
        let all = [client, bare_supplier, person, gone];
        let ids = |filter: ContactFilter| -> Vec<String> {
            contact_overviews(&all, &filter)
                .into_iter()
                .map(|row| row.contact_id)
                .collect()
        };
        assert_eq!(ids(ContactFilter::default()), ["romashka", "bank", "oleg"]);
        assert_eq!(
            ids(ContactFilter {
                role: Some(ContactRole::Client),
                ..ContactFilter::default()
            }),
            ["romashka"]
        );
        assert_eq!(
            ids(ContactFilter {
                missing_only: true,
                ..ContactFilter::default()
            }),
            ["bank"]
        );
        assert_eq!(
            ids(ContactFilter {
                kind: Some(ContactKind::Person),
                include_archived: true,
                ..ContactFilter::default()
            }),
            ["oleg", "gone"]
        );
        let row = &contact_overviews(&all, &ContactFilter::default())[0];
        assert_eq!(
            (row.country.as_str(), row.tax_id.as_str()),
            ("RU", "7701234560")
        );
    }
}
