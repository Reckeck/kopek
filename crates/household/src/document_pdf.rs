//! The PDF of a document (T142, ADR 08): its sheet drawn on A4 (Letter for the international pack) with Noto Sans and
//! Noto Sans Georgian embedded as subsets (SIL OFL 1.1, `crates/household/fonts/`). Text is laid out glyph by glyph:
//! the packs' scripts (Latin, Cyrillic, Georgian) need no shaping. A stamp is never drawn: «М.П.» is a printed mark.

use std::collections::BTreeMap;

use kopek_model::{BlockKind, Document, DocumentKind, PartySnapshot};
use miniz_oxide::deflate::compress_to_vec_zlib;
use pdf_writer::types::{CidFontType, FontFlags, SystemInfo, UnicodeCmap};
use pdf_writer::{Content, Filter, Finish, Name, Pdf, Rect, Ref, Str};
use subsetter::GlyphRemapper;
use ttf_parser::{Face, GlyphId};

use crate::document_sheet::DocumentSheet;

const FONTS: [&[u8]; 4] = [
    include_bytes!("../fonts/NotoSans-Regular.ttf"),
    include_bytes!("../fonts/NotoSans-Bold.ttf"),
    include_bytes!("../fonts/NotoSansGeorgian-Regular.ttf"),
    include_bytes!("../fonts/NotoSansGeorgian-Bold.ttf"),
];
const FONT_NAMES: [&str; 4] = [
    "NotoSans-Regular",
    "NotoSans-Bold",
    "NotoSansGeorgian-Regular",
    "NotoSansGeorgian-Bold",
];
const MARGIN: f32 = 56.0;

fn georgian(letter: char) -> bool {
    matches!(letter as u32, 0x10A0..=0x10FF | 0x1C90..=0x1CBF | 0x2D00..=0x2D2F)
}

struct FontState {
    face: Face<'static>,
    remapper: GlyphRemapper,
    unicode: BTreeMap<u16, char>,
    used: bool,
}

struct Sheet {
    fonts: Vec<FontState>,
    content: Content,
    width: f32,
    baseline: f32,
}

impl Sheet {
    fn new(width: f32, height: f32) -> Result<Self, String> {
        let fonts = FONTS
            .iter()
            .map(|data| {
                Ok(FontState {
                    face: Face::parse(data, 0).map_err(|err| err.to_string())?,
                    remapper: GlyphRemapper::new(),
                    unicode: BTreeMap::new(),
                    used: false,
                })
            })
            .collect::<Result<Vec<_>, String>>()?;
        Ok(Self {
            fonts,
            content: Content::new(),
            width,
            baseline: height - MARGIN,
        })
    }

    /// The font of a letter: Georgian ones from the Georgian face, the rest from Noto Sans.
    fn font_of(letter: char, bold: bool) -> usize {
        usize::from(bold) + if georgian(letter) { 2 } else { 0 }
    }

    fn advance(&self, font: usize, letter: char, size: f32) -> f32 {
        let face = &self.fonts[font].face;
        let glyph = face.glyph_index(letter).unwrap_or(GlyphId(0));
        f32::from(face.glyph_hor_advance(glyph).unwrap_or(0)) * size
            / f32::from(face.units_per_em())
    }

    fn measure(&self, text: &str, size: f32, bold: bool) -> f32 {
        text.chars()
            .map(|letter| self.advance(Self::font_of(letter, bold), letter, size))
            .sum()
    }

    /// Draw `text` at `x` on the current line, run by run of one font.
    fn text_at(&mut self, left: f32, text: &str, size: f32, bold: bool) {
        let mut cursor = left;
        let letters: Vec<char> = text.chars().collect();
        let mut start = 0;
        while start < letters.len() {
            let font = Self::font_of(letters[start], bold);
            let mut end = start;
            let mut bytes = Vec::new();
            let mut width = 0.0;
            while end < letters.len() && Self::font_of(letters[end], bold) == font {
                let letter = letters[end];
                width += self.advance(font, letter, size);
                let state = &mut self.fonts[font];
                let old = state.face.glyph_index(letter).map_or(0, |glyph| glyph.0);
                let new = state.remapper.remap(old);
                state.unicode.entry(new).or_insert(letter);
                state.used = true;
                bytes.extend_from_slice(&new.to_be_bytes());
                end += 1;
            }
            let name = format!("F{font}");
            self.content
                .begin_text()
                .set_font(Name(name.as_bytes()), size)
                .set_text_matrix([1.0, 0.0, 0.0, 1.0, cursor, self.baseline])
                .show(Str(&bytes))
                .end_text();
            cursor += width;
            start = end;
        }
    }

