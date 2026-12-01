//! Country packs of documents (redesign v3.6, ADR 08 §5, T139): what each pack's documents must carry and why, its
//! languages, currency, «М.П.» and signature line, and the blocks of its templates. Shipped with the app (v36-q8),
//! every version kept; the wording is illustrative and says so («проверено на 1 ноября 2026, проверьте у юриста»).

use kopek_base::requisite::RequisiteField;
use kopek_model::{
    BlockCondition, BlockKind, Document, DocumentKind, PartySnapshot, TemplateBlock,
};
use serde::{Deserialize, Serialize};

use crate::requisites::missing::value_of;
use crate::requisites::sets::RequisiteSet;

/// The version every v1 pack ships with, and the day its wording was checked.
pub const PACK_VERSION: u32 = 1;
pub const PACK_CHECKED_ON: &str = "2026-11-01";

/// Whose requisites a rule reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum Party {
    Issuer,
    Client,
}

/// How a pack draws the signature (v36-q6: EU invoice hidden by default, an optional line).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum SignatureLine {
    Required,
    HiddenByDefault,
}

/// A field a pack's document must carry; `why` is the locale key of the reason shown with it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PackRequirement {
    pub kinds: Vec<DocumentKind>,
    pub party: Party,
    pub field: RequisiteField,
    pub why: String,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub condition: Option<BlockCondition>,
}

/// One country pack.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct DocumentPack {
    /// `ru`, `kz`, `by`, `ge`, `rs`, `eu`, `int`.
    pub id: String,
    pub set: RequisiteSet,
    pub version: u32,
    pub checked_on: String,
    /// Language codes in print order (v36-q8b: Georgian and Kazakh full text).
    pub languages: Vec<String>,
    pub currency: String,
    pub paper: String,
    /// «М.П.» is printed where the country uses stamps (RU, KZ, BY).
    pub stamp: bool,
    pub signature: SignatureLine,
    pub required: Vec<PackRequirement>,
}

/// A required field a document lacks.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct MissingField {
    pub party: Party,
    pub field: RequisiteField,
    pub why: String,
}

/// What the check found: the fields and the document's own gaps (`lines`, `due_at`).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct DocumentCheck {
    pub missing: Vec<MissingField>,
    pub no_lines: bool,
    pub no_term: bool,
}

impl DocumentCheck {
    pub fn ok(&self) -> bool {
        self.missing.is_empty() && !self.no_lines && !self.no_term
    }
}

pub const PACK_IDS: [&str; 7] = ["ru", "kz", "by", "ge", "rs", "eu", "int"];

use DocumentKind::{Act, Contract, Invoice};
use RequisiteField::{
    Account, BeneficiaryCode, Bic, CorrespondentAccount, Iban, LegalAddress, RegistrationNumber,
    Swift, TaxId,
};

fn rule(kinds: &[DocumentKind], party: Party, field: RequisiteField, why: &str) -> PackRequirement {
    PackRequirement {
        kinds: kinds.to_vec(),
        party,
        field,
        why: format!("documents.why.{why}"),
        condition: None,
    }
}

const ALL: [DocumentKind; 3] = [Invoice, Act, Contract];

/// Both parties are named by their tax id on every document of a pack.
fn tax_ids(why: &str) -> Vec<PackRequirement> {
    vec![
        rule(&ALL, Party::Issuer, TaxId, why),
        rule(&ALL, Party::Client, TaxId, why),
        rule(&[Contract], Party::Issuer, LegalAddress, "contract_address"),
        rule(&[Contract], Party::Client, LegalAddress, "contract_address"),
    ]
}

fn pack(
    id: &str,
    set: RequisiteSet,
    languages: &[&str],
    currency: &str,
    stamp: bool,
) -> DocumentPack {
    DocumentPack {
        id: id.into(),
        set,
        version: PACK_VERSION,
        checked_on: PACK_CHECKED_ON.into(),
        languages: languages.iter().map(|code| (*code).to_owned()).collect(),
        currency: currency.into(),
        paper: if id == "int" { "letter" } else { "a4" }.into(),
        stamp,
        signature: SignatureLine::Required,
        required: Vec::new(),
    }
}

