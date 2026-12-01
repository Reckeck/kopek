//! The sheet of a document (T141): what is printed, from its template blocks, its pack and the signing settings —
//! the blocks shown, the totals and the amount in words per language, «М.П.» on each side, the signature lines and
//! whether a facsimile goes on. The renderer (T142) draws exactly this.

use kopek_base::Amount;
use kopek_model::{
    BlockCondition, BlockKind, Document, DocumentKind, SigningSettings, TemplateBlock,
};
use serde::{Deserialize, Serialize};

use crate::amount_words::{amount_in_words, short_name};
use crate::document_packs::DocumentPack;

/// One signature column.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SheetSigner {
    pub title: String,
    pub basis: String,
    /// «Расшифровка» under the line.
    pub short_name: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct DocumentSheet {
    /// The blocks to print, in order.
    pub blocks: Vec<TemplateBlock>,
    pub net: Amount,
    pub vat: Amount,
    pub total: Amount,
    /// «Сумма прописью», one per language of the document.
    pub words: Vec<String>,
    /// «М.П.» on the issuer's side: the pack uses stamps and the user has one.
    pub issuer_stamp: bool,
    /// «М.П.» on the client's side: by the client's pack (v36-q3).
    pub client_stamp: bool,
    pub signers: Vec<SheetSigner>,
    pub facsimile: bool,
}

/// What the sheet needs besides the document and its blocks.
pub struct SheetContext<'ctx> {
    pub pack: &'ctx DocumentPack,
    pub client_pack: Option<&'ctx DocumentPack>,
    pub signing: &'ctx SigningSettings,
    pub client_eu: bool,
    /// The contract the document belongs to (or the contract itself) allows a facsimile (v36-q7).
    pub contract_allows_facsimile: bool,
    /// The send sheet's per-document toggle.
    pub facsimile_requested: bool,
}

fn signer_of(signer: &kopek_model::Signer) -> SheetSigner {
    SheetSigner {
        title: signer.title.clone(),
        basis: signer.basis.clone(),
        short_name: if signer.short_name.trim().is_empty() {
            short_name(&signer.full_name)
        } else {
            signer.short_name.clone()
        },
    }
}

fn languages(doc: &Document, pack: &DocumentPack) -> Vec<String> {
    let own: Vec<String> = doc
        .language
        .split('+')
        .map(str::trim)
        .filter(|code| !code.is_empty())
        .map(str::to_owned)
        .collect();
    if own.is_empty() {
        pack.languages.clone()
    } else {
        own
    }
}

pub fn document_sheet(
    doc: &Document,
    blocks: &[TemplateBlock],
    ctx: &SheetContext<'_>,
) -> DocumentSheet {
    let has_vat = doc.vat().is_positive();
    let shown: Vec<TemplateBlock> = blocks
        .iter()
        .filter(|block| !block.hidden)
        .filter(|block| match block.condition {
            Some(BlockCondition::ClientEu) => ctx.client_eu,
            Some(BlockCondition::HasVat) => has_vat,
            None => true,
        })
        .cloned()
        .collect();
    let signed = shown
        .iter()
        .any(|block| block.kind == BlockKind::Signatures);
    let mut signers = Vec::new();
    if signed {
        signers.push(signer_of(&ctx.signing.signer));
        if ctx.signing.second_signer_on {
            signers.push(signer_of(&ctx.signing.second_signer));
        }
    }
    let total = doc.total();
    DocumentSheet {
        net: doc.net(),
        vat: doc.vat(),
        total,
        words: if doc.kind == DocumentKind::Contract {
            Vec::new()
        } else {
            languages(doc, ctx.pack)
                .iter()
                .map(|language| amount_in_words(total, &doc.currency, language))
                .collect()
        },
        issuer_stamp: signed && ctx.pack.stamp && ctx.signing.stamp,
        client_stamp: signed && ctx.client_pack.is_some_and(|pack| pack.stamp),
        facsimile: signed
            && ctx.facsimile_requested
            && ctx.contract_allows_facsimile
            && ctx.signing.facsimile_attachment.is_some(),
        signers,
        blocks: shown,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document_packs::{document_pack, pack_blocks};
    use kopek_model::{DocumentLine, Signer};

    fn invoice(currency: &str, language: &str) -> Document {
        Document {
            kind: DocumentKind::Invoice,
            currency: currency.into(),
            language: language.into(),
            lines: vec![DocumentLine {
                title: "Design".into(),
                quantity: Amount::from(1u32),
                unit: String::new(),
                price: Amount::from(85_000u32),
                vat: None,
            }],
            ..Document::default()
        }
    }

    fn signing(stamp: bool) -> SigningSettings {
        SigningSettings {
            stamp,
            signer: Signer {
                full_name: "Орлов Михаил Андреевич".into(),
                title: "ИП".into(),
                ..Signer::default()
            },
            ..SigningSettings::default()
        }
    }

    #[test]
    fn a_ru_invoice_prints_words_stamps_and_the_short_name() {
        let ru = document_pack("ru").unwrap();
        let (blocks, _) = pack_blocks(&ru, DocumentKind::Invoice);
        let settings = signing(true);
        let ctx = SheetContext {
            pack: &ru,
            client_pack: Some(&ru),
            signing: &settings,
            client_eu: false,
            contract_allows_facsimile: false,
            facsimile_requested: true,
        };
        let sheet = document_sheet(&invoice("rub", ""), &blocks, &ctx);
        assert_eq!(sheet.words, vec!["Восемьдесят пять тысяч рублей 00 копеек"]);
        assert!(sheet.issuer_stamp && sheet.client_stamp);
        assert_eq!(sheet.signers[0].short_name, "Орлов М. А.");
        assert!(!sheet.facsimile, "the contract does not allow it");
        assert!(
            !sheet
                .blocks
                .iter()
                .any(|block| block.kind == BlockKind::ReverseCharge)
        );
    }

    #[test]
    fn an_eu_invoice_hides_the_signature_and_shows_reverse_charge_for_an_eu_client() {
        let eu = document_pack("eu").unwrap();
        let ru = document_pack("ru").unwrap();
        let (blocks, _) = pack_blocks(&eu, DocumentKind::Invoice);
        let mut settings = signing(true);
        settings.second_signer_on = true;
        let ctx = SheetContext {
            pack: &eu,
            client_pack: Some(&ru),
            signing: &settings,
            client_eu: true,
            contract_allows_facsimile: true,
            facsimile_requested: true,
        };
        let sheet = document_sheet(&invoice("eur", "en+ru"), &blocks, &ctx);
        assert!(
            sheet
                .blocks
                .iter()
                .any(|block| block.kind == BlockKind::ReverseCharge)
        );
        assert!(
            sheet.signers.is_empty() && !sheet.issuer_stamp && !sheet.client_stamp,
            "v36-q6"
        );
        assert_eq!(sheet.words.len(), 2);
        assert!(sheet.words[0].starts_with("Eighty-five thousand euros"));
    }
}
