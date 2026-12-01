//! The HTTP half of «Заполнить по ИНН / VAT ID» (ADR 08 §7, T150): the Russian tax service's public EGRUL search
//! and the EU's VIES REST service. Keyless, no account; only the number itself is sent, and only when the user
//! presses the button. The wire shapes come back untouched; the mapping to requisites lives in `kopek-usecases`.

use std::time::Duration;

use reqwest::Client;
use serde::Deserialize;

const EGRUL_SEARCH: &str = "https://egrul.nalog.ru/";
const EGRUL_RESULT: &str = "https://egrul.nalog.ru/search-result/";
const VIES_CHECK: &str = "https://ec.europa.eu/taxation_customs/vies/rest-api/ms";

/// A slow registry must not hold the form for long.
const TIMEOUT: Duration = Duration::from_secs(10);

/// Why a lookup told nothing.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LookupFail {
    /// No connection or a timeout: «нет сети».
    Offline,
    /// EGRUL asks a captcha (it does so under load): the user fills the form by hand.
    Captcha,
    /// The service answered with an error or something unreadable.
    Unavailable(String),
}

/// The ticket the EGRUL search hands out before its result.
#[derive(Debug, Deserialize)]
pub struct EgrulTicket {
    #[serde(rename = "t")]
    pub token: Option<String>,
    #[serde(rename = "captchaRequired", default)]
    pub captcha_required: bool,
}

/// One EGRUL row: `n` the full name, `c` the short one, `i` ИНН, `p` КПП, `o` ОГРН(ИП), `g` the head «ДОЛЖНОСТЬ: ФИО»,
/// `k` `ul` (a company) or `fl` (a sole trader), `rn` the region, `e` the day it was closed when it was.
#[derive(Debug, Default, Deserialize)]
pub struct EgrulRow {
    #[serde(default, rename = "n")]
    pub full_name: String,
    #[serde(default, rename = "c")]
    pub short_name: String,
    #[serde(default, rename = "i")]
    pub tax_id: String,
    #[serde(default, rename = "p")]
    pub kpp: String,
    #[serde(default, rename = "o")]
    pub registration_number: String,
    #[serde(default, rename = "g")]
    pub head: String,
    #[serde(default, rename = "k")]
    pub kind: String,
    #[serde(default, rename = "rn")]
    pub region: String,
    #[serde(default, rename = "e")]
    pub closed_on: String,
}

#[derive(Debug, Default, Deserialize)]
pub struct EgrulResult {
    #[serde(default)]
    pub rows: Vec<EgrulRow>,
}

/// The VIES answer; `name` and `address` are `---` where a member state does not share them.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ViesResult {
    #[serde(default)]
    pub is_valid: bool,
    #[serde(default)]
    pub user_error: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub address: String,
    #[serde(default)]
    pub vat_number: String,
}

fn failed(error: &reqwest::Error) -> LookupFail {
    if error.is_connect() || error.is_timeout() {
        LookupFail::Offline
    } else {
        LookupFail::Unavailable(error.to_string())
    }
}

#[derive(Debug, Clone)]
pub struct RegistryClient {
    client: Client,
}

impl Default for RegistryClient {
    fn default() -> Self {
        Self {
            client: Client::builder()
                .timeout(TIMEOUT)
                .build()
                .expect("reqwest client"),
        }
    }
}

impl RegistryClient {
    /// The EGRUL search by ИНН / ОГРН: a ticket, then its rows.
    pub async fn egrul(&self, number: &str) -> Result<EgrulResult, LookupFail> {
        let ticket: EgrulTicket = self
            .client
            .post(EGRUL_SEARCH)
            .form(&[("query", number)])
            .send()
            .await
            .map_err(|error| failed(&error))?
            .json()
            .await
            .map_err(|error| LookupFail::Unavailable(error.to_string()))?;
        if ticket.captcha_required {
            return Err(LookupFail::Captcha);
        }
        let token = ticket
            .token
            .ok_or_else(|| LookupFail::Unavailable("no search ticket".into()))?;
        self.client
            .get(format!("{EGRUL_RESULT}{token}"))
            .send()
            .await
            .map_err(|error| failed(&error))?
            .json()
            .await
            .map_err(|error| LookupFail::Unavailable(error.to_string()))
    }

    /// VIES by member state (`DE`, `EL` for Greece) and the number without it.
    pub async fn vies(&self, country: &str, number: &str) -> Result<ViesResult, LookupFail> {
        self.client
            .get(format!("{VIES_CHECK}/{country}/vat/{number}"))
            .send()
            .await
            .map_err(|error| failed(&error))?
            .json()
            .await
            .map_err(|error| LookupFail::Unavailable(error.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Recorded on 2026-12-01 from egrul.nalog.ru for a public company (the ticket is shortened).
    #[test]
    fn egrul_wire_shapes_parse() {
        let ticket: EgrulTicket =
            serde_json::from_str(r#"{"t":"6A83FF69","captchaRequired":false}"#).unwrap();
        assert_eq!(ticket.token.as_deref(), Some("6A83FF69"));
        assert!(!ticket.captcha_required);
        let result: EgrulResult = serde_json::from_str(
            r#"{"rows":[{"c":"ПАО СБЕРБАНК","g":"ПРЕЗИДЕНТ, ПРЕДСЕДАТЕЛЬ ПРАВЛЕНИЯ: Греф Герман Оскарович","cnt":"1",
                "i":"7707083893","k":"ul","n":"ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО \"СБЕРБАНК РОССИИ\"","o":"1027700132195",
                "p":"773601001","r":"16.08.2002","t":"365C","pg":"1","tot":"1","rn":"Г.Москва"}]}"#,
        )
        .unwrap();
        let row = &result.rows[0];
        assert_eq!(row.tax_id, "7707083893");
        assert_eq!(row.kpp, "773601001");
        assert_eq!(row.kind, "ul");
        let captcha: EgrulTicket = serde_json::from_str(r#"{"captchaRequired":true}"#).unwrap();
        assert!(captcha.captcha_required && captcha.token.is_none());
    }

    /// Recorded on 2026-12-01 from the VIES REST service.
    #[test]
    fn vies_wire_shape_parses() {
        let found: ViesResult = serde_json::from_str(
            r#"{"isValid":true,"requestDate":"2026-12-01T01:34:01.300Z","userError":"VALID",
                "name":"OPENJONGERENVERENIGING DE KOORNBEURS","address":"\nVOLDERSGRACHT 00001\n2611ET DELFT\n",
                "requestIdentifier":"","originalVatNumber":"004495445B01","vatNumber":"004495445B01",
                "viesApproximate":{"name":"---","matchName":3}}"#,
        )
        .unwrap();
        assert!(found.is_valid);
        assert_eq!(found.vat_number, "004495445B01");
        let busy: ViesResult = serde_json::from_str(
            r#"{"isValid":false,"userError":"MS_MAX_CONCURRENT_REQ","name":"---","address":"---"}"#,
        )
        .unwrap();
        assert_eq!(busy.user_error, "MS_MAX_CONCURRENT_REQ");
    }
}
