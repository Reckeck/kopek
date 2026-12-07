//! The PDF of a document (T142, ADR 08): its sheet drawn on A4 (Letter for the international pack) with Noto Sans and
//! Noto Sans Georgian embedded as subsets (SIL OFL 1.1, `crates/household/fonts/`). Text is laid out glyph by glyph:
//! the packs' scripts (Latin, Cyrillic, Georgian) need no shaping. A stamp is never drawn: «М.П.» is a printed mark.

use kopek_model::{BlockKind, Document, DocumentKind, PartySnapshot};

use crate::document_sheet::DocumentSheet;
use crate::pdf_sheet::{MARGIN, Sheet, write_pdf};

struct Labels {
    title: &'static str,
    number: &'static str,
    date: &'static str,
    due: &'static str,
    issuer: &'static str,
    client: &'static str,
    tax_id: &'static str,
    total: &'static str,
    vat: &'static str,
    stamp: &'static str,
}

fn labels(kind: DocumentKind, language: &str) -> Labels {
    let russian = language == "ru";
    let title = match (kind, russian) {
        (DocumentKind::Invoice, true) => "Счёт на оплату",
        (DocumentKind::Act, true) => "Акт выполненных работ",
        (_, true) => "Договор",
        (DocumentKind::Invoice, false) => "Invoice",
        (DocumentKind::Act, false) => "Certificate of completion",
        (_, false) => "Contract",
    };
    if russian {
        Labels {
            title,
            number: "№",
            date: "от",
            due: "Оплатить до",
            issuer: "Исполнитель",
            client: "Заказчик",
            tax_id: "ИНН",
            total: "Итого",
            vat: "НДС",
            stamp: "М.П.",
        }
    } else {
        Labels {
            title,
            number: "No.",
            date: "of",
            due: "Due",
            issuer: "Supplier",
            client: "Customer",
            tax_id: "Tax ID",
            total: "Total",
            vat: "VAT",
            stamp: "L.S.",
        }
    }
}

fn party(sheet: &mut Sheet, label: &str, tax_label: &str, who: &PartySnapshot) {
    sheet.text_at(MARGIN, label, 9.0, false);
    sheet.gap(13.0);
    sheet.paragraph(&who.name, 11.0, true);
    if !who.requisites.tax_id.is_empty() {
        sheet.paragraph(
            &format!("{tax_label} {}", who.requisites.tax_id),
            9.0,
            false,
        );
    }
    sheet.gap(4.0);
}