/// The pack of `id`; none for an unknown one.
pub fn document_pack(id: &str) -> Option<DocumentPack> {
    let mut out = match id {
        "ru" => {
            let mut ru = pack("ru", RequisiteSet::Ru, &["ru"], "rub", true);
            ru.required = tax_ids("ru_tax_id");
            ru.required.extend([
                rule(&[Invoice], Party::Issuer, Account, "invoice_bank"),
                rule(&[Invoice], Party::Issuer, Bic, "invoice_bank"),
                rule(
                    &[Invoice],
                    Party::Issuer,
                    CorrespondentAccount,
                    "invoice_bank",
                ),
            ]);
            ru
        }
        "kz" => {
            let mut kz = pack("kz", RequisiteSet::Kz, &["kk", "ru"], "kzt", true);
            kz.required = tax_ids("kz_bin");
            kz.required.extend([
                rule(&[Invoice], Party::Issuer, Account, "invoice_bank"),
                rule(&[Invoice], Party::Issuer, Bic, "invoice_bank"),
                rule(&[Invoice], Party::Issuer, BeneficiaryCode, "kz_kbe"),
            ]);
            kz
        }
        "by" => {
            let mut by = pack("by", RequisiteSet::By, &["ru"], "byn", true);
            by.required = tax_ids("by_unp");
            by.required.extend([
                rule(&[Invoice], Party::Issuer, Iban, "invoice_bank"),
                rule(&[Invoice], Party::Issuer, Bic, "invoice_bank"),
            ]);
            by
        }
        "ge" => {
            let mut ge = pack("ge", RequisiteSet::Ge, &["ka", "en"], "gel", false);
            ge.required = tax_ids("ge_tax_id");
            ge.required
                .push(rule(&[Invoice], Party::Issuer, Iban, "invoice_bank"));
            ge
        }
        "rs" => {
            let mut rs = pack("rs", RequisiteSet::Rs, &["sr"], "rsd", false);
            rs.required = tax_ids("rs_pib");
            rs.required.extend([
                rule(&ALL, Party::Issuer, RegistrationNumber, "rs_mb"),
                rule(&[Invoice], Party::Issuer, Account, "invoice_bank"),
            ]);
            rs
        }
        "eu" => {
            let mut eu = pack("eu", RequisiteSet::Eu, &["en"], "eur", false);
            eu.signature = SignatureLine::HiddenByDefault;
            eu.required = vec![
                rule(&ALL, Party::Issuer, TaxId, "eu_vat"),
                rule(&[Invoice], Party::Issuer, Iban, "invoice_bank"),
                rule(&[Invoice], Party::Issuer, Swift, "invoice_bank"),
                PackRequirement {
                    condition: Some(BlockCondition::ClientEu),
                    ..rule(&[Invoice, Act], Party::Client, TaxId, "eu_reverse_charge")
                },
            ];
            eu
        }
        "int" => {
            let mut int = pack("int", RequisiteSet::Other, &["en"], "usd", false);
            int.signature = SignatureLine::HiddenByDefault;
            int.required = vec![rule(&[Invoice], Party::Issuer, Account, "invoice_bank")];
            int
        }
        _ => return None,
    };
    out.required.shrink_to_fit();
    Some(out)
}

/// The blocks of a pack's template of `kind`, and which of them the pack locks (they cannot be hidden).
pub fn pack_blocks(
    pack: &DocumentPack,
    kind: DocumentKind,
) -> (Vec<TemplateBlock>, Vec<BlockKind>) {
    let mut blocks = vec![
        TemplateBlock::shown(BlockKind::Header),
        TemplateBlock::shown(BlockKind::Parties),
    ];
    if kind != Contract {
        blocks.push(TemplateBlock::shown(BlockKind::Lines));
        blocks.push(TemplateBlock::shown(BlockKind::Totals));
    }
    if pack.id == "eu" && kind != Contract {
        blocks.push(TemplateBlock {
            condition: Some(BlockCondition::ClientEu),
            ..TemplateBlock::shown(BlockKind::ReverseCharge)
        });
    }
    blocks.push(TemplateBlock::shown(BlockKind::Terms));
    blocks.push(TemplateBlock {
        hidden: pack.signature == SignatureLine::HiddenByDefault && kind == Invoice,
        ..TemplateBlock::shown(BlockKind::Signatures)
    });
    blocks.push(TemplateBlock::shown(BlockKind::Footer));
    let mut locked = vec![BlockKind::Header, BlockKind::Parties];
    if kind != Contract {
        locked.extend([BlockKind::Lines, BlockKind::Totals]);
    }
    if kind == Contract || pack.signature == SignatureLine::Required {
        locked.push(BlockKind::Signatures);
    }
    (blocks, locked)
}

