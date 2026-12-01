//! Normalising and checking a company's requisites by its country set (spec
//! «Typed contacts», «Validation»). An empty field is never a problem here;
//! what a client or supplier still lacks is `missing`.

use kopek_base::requisite::{RequisiteField, RequisiteProblem, RequisiteViolation};
use kopek_model::{CompanyProfile, CompanyRequisites};

use super::checksums::{
    correspondent_account_ok, iban_ok, inn_ok, kz_bin_ok, ogrn_ok, rs_pib_ok, settlement_account_ok,
};
use super::sets::{RequisiteSet, requisite_set};

use RequisiteField as Field;
use RequisiteProblem::{Checksum, Format, Mismatch};

fn squeeze(value: &str) -> String {
    value.split_whitespace().collect::<String>().to_uppercase()
}

fn tidy(value: &mut String) {
    *value = value.trim().to_string();
}

fn all_digits(value: &str, lengths: &[usize]) -> bool {
    lengths.contains(&value.len()) && value.chars().all(|symbol| symbol.is_ascii_digit())
}

/// Trimmed text, numbers without spaces, codes in upper case. A Russian
/// registration number loses its spaces; a German one keeps them («HRB 123456 B»).
pub fn normalize_requisites(requisites: &mut CompanyRequisites) {
    requisites.country = squeeze(&requisites.country);
    requisites.tax_id = squeeze(&requisites.tax_id);
    requisites.kpp = squeeze(&requisites.kpp);
    if requisite_set(&requisites.country) == RequisiteSet::Ru {
        requisites.registration_number = squeeze(&requisites.registration_number);
    } else {
        tidy(&mut requisites.registration_number);
    }
    for text in [
        &mut requisites.legal_address,
        &mut requisites.signer,
        &mut requisites.basis,
        &mut requisites.bank.bank_name,
        &mut requisites.bank.correspondent_bank,
    ] {
        tidy(text);
    }
    let bank = &mut requisites.bank;
    for code in [
        &mut bank.account,
        &mut bank.iban,
        &mut bank.bic,
        &mut bank.swift,
        &mut bank.correspondent_account,
        &mut bank.beneficiary_code,
    ] {
        *code = squeeze(code);
    }
}

/// The whole profile tidied: requisites as above, the e-mail and the people
/// trimmed, the currency lower case.
pub fn normalize_profile(profile: &mut CompanyProfile) {
    normalize_requisites(&mut profile.requisites);
    tidy(&mut profile.contact_person);
    tidy(&mut profile.docs_email);
    tidy(&mut profile.defaults.language);
    tidy(&mut profile.defaults.template);
    profile.defaults.currency = profile
        .defaults
        .currency
        .take()
        .map(|currency| currency.trim().to_lowercase())
        .filter(|currency| !currency.is_empty());
}

struct Report(Vec<RequisiteViolation>);

impl Report {
    fn flag(&mut self, field: Field, problem: RequisiteProblem) {
        self.0.push(RequisiteViolation::new(field, problem));
    }

    /// Format first: a value of the wrong shape is not also a checksum problem.
    fn number(&mut self, field: Field, value: &str, shape: bool, control: impl Fn(&str) -> bool) {
        if value.is_empty() {
            return;
        }
        if !shape {
            self.flag(field, Format);
        } else if !control(value) {
            self.flag(field, Checksum);
        }
    }
}

fn swift_shaped(value: &str) -> bool {
    let chars: Vec<char> = value.chars().collect();
    matches!(chars.len(), 8 | 11)
        && chars[..6].iter().all(char::is_ascii_uppercase)
        && chars[6..].iter().all(char::is_ascii_alphanumeric)
}

fn iban_shaped(value: &str) -> bool {
    let chars: Vec<char> = value.chars().collect();
    (15..=34).contains(&chars.len())
        && chars[..2].iter().all(char::is_ascii_uppercase)
        && chars[2..4].iter().all(char::is_ascii_digit)
        && chars.iter().all(char::is_ascii_alphanumeric)
}

/// The VAT prefix of an EU country: its ISO code, Greece's is `EL`.
fn vat_prefix(country: &str) -> &str {
    if country == "GR" { "EL" } else { country }
}

