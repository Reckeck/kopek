//! The fields of a company's requisites and what can be wrong with one: the
//! vocabulary of `Error::Requisite` and of the contact checks (spec «Typed
//! contacts»). Each problem has its own IPC code.

use serde::{Deserialize, Serialize};

/// One field of a company contact that a check or «Дозаполнить» names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RequisiteField {
    Country,
    TaxId,
    Kpp,
    RegistrationNumber,
    LegalAddress,
    Account,
    Iban,
    Bic,
    Swift,
    CorrespondentAccount,
    BeneficiaryCode,
    DocsEmail,
    RequisitesFrom,
}

impl RequisiteField {
    /// The snake_case name the IPC message and the TS type use.
    pub fn as_str(self) -> &'static str {
        match self {
            RequisiteField::Country => "country",
            RequisiteField::TaxId => "tax_id",
            RequisiteField::Kpp => "kpp",
            RequisiteField::RegistrationNumber => "registration_number",
            RequisiteField::LegalAddress => "legal_address",
            RequisiteField::Account => "account",
            RequisiteField::Iban => "iban",
            RequisiteField::Bic => "bic",
            RequisiteField::Swift => "swift",
            RequisiteField::CorrespondentAccount => "correspondent_account",
            RequisiteField::BeneficiaryCode => "beneficiary_code",
            RequisiteField::DocsEmail => "docs_email",
            RequisiteField::RequisitesFrom => "requisites_from",
        }
    }
}

/// Why a filled field is refused.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RequisiteProblem {
    /// Wrong length or characters for the country.
    Format,
    /// The control digits do not match.
    Checksum,
    /// The field disagrees with another one (КПП of an ИП, a VAT prefix of
    /// another country, a 15-digit ОГРНИП next to a 10-digit ИНН).
    Mismatch,
    /// The date the changed requisites take effect is before the current
    /// version, or not `YYYY-MM-DD`.
    Date,
}

/// A filled requisite that a save refuses: which field and why.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, thiserror::Error)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[error("{}: {}", field.as_str(), problem.text())]
pub struct RequisiteViolation {
    pub field: RequisiteField,
    pub problem: RequisiteProblem,
}

impl RequisiteProblem {
    pub fn code(self) -> &'static str {
        match self {
            RequisiteProblem::Format => "REQUISITE_FORMAT",
            RequisiteProblem::Checksum => "REQUISITE_CHECKSUM",
            RequisiteProblem::Mismatch => "REQUISITE_MISMATCH",
            RequisiteProblem::Date => "REQUISITE_DATE",
        }
    }

    fn text(self) -> &'static str {
        match self {
            RequisiteProblem::Format => "wrong format for the country",
            RequisiteProblem::Checksum => "the control digits do not match",
            RequisiteProblem::Mismatch => "does not agree with the other requisites",
            RequisiteProblem::Date => "the date is before the current requisites or not YYYY-MM-DD",
        }
    }
}

impl RequisiteViolation {
    pub fn new(field: RequisiteField, problem: RequisiteProblem) -> Self {
        Self { field, problem }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_message_starts_with_the_field_so_the_form_can_place_it() {
        let violation = RequisiteViolation::new(RequisiteField::TaxId, RequisiteProblem::Checksum);
        assert!(violation.to_string().starts_with("tax_id: "));
        assert_eq!(violation.problem.code(), "REQUISITE_CHECKSUM");
    }

    #[test]
    fn the_field_name_is_its_serde_name() {
        for field in [
            RequisiteField::Country,
            RequisiteField::RegistrationNumber,
            RequisiteField::RequisitesFrom,
        ] {
            assert_eq!(
                serde_json::to_value(field).unwrap(),
                serde_json::Value::String(field.as_str().into())
            );
        }
    }
}
