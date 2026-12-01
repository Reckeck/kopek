//! Documents of an entrepreneur (redesign v3.6, ADR 08): an invoice, an act, a contract. A draft reads the issuer and
//! the client live; issuing freezes their requisites, the template version and the number. It lives in its own
//! collection `VaultDoc.documents`. Data only: the commands live in `kopek-usecases`.

use serde::{Deserialize, Serialize};

use crate::contact_company::CompanyRequisites;
use kopek_base::Amount;

/// What a document is.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum DocumentKind {
    #[default]
    Invoice,
    Act,
    Contract,
    /// «Доп. соглашение» to a contract.
    Addendum,
    /// A kind of the user's own template.
    Own,
}

/// Where a document is. «Просрочен» is not a state: it is read from `due_at`.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum DocumentState {
    #[default]
    Draft,
    Issued,
    PartlyPaid,
    Paid,
    Cancelled,
}

impl DocumentState {
    /// A draft is the only state that is edited or deleted.
    pub fn editable(self) -> bool {
        self == Self::Draft
    }
}

/// One line of the table: «Разработка сайта · 1 · 85 000».
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct DocumentLine {
    pub title: String,
    pub quantity: Amount,
    #[serde(default)]
    pub unit: String,
    pub price: Amount,
    /// VAT percent of the line; `None` = «без НДС».
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub vat: Option<Amount>,
}

impl DocumentLine {
    pub fn sum(&self) -> Amount {
        self.quantity * self.price
    }
}

/// The template version a document is made with: a pack template (`ru/invoice`) or an own one (its id).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TemplateRef {
    pub id: String,
    pub version: u32,
}

/// A party's requisites as the document left with them (ADR 08 §2).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct PartySnapshot {
    pub name: String,
    pub requisites: CompanyRequisites,
}

/// What issuing fixed: the number, the year and series it counts in, the template, both parties.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct DocumentIssue {
    /// The number as printed: `2026-015`, `INV-2026-0015`.
    pub number: String,
    pub seq: u32,
    pub year: i32,
    /// The country series it counts in (`ru`, `eu`).
    pub series: String,
    pub template: TemplateRef,
    pub issuer: PartySnapshot,
    pub client: PartySnapshot,
    pub issued_at: String,
    /// Another document of the same scope holds this number (two devices issued offline): set when the list is read,
    /// never stored as true; the UI asks to renumber (ADR 08 §3).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub number_taken: bool,
}

/// One document (ADR 08 §1).
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
// `Document` is the DOM's global type in TypeScript: the frontend reads it as `BusinessDocument`.
#[cfg_attr(feature = "ts", ts(rename = "BusinessDocument"))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Document {
    pub id: String,
    pub kind: DocumentKind,
    #[serde(default)]
    pub state: DocumentState,
    /// The client or supplier (a contact of kind «Компания / ИП», or a person).
    pub contact_id: String,
    /// `YYYY-MM-DD` of the document.
    pub date: String,
    /// `YYYY-MM-DD` it is due; none = no term.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub due_at: Option<String>,
    /// Currency code, lowercase.
    pub currency: String,
    /// Language codes, `"ru"`, `"en+ru"`.
    #[serde(default)]
    pub language: String,
    #[serde(default)]
    pub lines: Vec<DocumentLine>,
    /// The template a draft is made with; issuing pins its version.
    #[serde(default)]
    pub template: TemplateRef,
    /// An act: the invoice it closes.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub invoice_id: Option<String>,
    /// The contract it belongs to.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub contract_id: Option<String>,
    /// The planned income of an issued invoice (ADR 06).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub expected_id: Option<String>,
    /// Payments that paid it.
    #[serde(default)]
    pub payment_tx_ids: Vec<String>,
    /// A contract: it allows a facsimile signature on its documents (v36-q7, RU п. 2 ст. 160 ГК).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub facsimile: bool,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub issue: Option<DocumentIssue>,
    #[serde(default)]
    pub note: String,
    pub created_at: String,
}

/// The masks and the counter scope of one country series (v35-q10, v36-q1). `{YYYY}` is the year, `{NNN}` the
/// sequence padded to as many digits as there are `N`.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct DocumentSeries {
    /// The series id: a pack id, `ru`, `eu`.
    pub id: String,
    pub invoice_mask: String,
    pub act_mask: String,
    pub contract_mask: String,
    /// «Отдельный счётчик у серии»: it counts on its own instead of sharing the kind's yearly counter.
    pub own_counter: bool,
}

impl DocumentSeries {
    /// The boards' masks: RU `2026-015`, EU `INV-2026-0015`.
    pub fn shipped(id: &str) -> Self {
        let (invoice, act, contract) = match id {
            "eu" | "int" | "us" => ("INV-{YYYY}-{NNNN}", "ACT-{YYYY}-{NNNN}", "C-{YYYY}-{NNNN}"),
            _ => ("{YYYY}-{NNN}", "{YYYY}-{NNN}", "{YYYY}-{NNN}"),
        };
        Self {
            id: id.into(),
            invoice_mask: invoice.into(),
            act_mask: act.into(),
            contract_mask: contract.into(),
            own_counter: false,
        }
    }