    fn right(&mut self, right: f32, text: &str, size: f32, bold: bool) {
        let width = self.measure(text, size, bold);
        self.text_at(right - width, text, size, bold);
    }

    /// A paragraph wrapped by words to the page width; the cursor goes below it.
    fn paragraph(&mut self, text: &str, size: f32, bold: bool) {
        let limit = self.width - 2.0 * MARGIN;
        let mut line = String::new();
        for word in text.split_whitespace() {
            let next = if line.is_empty() {
                word.to_owned()
            } else {
                format!("{line} {word}")
            };
            if self.measure(&next, size, bold) > limit && !line.is_empty() {
                self.text_at(MARGIN, &line, size, bold);
                self.baseline -= size * 1.4;
                line = word.to_owned();
            } else {
                line = next;
            }
        }
        if !line.is_empty() {
            self.text_at(MARGIN, &line, size, bold);
        }
        self.baseline -= size * 1.4;
    }

    fn rule(&mut self, from: f32, to: f32) {
        self.content
            .set_line_width(0.5)
            .move_to(from, self.baseline)
            .line_to(to, self.baseline)
            .stroke();
    }

    fn gap(&mut self, points: f32) {
        self.baseline -= points;
    }
}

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
    write_pdf(sheet, width, height)
}

const FLATE_LEVEL: u8 = 6;