fn vat_body_ok(country: &str, body: &str) -> bool {
    let alnum = body.chars().all(|symbol| symbol.is_ascii_alphanumeric());
    match country {
        "DE" | "PT" | "EE" | "EL" | "GR" => all_digits(body, &[9]),
        "AT" => body.len() == 9 && body.starts_with('U') && all_digits(&body[1..], &[8]),
        "FR" => alnum && body.len() == 11 && all_digits(&body[2..], &[9]),
        "NL" => alnum && body.len() == 12 && body.as_bytes()[9] == b'B',
        "IT" | "LV" | "HR" => all_digits(body, &[11]),
        "PL" | "SK" => all_digits(body, &[10]),
        "BE" => all_digits(body, &[10]),
        "DK" | "FI" | "HU" | "LU" | "MT" | "SI" => all_digits(body, &[8]),
        "SE" => all_digits(body, &[12]),
        _ => alnum && (2..=13).contains(&body.len()),
    }
}

fn check_ru(requisites: &CompanyRequisites, report: &mut Report) {
    let tax = requisites.tax_id.as_str();
    report.number(Field::TaxId, tax, all_digits(tax, &[10, 12]), inn_ok);
    let kpp = requisites.kpp.as_str();
    if !kpp.is_empty() {
        let bytes = kpp.as_bytes();
        let shaped = bytes.len() == 9
            && bytes[..4].iter().all(u8::is_ascii_digit)
            && bytes[4..6].iter().all(u8::is_ascii_alphanumeric)
            && bytes[6..].iter().all(u8::is_ascii_digit);
        if !shaped {
            report.flag(Field::Kpp, Format);
        } else if tax.len() == 12 {
            // An ИП has no КПП.
            report.flag(Field::Kpp, Mismatch);
        }
    }
    let registration = requisites.registration_number.as_str();
    let before = report.0.len();
    report.number(
        Field::RegistrationNumber,
        registration,
        all_digits(registration, &[13, 15]),
        ogrn_ok,
    );
    let tax_fits = matches!((tax.len(), registration.len()), (10, 13) | (12, 15));
    let tax_shaped = all_digits(tax, &[10, 12]);
    if report.0.len() == before && !registration.is_empty() && tax_shaped && !tax_fits {
        report.flag(Field::RegistrationNumber, Mismatch);
    }
    let bank = &requisites.bank;
    let bic_ok = all_digits(&bank.bic, &[9]) && bank.bic.starts_with("04");
    if !bank.bic.is_empty() && !bic_ok {
        report.flag(Field::Bic, Format);
    }
    for (field, value, control) in [
        (
            Field::Account,
            &bank.account,
            settlement_account_ok as fn(&str, &str) -> bool,
        ),
        (
            Field::CorrespondentAccount,
            &bank.correspondent_account,
            correspondent_account_ok,
        ),
    ] {
        // The key needs the БИК; without a valid one only the shape is checked.
        report.number(field, value, all_digits(value, &[20]), |account| {
            !bic_ok || control(&bank.bic, account)
        });
    }
}

fn check_iban_country(requisites: &CompanyRequisites, report: &mut Report) {
    let iban = &requisites.bank.iban;
    if iban_shaped(iban) && !iban.starts_with(&requisites.country) {
        report.flag(Field::Iban, Mismatch);
    }
}

fn check_set(requisites: &CompanyRequisites, report: &mut Report) {
    let tax = requisites.tax_id.as_str();
    let bank = &requisites.bank;
    match requisite_set(&requisites.country) {
        RequisiteSet::Ru => check_ru(requisites, report),
        RequisiteSet::Kz => {
            report.number(Field::TaxId, tax, all_digits(tax, &[12]), kz_bin_ok);
            // ИИК is a Kazakh IBAN.
            let account = bank.account.as_str();
            let shaped = iban_shaped(account) && account.starts_with("KZ") && account.len() == 20;
            report.number(Field::Account, account, shaped, iban_ok);
            if !bank.beneficiary_code.is_empty() && !all_digits(&bank.beneficiary_code, &[2]) {
                report.flag(Field::BeneficiaryCode, Format);
            }
            if !bank.bic.is_empty() && !swift_shaped(&bank.bic) {
                report.flag(Field::Bic, Format);
            }
        }
        RequisiteSet::By => {
            let shaped = tax.len() == 9 && tax.chars().all(|symbol| symbol.is_ascii_alphanumeric());
            report.number(Field::TaxId, tax, shaped, |_| true);
            if !bank.bic.is_empty() && !swift_shaped(&bank.bic) {
                report.flag(Field::Bic, Format);
            }
            check_iban_country(requisites, report);
        }
        RequisiteSet::Ge => {
            report.number(Field::TaxId, tax, all_digits(tax, &[9, 11]), |_| true);
            check_iban_country(requisites, report);
        }
        RequisiteSet::Rs => {
            report.number(Field::TaxId, tax, all_digits(tax, &[9]), rs_pib_ok);
            let registration = requisites.registration_number.as_str();
            report.number(
                Field::RegistrationNumber,
                registration,
                all_digits(registration, &[8]),
                |_| true,
            );
            let account = bank.account.replace('-', "");
            report.number(
                Field::Account,
                &account,
                all_digits(&account, &[18]),
                |_| true,
            );
        }
        RequisiteSet::Eu => {
            if !tax.is_empty() {
                let prefix = vat_prefix(&requisites.country);
                match tax.get(..2) {
                    Some(head) if head == prefix => {
                        if !vat_body_ok(&requisites.country, &tax[2..]) {
                            report.flag(Field::TaxId, Format);
                        }
                    }
                    Some(head) if head.chars().all(|symbol| symbol.is_ascii_uppercase()) => {
                        report.flag(Field::TaxId, Mismatch);
                    }
                    _ => report.flag(Field::TaxId, Format),
                }
            }
        }
        RequisiteSet::Other => {
            if requisites.country == "US" && !tax.is_empty() {
                let digits = tax.replace('-', "");
                let dash_ok = !tax.contains('-') || tax.find('-') == Some(2);
                if !(all_digits(&digits, &[9]) && dash_ok && tax.matches('-').count() <= 1) {
                    report.flag(Field::TaxId, Format);
                }
            }
        }
    }
}