/// Check a document against its pack: the required fields of both parties for its kind (a conditional one only when
/// its condition holds), at least one line, and an invoice's term.
pub fn check_document(
    pack: &DocumentPack,
    doc: &Document,
    issuer: &PartySnapshot,
    client: &PartySnapshot,
    client_eu: bool,
) -> DocumentCheck {
    let missing = pack
        .required
        .iter()
        .filter(|rule| rule.kinds.contains(&doc.kind))
        .filter(|rule| match rule.condition {
            Some(BlockCondition::ClientEu) => client_eu,
            Some(BlockCondition::HasVat) => doc.vat().is_positive(),
            None => true,
        })
        .filter(|rule| {
            let party = match rule.party {
                Party::Issuer => issuer,
                Party::Client => client,
            };
            value_of(&party.requisites, rule.field).trim().is_empty()
        })
        .map(|rule| MissingField {
            party: rule.party,
            field: rule.field,
            why: rule.why.clone(),
        })
        .collect();
    DocumentCheck {
        missing,
        no_lines: doc.lines.is_empty() && doc.kind != Contract,
        no_term: doc.kind == Invoice && doc.due_at.is_none(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kopek_base::Amount;
    use kopek_model::{CompanyRequisites, DocumentLine};

    fn party(tax_id: &str) -> PartySnapshot {
        PartySnapshot {
            name: "Party".into(),
            requisites: CompanyRequisites {
                tax_id: tax_id.into(),
                ..CompanyRequisites::default()
            },
        }
    }

    fn invoice() -> Document {
        Document {
            kind: Invoice,
            due_at: Some("2026-12-11".into()),
            lines: vec![DocumentLine {
                title: "Design".into(),
                quantity: Amount::from(1u32),
                unit: String::new(),
                price: Amount::from(900u32),
                vat: None,
            }],
            ..Document::default()
        }
    }

    #[test]
    fn every_pack_ships_with_its_version_and_languages() {
        for id in PACK_IDS {
            let pack = document_pack(id).unwrap();
            assert_eq!(pack.version, PACK_VERSION);
            assert!(!pack.languages.is_empty(), "{id}");
            assert!(!pack.required.is_empty(), "{id}");
        }
        assert_eq!(document_pack("kz").unwrap().languages, vec!["kk", "ru"]);
        assert_eq!(document_pack("ge").unwrap().languages, vec!["ka", "en"]);
        assert!(document_pack("ru").unwrap().stamp && !document_pack("eu").unwrap().stamp);
        assert!(document_pack("xx").is_none());
    }

    #[test]
    fn a_ru_invoice_needs_both_tax_ids_and_the_issuers_bank() {
        let pack = document_pack("ru").unwrap();
        let check = check_document(&pack, &invoice(), &party("770100000001"), &party(""), false);
        let fields: Vec<_> = check
            .missing
            .iter()
            .map(|gap| (gap.party, gap.field))
            .collect();
        assert_eq!(
            fields,
            vec![
                (Party::Client, TaxId),
                (Party::Issuer, Account),
                (Party::Issuer, Bic),
                (Party::Issuer, CorrespondentAccount),
            ]
        );
        assert!(!check.no_lines && !check.no_term);
    }

    #[test]
    fn the_eu_client_vat_is_asked_only_for_an_eu_client() {
        let pack = document_pack("eu").unwrap();
        let mut issuer = party("DE999999999");
        issuer.requisites.bank.iban = "DE00".into();
        issuer.requisites.bank.swift = "BIC".into();
        assert!(check_document(&pack, &invoice(), &issuer, &party(""), false).ok());
        let eu = check_document(&pack, &invoice(), &issuer, &party(""), true);
        assert_eq!(eu.missing.len(), 1);
        assert_eq!(eu.missing[0].why, "documents.why.eu_reverse_charge");
    }

    #[test]
    fn pack_blocks_lock_what_the_pack_requires_and_hide_the_eu_invoice_signature() {
        let eu = document_pack("eu").unwrap();
        let (blocks, locked) = pack_blocks(&eu, Invoice);
        let signature = blocks
            .iter()
            .find(|block| block.kind == BlockKind::Signatures)
            .unwrap();
        assert!(signature.hidden, "v36-q6");
        assert!(!locked.contains(&BlockKind::Signatures));
        assert!(
            blocks
                .iter()
                .any(|block| block.condition == Some(BlockCondition::ClientEu))
        );
        let (_, ru_locked) = pack_blocks(&document_pack("ru").unwrap(), Contract);
        assert!(ru_locked.contains(&BlockKind::Signatures));
        assert!(!ru_locked.contains(&BlockKind::Lines));
    }
}
