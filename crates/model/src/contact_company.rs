//! The business profile of a «Компания / ИП» contact: roles, the requisites of
//! its country, the people and defaults documents use, and the dated history of
//! the requisites (spec «Typed contacts»). Every field is additive: an older
//! vault reads them as empty.

use serde::{Deserialize, Serialize};

/// The business side of a company contact. It counts only while the contact's
/// kind is `company`; a kind switch keeps it.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct CompanyProfile {
    /// «Клиент»: documents are issued to it.
    pub client: bool,
    /// «Поставщик»: it is paid, so its bank details are needed.
    pub supplier: bool,
    /// The current version of the requisites.
    pub requisites: CompanyRequisites,
    /// `YYYY-MM-DD` the current version took effect; `None` = always.
    pub requisites_from: Option<String>,
    /// Earlier versions, oldest first. The past is never rewritten.
    pub history: Vec<RequisitesVersion>,
    /// «Контактное лицо».
    pub contact_person: String,
    /// Where documents are sent («Почта»).
    pub docs_email: String,
    /// What a new document for this contact starts with.
    pub defaults: DocumentDefaults,
}

/// The requisites of one company as one version: what a document issued on a
/// day carries. Which fields apply depends on `country` (its requisite set).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct CompanyRequisites {
    /// ISO 3166-1 alpha-2, upper case (`RU`, `DE`); empty = not chosen yet.
    pub country: String,
    /// The party's number: ИНН, VAT ID, БИН / ИИН, УНП, ს/ნ, PIB, EIN.
    pub tax_id: String,
    /// КПП (Russia, organisations only).
    pub kpp: String,
    /// ОГРН / ОГРНИП, Handelsregister, matični broj, an EU registration number.
    pub registration_number: String,
    pub legal_address: String,
    pub bank: BankRequisites,
    /// «В лице»: who signs, as documents write it ("директора Соколовой Е. В.").
    pub signer: String,
    /// «Основание»: what the signer acts on ("Устав", "Satzung").
    pub basis: String,
}

impl CompanyRequisites {
    /// Nothing filled in yet: a first fill replaces it instead of making history.
    pub fn is_blank(&self) -> bool {
        *self == Self::default()
    }
}

/// The bank side of the requisites; each country uses some of the fields.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct BankRequisites {
    pub bank_name: String,
    /// A local account number: р/с, ИИК, tekući račun, a US account.
    pub account: String,
    pub iban: String,
    /// A national bank code: БИК in Russia, Kazakhstan, Belarus.
    pub bic: String,
    /// SWIFT / BIC for international payments.
    pub swift: String,
    /// Корр. счёт (Russia).
    pub correspondent_account: String,
    /// КБе (Kazakhstan): the beneficiary code.
    pub beneficiary_code: String,
    /// The correspondent bank of a USD transfer.
    pub correspondent_bank: String,
}

/// An earlier version of a company's requisites, kept as it was.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct RequisitesVersion {
    /// `YYYY-MM-DD` it took effect; `None` = from the start.
    pub valid_from: Option<String>,
    /// The contact's name while this version was in effect.
    pub name: String,
    pub requisites: CompanyRequisites,
    /// When a newer version replaced it (ISO timestamp).
    pub replaced_at: String,
}

/// What a new document for the contact starts with.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct DocumentDefaults {
    /// Language codes of the document, `"ru"`, `"en+ru"`; empty = the set's.
    pub language: String,
    /// Currency code, lowercase; `None` = the set's.
    pub currency: Option<String>,
    /// «Срок оплаты» in days.
    pub payment_days: Option<u32>,
    /// The document template id; empty = the set's default.
    pub template: String,
}
