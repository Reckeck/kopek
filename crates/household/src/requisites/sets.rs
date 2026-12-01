//! Country sets: which requisites the editor asks a company of a country for,
//! which of them «Дозаполнить» needs, and which a supplier needs on top to be
//! paid (spec «Typed contacts», «Country sets»; boards «fields by country» and
//! «12 Country pack»).

use kopek_base::requisite::RequisiteField;
use serde::{Deserialize, Serialize};

/// The group of countries that share one set of requisites.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RequisiteSet {
    Ru,
    Kz,
    By,
    Ge,
    Rs,
    Eu,
    /// The US and every country without a set of its own, or none chosen.
    #[default]
    Other,
}

/// EU members (ISO codes; Greece's VAT prefix is `EL`).
pub const EU_COUNTRIES: [&str; 27] = [
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT",
    "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK",
];

/// The set a country's requisites follow; the code is matched in any case.
pub fn requisite_set(country: &str) -> RequisiteSet {
    let code = country.trim().to_uppercase();
    match code.as_str() {
        "RU" => RequisiteSet::Ru,
        "KZ" => RequisiteSet::Kz,
        "BY" => RequisiteSet::By,
        "GE" => RequisiteSet::Ge,
        "RS" => RequisiteSet::Rs,
        _ if EU_COUNTRIES.contains(&code.as_str()) => RequisiteSet::Eu,
        _ => RequisiteSet::Other,
    }
}

/// One field of a set: the editor shows it; `required` puts an empty one in
/// «Дозаполнить» for a client or supplier. `supplier_required` marks the bank
/// details needed to pay; since 27.11 they are `required` for a client too.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FieldSpec {
    pub field: RequisiteField,
    pub required: bool,
    pub supplier_required: bool,
}

/// What `get_requisite_fields` answers: the set of a country and its fields,
/// in the editor's order. Name, signer, basis and the defaults are in every set.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RequisiteFieldSet {
    pub country: String,
    pub set: RequisiteSet,
    pub fields: Vec<FieldSpec>,
}

use RequisiteField::{
    Account, BeneficiaryCode, Bic, CorrespondentAccount, Country, Iban, Kpp, LegalAddress,
    RegistrationNumber, Swift, TaxId,
};

/// The fields a set asks for, in order.
pub fn asked_fields(set: RequisiteSet) -> &'static [RequisiteField] {
    match set {
        RequisiteSet::Ru => &[
            Country,
            TaxId,
            Kpp,
            RegistrationNumber,
            LegalAddress,
            Account,
            Bic,
            CorrespondentAccount,
        ],
        RequisiteSet::Kz => &[Country, TaxId, LegalAddress, Account, Bic, BeneficiaryCode],
        RequisiteSet::By => &[Country, TaxId, LegalAddress, Iban, Bic],
        RequisiteSet::Ge => &[Country, TaxId, LegalAddress, Iban, Swift],
        RequisiteSet::Rs => &[
            Country,
            TaxId,
            RegistrationNumber,
            LegalAddress,
            Account,
            Iban,
            Swift,
        ],
        RequisiteSet::Eu => &[
            Country,
            TaxId,
            RegistrationNumber,
            LegalAddress,
            Iban,
            Swift,
        ],
        RequisiteSet::Other => &[Country, TaxId, LegalAddress, Account, Swift],
    }
}

/// Required of a client or supplier. Russia's КПП and ОГРН depend on the
/// form (ИП or organisation) and are decided in `missing`.
pub fn required_fields(set: RequisiteSet) -> &'static [RequisiteField] {
    match set {
        RequisiteSet::Ru => &[Country, TaxId, RegistrationNumber, LegalAddress],
        RequisiteSet::Kz | RequisiteSet::By | RequisiteSet::Ge | RequisiteSet::Eu => {
            &[Country, TaxId, LegalAddress]
        }
        RequisiteSet::Rs => &[Country, TaxId, RegistrationNumber, LegalAddress],
        RequisiteSet::Other => &[Country, LegalAddress],
    }
}

/// The bank details of a set: needed to pay a supplier and printed on a
/// client's documents, so required of either role (owner 27.11).
pub fn bank_fields(set: RequisiteSet) -> &'static [RequisiteField] {
    match set {
        RequisiteSet::Ru => &[Account, Bic],
        RequisiteSet::Kz => &[Account, Bic, BeneficiaryCode],
        RequisiteSet::By => &[Iban, Bic],
        RequisiteSet::Ge | RequisiteSet::Eu => &[Iban, Swift],
        RequisiteSet::Rs => &[Account],
        RequisiteSet::Other => &[Account, Swift],
    }
}

/// The set of a country with its fields, for the editor.
pub fn field_set(country: &str) -> RequisiteFieldSet {
    let set = requisite_set(country);
    RequisiteFieldSet {
        country: country.trim().to_uppercase(),
        set,
        fields: asked_fields(set)
            .iter()
            .map(|field| FieldSpec {
                field: *field,
                // КПП is required of an organisation only; the editor marks it by the ИНН.
                required: required_fields(set).contains(field)
                    || bank_fields(set).contains(field)
                    || (set == RequisiteSet::Ru && *field == Kpp),
                supplier_required: bank_fields(set).contains(field),
            })
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn countries_map_to_their_sets() {
        assert_eq!(requisite_set("ru"), RequisiteSet::Ru);
        assert_eq!(requisite_set(" DE "), RequisiteSet::Eu);
        assert_eq!(requisite_set("GR"), RequisiteSet::Eu);
        assert_eq!(requisite_set("US"), RequisiteSet::Other);
        assert_eq!(requisite_set(""), RequisiteSet::Other);
    }

    #[test]
    fn every_required_field_is_asked() {
        for set in [
            RequisiteSet::Ru,
            RequisiteSet::Kz,
            RequisiteSet::By,
            RequisiteSet::Ge,
            RequisiteSet::Rs,
            RequisiteSet::Eu,
            RequisiteSet::Other,
        ] {
            for field in required_fields(set).iter().chain(bank_fields(set)) {
                assert!(asked_fields(set).contains(field), "{set:?} {field:?}");
            }
        }
    }

    #[test]
    fn the_eu_set_requires_the_vat_id_and_the_iban() {
        let fields = field_set("de");
        assert_eq!(fields.country, "DE");
        let spec = |wanted| {
            fields
                .fields
                .iter()
                .find(|spec| spec.field == wanted)
                .cloned()
                .unwrap()
        };
        assert!(spec(TaxId).required);
        assert!(spec(Iban).supplier_required);
        assert!(spec(Iban).required);
        assert!(!spec(RegistrationNumber).required);
    }
}
