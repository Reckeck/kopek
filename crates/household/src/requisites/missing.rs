//! «Дозаполнить»: the required requisites a client or supplier still lacks
//! (spec «Typed contacts», «Дозаполнить»). The bank details count for a client
//! too (owner 27.11): documents carry them both ways.

use kopek_base::requisite::RequisiteField;
use kopek_model::{CompanyProfile, CompanyRequisites, Contact, ContactKind};

use super::sets::{RequisiteSet, bank_fields, required_fields, requisite_set};

pub(crate) fn value_of(requisites: &CompanyRequisites, field: RequisiteField) -> &str {
    let bank = &requisites.bank;
    match field {
        RequisiteField::Country => &requisites.country,
        RequisiteField::TaxId => &requisites.tax_id,
        RequisiteField::Kpp => &requisites.kpp,
        RequisiteField::RegistrationNumber => &requisites.registration_number,
        RequisiteField::LegalAddress => &requisites.legal_address,
        RequisiteField::Account => &bank.account,
        RequisiteField::Iban => &bank.iban,
        RequisiteField::Bic => &bank.bic,
        RequisiteField::Swift => &bank.swift,
        RequisiteField::CorrespondentAccount => &bank.correspondent_account,
        RequisiteField::BeneficiaryCode => &bank.beneficiary_code,
        RequisiteField::DocsEmail | RequisiteField::RequisitesFrom => "",
    }
}

/// The empty required fields of a profile, in the set's order. Only a client
/// or a supplier has any: a company without a role is a plain counterparty.
pub fn profile_missing(profile: &CompanyProfile) -> Vec<RequisiteField> {
    if !profile.client && !profile.supplier {
        return Vec::new();
    }
    let requisites = &profile.requisites;
    let set = requisite_set(&requisites.country);
    let mut wanted: Vec<RequisiteField> = required_fields(set).to_vec();
    // An organisation (10-digit ИНН, or none yet) has a КПП; an ИП does not.
    if set == RequisiteSet::Ru && requisites.tax_id.len() != 12 {
        wanted.insert(2, RequisiteField::Kpp);
    }
    wanted.extend_from_slice(bank_fields(set));
    wanted
        .into_iter()
        .filter(|field| value_of(requisites, *field).trim().is_empty())
        .collect()
}

/// What a contact lacks: nothing unless it is a company with a role. A company
/// written before typed contacts reads as an empty profile without a role.
pub fn contact_missing(contact: &Contact) -> Vec<RequisiteField> {
    match (&contact.kind, &contact.company) {
        (ContactKind::Company, Some(profile)) => profile_missing(profile),
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use pretty_assertions::assert_eq;

    fn client(country: &str) -> CompanyProfile {
        CompanyProfile {
            client: true,
            requisites: CompanyRequisites {
                country: country.into(),
                ..CompanyRequisites::default()
            },
            ..CompanyProfile::default()
        }
    }

    #[test]
    fn a_company_without_a_role_lacks_nothing() {
        assert_eq!(profile_missing(&CompanyProfile::default()), vec![]);
    }

    #[test]
    fn a_russian_client_needs_inn_kpp_ogrn_and_address() {
        use RequisiteField::*;
        assert_eq!(
            profile_missing(&client("RU")),
            vec![TaxId, Kpp, RegistrationNumber, LegalAddress, Account, Bic]
        );
        let mut entrepreneur = client("RU");
        entrepreneur.requisites.tax_id = "500100732259".into();
        entrepreneur.requisites.bank.account = "40702810938000012345".into();
        entrepreneur.requisites.bank.bic = "044525225".into();
        assert_eq!(
            profile_missing(&entrepreneur),
            vec![RegistrationNumber, LegalAddress]
        );
    }

    #[test]
    fn a_client_without_bank_details_is_missing_them_too() {
        use RequisiteField::*;
        assert_eq!(
            profile_missing(&client("DE")),
            vec![TaxId, LegalAddress, Iban, Swift]
        );
    }

    #[test]
    fn a_supplier_also_needs_the_bank_details_of_its_set() {
        use RequisiteField::*;
        let mut supplier = client("DE");
        supplier.client = false;
        supplier.supplier = true;
        assert_eq!(
            profile_missing(&supplier),
            vec![TaxId, LegalAddress, Iban, Swift]
        );
    }

    #[test]
    fn no_country_is_missing_too_and_falls_back_to_the_general_set() {
        use RequisiteField::*;
        assert_eq!(
            profile_missing(&client("")),
            vec![Country, LegalAddress, Account, Swift]
        );
    }

    #[test]
    fn only_a_company_contact_counts() {
        let person = Contact {
            kind: ContactKind::Person,
            company: Some(client("RU")),
            ..Contact::default()
        };
        assert_eq!(contact_missing(&person), vec![]);
        let company = Contact {
            kind: ContactKind::Company,
            ..person
        };
        assert_eq!(contact_missing(&company).len(), 6);
    }
}