/// The PDF bytes of a document as its sheet says; `paper` is the pack's (`a4`, `letter`).
pub fn render_document_pdf(
    doc: &Document,
    sheet_model: &DocumentSheet,
    issuer: &PartySnapshot,
    client: &PartySnapshot,
    paper: &str,
) -> Result<Vec<u8>, String> {
    let (width, height) = if paper == "letter" {
        (612.0, 792.0)
    } else {
        (595.0, 842.0)
    };
    let language = doc
        .language
        .split('+')
        .next()
        .filter(|code| !code.is_empty())
        .unwrap_or("en");
    let text = labels(doc.kind, language);
    let mut sheet = Sheet::new(width, height)?;
    let number = doc
        .issue
        .as_ref()
        .map(|issue| issue.number.clone())
        .unwrap_or_default();
    let right = width - MARGIN;
    for block in &sheet_model.blocks {
        match block.kind {
            BlockKind::Header => {
                sheet.paragraph(
                    &format!(
                        "{} {} {number} {} {}",
                        text.title, text.number, text.date, doc.date
                    ),
                    16.0,
                    true,
                );
                if let Some(due) = &doc.due_at {
                    sheet.paragraph(&format!("{} {due}", text.due), 10.0, false);
                }
                sheet.gap(8.0);
            }
            BlockKind::Parties => {
                party(&mut sheet, text.issuer, text.tax_id, issuer);
                party(&mut sheet, text.client, text.tax_id, client);
            }
            BlockKind::Lines => {
                sheet.rule(MARGIN, right);
                sheet.gap(14.0);
                for (index, line) in doc.lines.iter().enumerate() {
                    sheet.text_at(
                        MARGIN,
                        &format!("{}. {}", index + 1, line.title),
                        10.0,
                        false,
                    );
                    sheet.right(
                        right - 120.0,
                        &format!("{} × {}", line.quantity, line.price),
                        10.0,
                        false,
                    );
                    sheet.right(right, &line.sum().to_string(), 10.0, false);
                    sheet.gap(15.0);
                }
                sheet.rule(MARGIN, right);
                sheet.gap(16.0);
            }
            BlockKind::Totals => {
                if sheet_model.vat.is_positive() {
                    sheet.right(
                        right,
                        &format!("{} {}", text.vat, sheet_model.vat),
                        10.0,
                        false,
                    );
                    sheet.gap(14.0);
                }
                sheet.right(
                    right,
                    &format!(
                        "{} {} {}",
                        text.total,
                        sheet_model.total,
                        doc.currency.to_uppercase()
                    ),
                    12.0,
                    true,
                );
                sheet.gap(18.0);
                for words in &sheet_model.words {
                    sheet.paragraph(words, 10.0, false);
                }
                sheet.gap(6.0);
            }
            BlockKind::ReverseCharge => sheet.paragraph(
                "Reverse charge: VAT to be accounted for by the recipient.",
                9.0,
                false,
            ),
            BlockKind::Terms | BlockKind::Footer => {
                if !block.text.trim().is_empty() {
                    let filled =
                        crate::document_fields::fill_fields(&block.text, doc, issuer, client);
                    sheet.paragraph(&filled, 9.0, false);
                }
            }
            BlockKind::Signatures => {
                sheet.gap(28.0);
                let column = (width - 2.0 * MARGIN) / 2.0;
                for (index, signer) in sheet_model.signers.iter().enumerate() {
                    let left = MARGIN + column * (index % 2) as f32;
                    sheet.rule(left, left + column - 24.0);
                    sheet.gap(12.0);
                    sheet.text_at(
                        left,
                        format!("{} {}", signer.title, signer.short_name).trim(),
                        9.0,
                        false,
                    );
                    sheet.gap(-12.0);
                }
                sheet.gap(24.0);
                if sheet_model.issuer_stamp {
                    sheet.text_at(MARGIN, text.stamp, 9.0, false);
                }
                if sheet_model.client_stamp {
                    sheet.text_at(MARGIN + column, text.stamp, 9.0, false);
                }
                sheet.gap(14.0);
            }
        }
    }
    write_pdf(sheet)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document_packs::{document_pack, pack_blocks};
    use crate::document_sheet::{SheetContext, document_sheet};
    use crate::pdf_sheet::checks::assert_structurally_valid;
    use kopek_base::Amount;
    use kopek_model::{CompanyRequisites, DocumentLine, SigningSettings};

    fn render(pack_id: &str, language: &str, client_name: &str) -> Vec<u8> {
        let pack = document_pack(pack_id).unwrap();
        let doc = Document {
            kind: DocumentKind::Invoice,
            date: "2026-11-27".into(),
            due_at: Some("2026-12-11".into()),
            currency: pack.currency.clone(),
            language: language.into(),
            lines: vec![DocumentLine {
                title: "Разработка сайта · ვებგვერდი · Design".into(),
                quantity: Amount::from(1u32),
                unit: String::new(),
                price: Amount::from(85_000u32),
                vat: None,
            }],
            ..Document::default()
        };
        let (blocks, _) = pack_blocks(&pack, DocumentKind::Invoice);
        let signing = SigningSettings {
            stamp: true,
            ..SigningSettings::default()
        };
        let sheet = document_sheet(
            &doc,
            &blocks,
            &SheetContext {
                pack: &pack,
                client_pack: Some(&pack),
                signing: &signing,
                client_eu: false,
                contract_allows_facsimile: false,
                facsimile_requested: false,
            },
        );
        let who = |name: &str| PartySnapshot {
            name: name.into(),
            requisites: CompanyRequisites {
                tax_id: "770100000001".into(),
                ..CompanyRequisites::default()
            },
        };
        render_document_pdf(
            &doc,
            &sheet,
            &who("ИП Орлов М. А."),
            &who(client_name),
            &pack.paper,
        )
        .unwrap()
    }

    #[test]
    fn a_ru_invoice_renders_with_cyrillic_and_georgian_subsets() {
        let bytes = render("ru", "ru", "ООО «Ромашка»");
        if let Ok(path) = std::env::var("KOPEK_PDF_SAMPLE") {
            std::fs::write(path, &bytes).unwrap();
        }
        assert!(bytes.starts_with(b"%PDF-"));
        let text = String::from_utf8_lossy(&bytes);
        assert!(
            text.contains("KOPDOC+NotoSans-Regular")
                && text.contains("KOPDOC+NotoSansGeorgian-Regular")
        );
        assert!(
            bytes.len() < 200_000,
            "subsets, not whole fonts: {}",
            bytes.len()
        );
    }

    #[test]
    fn every_pack_writes_a_structurally_valid_pdf() {
        for (pack, language, client) in [
            ("ru", "ru", "ООО «Ромашка»"),
            ("ge", "ka", "შპს კომპანია"),
            ("kz", "kk", "ЖШС «Қазақ»"),
        ] {
            assert_structurally_valid(&render(pack, language, client));
        }
    }

    #[test]
    fn georgian_and_kazakh_packs_render() {
        assert!(render("ge", "ka", "შპს კომპანია").starts_with(b"%PDF-"));
        assert!(render("kz", "kk", "ЖШС «Қазақ»").starts_with(b"%PDF-"));
    }
}
