//! «Заполнить по ИНН / VAT ID» (ADR 08 §7, T150): the registry's answer mapped to company requisites for the form.
//! Asked only on the user's button press, only the number is sent (`kopek-net::RegistryClient`), nothing is saved
//! here — the form shows the result and the user saves the contact.

use kopek_base::error::{Error, Result};
use kopek_contract::{LookupRequisitesInput, RegistrySource, RequisitesFound};
use kopek_model::CompanyRequisites;
use kopek_net::{EgrulResult, LookupFail, RegistryClient, ViesResult};

/// A number fit for the registry: ИНН 10 / 12 digits or ОГРН(ИП) 13 / 15; a VAT ID is two letters then 2–13 signs.
pub fn checked_number(input: &LookupRequisitesInput) -> Result<String> {
    let number: String = input
        .number
        .chars()
        .filter(|letter| !letter.is_whitespace() && *letter != '-' && *letter != '.')
        .collect::<String>()
        .to_uppercase();
    let fits = match input.source {
        RegistrySource::Egrul => {
            number.chars().all(|letter| letter.is_ascii_digit())
                && [10, 12, 13, 15].contains(&number.len())
        }
        RegistrySource::Vies => {
            number.len() >= 4
                && number.len() <= 15
                && number
                    .chars()
                    .take(2)
                    .all(|letter| letter.is_ascii_uppercase())
                && number
                    .chars()
                    .skip(2)
                    .all(|letter| letter.is_ascii_alphanumeric())
        }
    };
    if fits {
        Ok(number)
    } else {
        Err(Error::InvalidInput(
            "not a number the registry knows".into(),
        ))
    }
}

fn fail(error: LookupFail) -> Error {
    match error {
        LookupFail::Offline => Error::Network("offline".into()),
        LookupFail::Captcha => Error::Network("captcha".into()),
        LookupFail::Unavailable(why) => Error::Network(format!("unavailable: {why}")),
    }
}

/// The head of «ДОЛЖНОСТЬ: Фамилия Имя Отчество» as the signer, its position as the basis's subject.
fn head_of(raw: &str) -> (String, String) {
    match raw.split_once(':') {
        Some((title, name)) => (name.trim().to_owned(), title.trim().to_lowercase()),
        None => (raw.trim().to_owned(), String::new()),
    }
}

/// The first EGRUL row as requisites; a sole trader (`fl`) has no КПП and signs himself.
pub fn from_egrul(result: EgrulResult) -> Result<RequisitesFound> {
    let row = result
        .rows
        .into_iter()
        .next()
        .ok_or_else(|| Error::Missing("the registry has no such number".into()))?;
    let (signer, title) = head_of(&row.head);
    let sole_trader = row.kind == "fl";
    let name = if row.short_name.trim().is_empty() {
        row.full_name
    } else {
        row.short_name
    };
    Ok(RequisitesFound {
        source: RegistrySource::Egrul,
        requisites: CompanyRequisites {
            country: "RU".into(),
            tax_id: row.tax_id,
            kpp: if sole_trader { String::new() } else { row.kpp },
            registration_number: row.registration_number,
            legal_address: row.region,
            signer: if sole_trader { name.clone() } else { signer },
            basis: if sole_trader { String::new() } else { title },
            ..CompanyRequisites::default()
        },
        name,
        closed: !row.closed_on.trim().is_empty(),
    })
}

/// VIES says valid or not; `---` (a state that hides them) leaves the name and the address empty.
pub fn from_vies(country: &str, result: ViesResult) -> Result<RequisitesFound> {
    if !result.is_valid {
        return match result.user_error.as_str() {
            "INVALID" | "INVALID_INPUT" | "" => {
                Err(Error::Missing("VIES does not know this VAT ID".into()))
            }
            busy => Err(Error::Network(format!("unavailable: {busy}"))),
        };
    }
    let shown = |text: &str| {
        let text = text.trim();
        if text == "---" {
            String::new()
        } else {
            text.split('\n')
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .collect::<Vec<_>>()
                .join(", ")
        }
    };
    let state = if country == "EL" { "GR" } else { country };
    Ok(RequisitesFound {
        source: RegistrySource::Vies,
        name: shown(&result.name),
        requisites: CompanyRequisites {
            country: state.into(),
            tax_id: format!("{country}{}", result.vat_number),
            legal_address: shown(&result.address),
            ..CompanyRequisites::default()
        },
        closed: false,
    })
}