    pub fn mask(&self, kind: DocumentKind) -> &str {
        match kind {
            DocumentKind::Invoice => &self.invoice_mask,
            DocumentKind::Act => &self.act_mask,
            DocumentKind::Contract | DocumentKind::Addendum | DocumentKind::Own => {
                &self.contract_mask
            }
        }
    }
}

/// `mask` with the year and the sequence put in.
pub fn format_number(mask: &str, year: i32, seq: u32) -> String {
    let mut out = String::new();
    let mut rest = mask;
    while let Some(start) = rest.find('{') {
        out.push_str(&rest[..start]);
        let Some(end) = rest[start..].find('}') else {
            break;
        };
        let token = &rest[start + 1..start + end];
        match token {
            "YYYY" => out.push_str(&year.to_string()),
            "YY" => out.push_str(&format!("{:02}", year.rem_euclid(100))),
            digits if !digits.is_empty() && digits.chars().all(|letter| letter == 'N') => {
                out.push_str(&format!("{seq:0width$}", width = digits.len()));
            }
            other => {
                out.push('{');
                out.push_str(other);
                out.push('}');
            }
        }
        rest = &rest[start + end + 1..];
    }
    out.push_str(rest);
    out
}

/// A person who signs: ФИО, position and the basis («устав», «доверенность № … от …»).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct Signer {
    pub full_name: String,
    pub title: String,
    pub basis: String,
    /// «Расшифровка» as the user edited it; empty = built from the full name.
    pub short_name: String,
}

/// How documents are signed (owner's correction 27.11; v36-q3, q7, q9). A stamp is never an image.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct SigningSettings {
    /// «У меня есть печать»: «М.П.» is printed where the pack uses stamps.
    pub stamp: bool,
    pub signer: Signer,
    /// v36-q9: a second signatory, in every pack.
    pub second_signer_on: bool,
    pub second_signer: Signer,
    /// «Факсимиле»: the signature image (an attachment id, ADR 08 §4); off until set, used only where a contract
    /// allows it.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub facsimile_attachment: Option<String>,
}

/// Numbering and signing of documents (ADR 08 §3): one object, merged per field.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct DocumentSettings {
    /// The series the user changed; one not listed reads `DocumentSeries::shipped`.
    pub series: Vec<DocumentSeries>,
    pub signing: SigningSettings,
}

impl DocumentSettings {
    pub fn series(&self, id: &str) -> DocumentSeries {
        self.series
            .iter()
            .find(|series| series.id == id)
            .cloned()
            .unwrap_or_else(|| DocumentSeries::shipped(id))
    }
}

impl Document {
    /// The sum of the lines, before VAT.
    pub fn net(&self) -> Amount {
        self.lines
            .iter()
            .fold(Amount::ZERO, |sum, line| sum + line.sum())
    }

    /// The VAT of the lines that carry it.
    pub fn vat(&self) -> Amount {
        self.lines.iter().fold(Amount::ZERO, |sum, line| {
            sum + line.vat.map_or(Amount::ZERO, |percent| {
                line.sum() * percent / Amount::from(100u32)
            })
        })
    }

    pub fn total(&self) -> Amount {
        self.net() + self.vat()
    }

    /// Past its term and not paid or cancelled, on `today` (`YYYY-MM-DD`).
    pub fn overdue(&self, today: &str) -> bool {
        matches!(
            self.state,
            DocumentState::Issued | DocumentState::PartlyPaid
        ) && self.due_at.as_deref().is_some_and(|due| due < today)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    fn line(quantity: &str, price: &str, vat: Option<&str>) -> DocumentLine {
        DocumentLine {
            title: "Работы".into(),
            quantity: amount(quantity),
            unit: String::new(),
            price: amount(price),
            vat: vat.map(amount),
        }
    }

    #[test]
    fn numbers_follow_the_series_mask() {
        assert_eq!(format_number("{YYYY}-{NNN}", 2026, 15), "2026-015");
        assert_eq!(
            format_number("INV-{YYYY}-{NNNN}", 2026, 15),
            "INV-2026-0015"
        );
        assert_eq!(format_number("{YY}/{N}", 2026, 1234), "26/1234");
        assert_eq!(format_number("No {X}", 2026, 1), "No {X}");
        assert_eq!(
            DocumentSettings::default()
                .series("eu")
                .mask(DocumentKind::Invoice),
            "INV-{YYYY}-{NNNN}"
        );
    }

    #[test]
    fn totals_add_the_lines_and_their_vat() {
        let doc = Document {
            lines: vec![line("1", "900", None), line("2", "150", Some("20"))],
            ..Document::default()
        };
        assert_eq!(doc.net(), amount("1200"));
        assert_eq!(doc.vat(), amount("60"));
        assert_eq!(doc.total(), amount("1260"));
    }

    #[test]
    fn overdue_is_read_from_the_term_and_never_for_a_draft_or_a_paid_one() {
        let mut doc = Document {
            state: DocumentState::Issued,
            due_at: Some("2026-12-11".into()),
            ..Document::default()
        };
        assert!(!doc.overdue("2026-12-11"));
        assert!(doc.overdue("2026-12-12"));
        doc.state = DocumentState::Paid;
        assert!(!doc.overdue("2026-12-12"));
        doc.state = DocumentState::Draft;
        assert!(!doc.overdue("2026-12-12"));
    }
}