fn write_pdf(sheet: Sheet, width: f32, height: f32) -> Result<Vec<u8>, String> {
    let mut pdf = Pdf::new();
    let catalog = Ref::new(1);
    let pages = Ref::new(2);
    let page = Ref::new(3);
    let contents = Ref::new(4);
    let mut next = 5;
    let mut alloc = || {
        next += 1;
        Ref::new(next - 1)
    };
    pdf.catalog(catalog).pages(pages);
    pdf.pages(pages).kids([page]).count(1);
    let font_refs: Vec<Option<Ref>> = sheet
        .fonts
        .iter()
        .map(|font| font.used.then(&mut alloc))
        .collect();
    {
        let mut page_writer = pdf.page(page);
        page_writer
            .media_box(Rect::new(0.0, 0.0, width, height))
            .parent(pages)
            .contents(contents);
        let mut resources = page_writer.resources();
        let mut fonts = resources.fonts();
        for (index, font_ref) in font_refs.iter().enumerate() {
            if let Some(font_ref) = font_ref {
                let name = format!("F{index}");
                fonts.pair(Name(name.as_bytes()), *font_ref);
            }
        }
    }
    let body = sheet.content.finish();
    pdf.stream(contents, &compress_to_vec_zlib(&body, FLATE_LEVEL))
        .filter(Filter::FlateDecode);
    for (index, font) in sheet.fonts.iter().enumerate() {
        let Some(type0) = font_refs[index] else {
            continue;
        };
        let (cid, descriptor, file, cmap) = (alloc(), alloc(), alloc(), alloc());
        let base = format!("KOPDOC+{}", FONT_NAMES[index]);
        let base_name = Name(base.as_bytes());
        let units = f32::from(font.face.units_per_em());
        let scale = |value: i16| f32::from(value) * 1000.0 / units;
        pdf.type0_font(type0)
            .base_font(base_name)
            .encoding_predefined(Name(b"Identity-H"))
            .descendant_font(cid)
            .to_unicode(cmap);
        let info = SystemInfo {
            registry: Str(b"Adobe"),
            ordering: Str(b"Identity"),
            supplement: 0,
        };
        let widths: Vec<f32> = font
            .remapper
            .remapped_gids()
            .map(|old| {
                f32::from(font.face.glyph_hor_advance(GlyphId(old)).unwrap_or(0)) * 1000.0 / units
            })
            .collect();
        let mut cid_font = pdf.cid_font(cid);
        cid_font
            .subtype(CidFontType::Type2)
            .base_font(base_name)
            .system_info(info)
            .font_descriptor(descriptor)
            .default_width(0.0)
            .cid_to_gid_map_predefined(Name(b"Identity"));
        cid_font.widths().consecutive(0, widths);
        cid_font.finish();
        let bbox = font.face.global_bounding_box();
        pdf.font_descriptor(descriptor)
            .name(base_name)
            .flags(FontFlags::NON_SYMBOLIC)
            .bbox(Rect::new(
                scale(bbox.x_min),
                scale(bbox.y_min),
                scale(bbox.x_max),
                scale(bbox.y_max),
            ))
            .italic_angle(0.0)
            .ascent(scale(font.face.ascender()))
            .descent(scale(font.face.descender()))
            .cap_height(scale(
                font.face.capital_height().unwrap_or(font.face.ascender()),
            ))
            .stem_v(80.0)
            .font_file2(file);
        let subset =
            subsetter::subset(FONTS[index], 0, &font.remapper).map_err(|err| format!("{err:?}"))?;
        pdf.stream(file, &compress_to_vec_zlib(&subset, FLATE_LEVEL))
            .filter(Filter::FlateDecode)
            .pair(
                Name(b"Length1"),
                i32::try_from(subset.len()).unwrap_or(i32::MAX),
            );
        let mut unicode = UnicodeCmap::new(Name(b"Custom"), info);
        for (glyph, letter) in &font.unicode {
            unicode.pair(*glyph, *letter);
        }
        let unicode = unicode.finish();
        pdf.cmap(cmap, unicode.as_slice());
    }
    Ok(pdf.finish())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document_packs::{document_pack, pack_blocks};
    use crate::document_sheet::{SheetContext, document_sheet};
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

    /// What `qpdf --check` verifies first: the header, every xref offset pointing at its `N 0 obj`, the
    /// `startxref` pointing at the table, and the file ending with `%%EOF` (no prefix, no trailing bytes).
    fn assert_structurally_valid(bytes: &[u8]) {
        assert!(bytes.starts_with(b"%PDF-1."), "header");
        assert!(
            bytes.ends_with(b"%%EOF") || bytes.ends_with(b"%%EOF\n"),
            "tail"
        );
        let text = String::from_utf8_lossy(bytes);
        let startxref: usize = text
            .rsplit("startxref")
            .next()
            .and_then(|tail| tail.split_whitespace().next())
            .and_then(|number| number.parse().ok())
            .expect("startxref");
        assert!(bytes[startxref..].starts_with(b"xref"), "startxref");
        let table = String::from_utf8_lossy(&bytes[startxref..]);
        let mut lines = table.lines().skip(1);
        let count: usize = lines
            .next()
            .and_then(|line| line.split_whitespace().nth(1))
            .and_then(|number| number.parse().ok())
            .expect("xref size");
        for (number, line) in lines.take(count).enumerate().skip(1) {
            let offset: usize = line[..10].parse().expect("xref offset");
            let expected = format!("{number} 0 obj");
            assert!(
                bytes[offset..].starts_with(expected.as_bytes()),
                "object {number} sits at {offset}"
            );
        }
        assert!(table.contains("/Root 1 0 R"), "trailer root");
        assert_font_streams_declare_length1(bytes);
    }

    /// PDF 1.7 table 127: a TrueType `FontFile2` stream must carry `/Length1`, the decoded length of the font.
    fn assert_font_streams_declare_length1(bytes: &[u8]) {
        let text = String::from_utf8_lossy(bytes);
        let mut checked = 0;
        for object in text.split("endobj") {
            if !object.contains("/Length1") {
                continue;
            }
            let declared: usize = object
                .split("/Length1")
                .nth(1)
                .and_then(|tail| tail.split_whitespace().next())
                .and_then(|number| number.parse().ok())
                .expect("Length1 value");
            assert!(object.contains("/FlateDecode"), "font stream is compressed");
            let number = object.split_whitespace().next().unwrap();
            let marker = format!("\n{number} 0 obj");
            let start = bytes
                .windows(marker.len())
                .position(|window| window == marker.as_bytes())
                .unwrap();
            let from = start
                + bytes[start..]
                    .windows(7)
                    .position(|window| window == b"stream\n")
                    .unwrap()
                + 7;
            let to = from
                + bytes[from..]
                    .windows(10)
                    .position(|window| window == b"\nendstream")
                    .unwrap();
            let decoded = miniz_oxide::inflate::decompress_to_vec_zlib(&bytes[from..to]).unwrap();
            assert_eq!(decoded.len(), declared, "Length1 of object {number}");
            checked += 1;
        }
        assert!(checked >= 2, "every embedded font declares Length1");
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