/// One lookup: a network call with no session held (rule 3).
pub async fn lookup_requisites(input: LookupRequisitesInput) -> Result<RequisitesFound> {
    let number = checked_number(&input)?;
    let client = RegistryClient::default();
    match input.source {
        RegistrySource::Egrul => from_egrul(client.egrul(&number).await.map_err(fail)?),
        RegistrySource::Vies => {
            let (country, rest) = number.split_at(2);
            from_vies(country, client.vies(country, rest).await.map_err(fail)?)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SBER: &str = r#"{"rows":[{"c":"ПАО СБЕРБАНК","g":"ПРЕЗИДЕНТ, ПРЕДСЕДАТЕЛЬ ПРАВЛЕНИЯ: Греф Герман Оскарович",
        "i":"7707083893","k":"ul","n":"ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО \"СБЕРБАНК РОССИИ\"","o":"1027700132195",
        "p":"773601001","r":"16.08.2002","rn":"Г.Москва"}]}"#;

    #[test]
    fn lookup_egrul_row_becomes_requisites() {
        let found = from_egrul(serde_json::from_str(SBER).unwrap()).unwrap();
        assert_eq!(found.name, "ПАО СБЕРБАНК");
        assert_eq!(found.requisites.tax_id, "7707083893");
        assert_eq!(found.requisites.kpp, "773601001");
        assert_eq!(found.requisites.registration_number, "1027700132195");
        assert_eq!(found.requisites.signer, "Греф Герман Оскарович");
        assert!(!found.closed);
    }

    #[test]
    fn lookup_egrul_sole_trader_and_nothing_found() {
        let found = from_egrul(
            serde_json::from_str(
                r#"{"rows":[{"n":"Орлов Михаил Андреевич","i":"772012345678","k":"fl","o":"321774600000000","e":"01.02.2025"}]}"#,
            )
            .unwrap(),
        )
        .unwrap();
        assert_eq!(found.requisites.kpp, "");
        assert_eq!(found.requisites.signer, "Орлов Михаил Андреевич");
        assert!(found.closed);
        assert_eq!(
            from_egrul(EgrulResult::default()).unwrap_err().code(),
            "MISSING"
        );
    }

    #[test]
    fn lookup_vies_valid_hidden_and_busy() {
        let found = from_vies(
            "NL",
            serde_json::from_str(
                r#"{"isValid":true,"userError":"VALID","name":"OPENJONGERENVERENIGING DE KOORNBEURS",
                    "address":"\nVOLDERSGRACHT 00001\n2611ET DELFT\n","vatNumber":"004495445B01"}"#,
            )
            .unwrap(),
        )
        .unwrap();
        assert_eq!(found.requisites.tax_id, "NL004495445B01");
        assert_eq!(
            found.requisites.legal_address,
            "VOLDERSGRACHT 00001, 2611ET DELFT"
        );
        let hidden = from_vies(
            "DE",
            serde_json::from_str(
                r#"{"isValid":true,"name":"---","address":"---","vatNumber":"811907980"}"#,
            )
            .unwrap(),
        )
        .unwrap();
        assert_eq!(hidden.name, "");
        let busy = from_vies(
            "DE",
            serde_json::from_str(r#"{"isValid":false,"userError":"MS_MAX_CONCURRENT_REQ"}"#)
                .unwrap(),
        );
        assert_eq!(busy.unwrap_err().code(), "NETWORK");
    }

    #[test]
    fn lookup_number_is_checked_before_anything_is_sent() {
        let input = |source, number: &str| LookupRequisitesInput {
            source,
            number: number.into(),
        };
        assert_eq!(
            checked_number(&input(RegistrySource::Egrul, "7707 083 893")).unwrap(),
            "7707083893"
        );
        assert!(checked_number(&input(RegistrySource::Egrul, "12345")).is_err());
        assert_eq!(
            checked_number(&input(RegistrySource::Vies, "de 811907980")).unwrap(),
            "DE811907980"
        );
        assert!(checked_number(&input(RegistrySource::Vies, "811907980")).is_err());
    }
}