/// Every problem of the filled fields; empty when the requisites may be saved.
/// Call on normalised requisites.
pub fn requisite_problems(requisites: &CompanyRequisites) -> Vec<RequisiteViolation> {
    let mut report = Report(Vec::new());
    let country = requisites.country.as_str();
    if !country.is_empty()
        && !(country.len() == 2 && country.chars().all(|symbol| symbol.is_ascii_uppercase()))
    {
        report.flag(Field::Country, Format);
        return report.0;
    }
    check_set(requisites, &mut report);
    let bank = &requisites.bank;
    report.number(Field::Iban, &bank.iban, iban_shaped(&bank.iban), iban_ok);
    if !bank.swift.is_empty() && !swift_shaped(&bank.swift) {
        report.flag(Field::Swift, Format);
    }
    report.0
}

/// The problems of a whole profile: its requisites and the documents e-mail.
pub fn profile_problems(profile: &CompanyProfile) -> Vec<RequisiteViolation> {
    let mut problems = requisite_problems(&profile.requisites);
    let email = profile.docs_email.as_str();
    let email_ok = email
        .split_once('@')
        .is_some_and(|(user, host)| !user.is_empty() && host.contains('.') && !host.contains('@'));
    if !email.is_empty() && (!email_ok || email.contains(char::is_whitespace)) {
        problems.push(RequisiteViolation::new(Field::DocsEmail, Format));
    }
    problems
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_model::BankRequisites;
    use pretty_assertions::assert_eq;

    fn ru() -> CompanyRequisites {
        CompanyRequisites {
            country: "RU".into(),
            tax_id: "7707083893".into(),
            kpp: "773601001".into(),
            registration_number: "1027700132195".into(),
            legal_address: "Москва, ул. Вавилова, 19".into(),
            bank: BankRequisites {
                bank_name: "Сбербанк".into(),
                bic: "044525225".into(),
                correspondent_account: "30101810400000000225".into(),
                ..BankRequisites::default()
            },
            ..CompanyRequisites::default()
        }
    }

    fn problems_of(requisites: CompanyRequisites) -> Vec<(Field, RequisiteProblem)> {
        let mut requisites = requisites;
        normalize_requisites(&mut requisites);
        requisite_problems(&requisites)
            .into_iter()
            .map(|violation| (violation.field, violation.problem))
            .collect()
    }

    #[test]
    fn full_russian_requisites_pass() {
        assert_eq!(problems_of(ru()), vec![]);
    }

    #[test]
    fn empty_requisites_pass_they_are_only_missing() {
        assert_eq!(problems_of(CompanyRequisites::default()), vec![]);
    }

    #[test]
    fn spaces_inside_numbers_are_dropped_and_codes_upper_cased() {
        let mut requisites = ru();
        requisites.country = " ru ".into();
        requisites.tax_id = "7707 083 893".into();
        requisites.bank.iban = "de89 3704 0044 0532 0130 00".into();
        normalize_requisites(&mut requisites);
        assert_eq!(requisites.country, "RU");
        assert_eq!(requisites.tax_id, "7707083893");
        assert_eq!(requisites.bank.iban, "DE89370400440532013000");
    }

    #[test]
    fn a_wrong_inn_is_a_format_or_checksum_problem() {
        let wrong = |tax: &str| CompanyRequisites {
            tax_id: tax.into(),
            ..ru()
        };
        assert_eq!(problems_of(wrong("77070838")), vec![(Field::TaxId, Format)]);
        assert_eq!(
            problems_of(wrong("7707083894")),
            vec![(Field::TaxId, Checksum)]
        );
    }

    #[test]
    fn an_individual_entrepreneur_has_no_kpp_and_a_15_digit_ogrnip() {
        let entrepreneur = CompanyRequisites {
            tax_id: "500100732259".into(),
            ..ru()
        };
        assert_eq!(
            problems_of(entrepreneur),
            vec![
                (Field::Kpp, Mismatch),
                (Field::RegistrationNumber, Mismatch)
            ]
        );
        let entrepreneur = CompanyRequisites {
            tax_id: "500100732259".into(),
            kpp: String::new(),
            registration_number: "304500116000157".into(),
            ..ru()
        };
        assert_eq!(problems_of(entrepreneur), vec![]);
    }

    #[test]
    fn a_settlement_account_is_checked_against_the_bic() {
        let mut requisites = ru();
        requisites.bank.account = "40702810938000012346".into();
        assert_eq!(problems_of(requisites), vec![(Field::Account, Checksum)]);
        let mut requisites = ru();
        requisites.bank.bic = "123".into();
        requisites.bank.correspondent_account = String::new();
        assert_eq!(problems_of(requisites), vec![(Field::Bic, Format)]);
    }

    #[test]
    fn an_eu_vat_id_carries_its_country_prefix() {
        let eu = |country: &str, tax: &str| CompanyRequisites {
            country: country.into(),
            tax_id: tax.into(),
            registration_number: "HRB 123456 B".into(),
            ..CompanyRequisites::default()
        };
        assert_eq!(problems_of(eu("DE", "DE123456789")), vec![]);
        assert_eq!(problems_of(eu("GR", "EL123456789")), vec![]);
        assert_eq!(
            problems_of(eu("DE", "FR123456789")),
            vec![(Field::TaxId, Mismatch)]
        );
        assert_eq!(
            problems_of(eu("DE", "DE12345")),
            vec![(Field::TaxId, Format)]
        );
        assert_eq!(
            problems_of(eu("DE", "123456789")),
            vec![(Field::TaxId, Format)]
        );
    }

    #[test]
    fn iban_and_swift_are_checked_in_every_set() {
        let mut requisites = CompanyRequisites {
            country: "DE".into(),
            ..CompanyRequisites::default()
        };
        requisites.bank.iban = "DE89370400440532013001".into();
        requisites.bank.swift = "COBADEFF".into();
        assert_eq!(
            problems_of(requisites.clone()),
            vec![(Field::Iban, Checksum)]
        );
        requisites.bank.iban = "DE89370400440532013000".into();
        requisites.bank.swift = "COBA1".into();
        assert_eq!(problems_of(requisites), vec![(Field::Swift, Format)]);
    }

    #[test]
    fn a_belarusian_iban_must_be_from_belarus() {
        let mut requisites = CompanyRequisites {
            country: "BY".into(),
            tax_id: "190000001".into(),
            ..CompanyRequisites::default()
        };
        requisites.bank.iban = "DE89370400440532013000".into();
        assert_eq!(problems_of(requisites), vec![(Field::Iban, Mismatch)]);
    }

    #[test]
    fn a_us_ein_is_nine_digits_with_an_optional_dash() {
        let us = |tax: &str| CompanyRequisites {
            country: "US".into(),
            tax_id: tax.into(),
            ..CompanyRequisites::default()
        };
        assert_eq!(problems_of(us("12-3456789")), vec![]);
        assert_eq!(problems_of(us("123456789")), vec![]);
        assert_eq!(problems_of(us("1-23456789")), vec![(Field::TaxId, Format)]);
    }

    #[test]
    fn a_country_must_be_two_letters() {
        let requisites = CompanyRequisites {
            country: "Russia".into(),
            ..CompanyRequisites::default()
        };
        assert_eq!(problems_of(requisites), vec![(Field::Country, Format)]);
    }

    #[test]
    fn the_documents_email_needs_a_user_and_a_host() {
        let mut profile = CompanyProfile {
            docs_email: "docs@romashka.example".into(),
            ..CompanyProfile::default()
        };
        assert!(profile_problems(&profile).is_empty());
        profile.docs_email = "docs.romashka".into();
        assert_eq!(
            profile_problems(&profile),
            vec![RequisiteViolation::new(Field::DocsEmail, Format)]
        );
    }
}
