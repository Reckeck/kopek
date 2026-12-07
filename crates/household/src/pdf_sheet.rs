//! The drawing surface the printable PDFs share (documents, the operations report): pages of A4 or Letter with Noto
//! Sans and Noto Sans Georgian embedded as subsets (SIL OFL 1.1, `crates/household/fonts/`). Text is laid out glyph
//! by glyph: the scripts in use (Latin, Cyrillic, Georgian) need no shaping.

use std::collections::BTreeMap;

use miniz_oxide::deflate::compress_to_vec_zlib;
use pdf_writer::types::{CidFontType, FontFlags, SystemInfo, UnicodeCmap};
use pdf_writer::{Content, Filter, Finish, Name, Pdf, Rect, Ref, Str};
use subsetter::GlyphRemapper;
use ttf_parser::{Face, GlyphId};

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
pub(crate) const MARGIN: f32 = 56.0;

fn georgian(letter: char) -> bool {
    matches!(letter as u32, 0x10A0..=0x10FF | 0x1C90..=0x1CBF | 0x2D00..=0x2D2F)
}

struct FontState {
    face: Face<'static>,
    remapper: GlyphRemapper,
    unicode: BTreeMap<u16, char>,
    used: bool,
}

/// Pages being drawn: the cursor (`baseline`) runs down the current page; `new_page` closes it and starts the next.
pub(crate) struct Sheet {
    fonts: Vec<FontState>,
    pages: Vec<Content>,
    content: Content,
    pub(crate) width: f32,
    pub(crate) height: f32,
    pub(crate) baseline: f32,
}

impl Sheet {
    pub(crate) fn new(width: f32, height: f32) -> Result<Self, String> {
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
            pages: Vec::new(),
            content: Content::new(),
            width,
            height,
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

    /// Whether every letter of `text` has a glyph in its font (a missing one prints as a box).
    #[cfg(test)]
    pub(crate) fn covers(&self, text: &str) -> bool {
        text.chars().all(|letter| {
            letter.is_whitespace()
                || self.fonts[Self::font_of(letter, false)]
                    .face
                    .glyph_index(letter)
                    .is_some()
        })
    }

    pub(crate) fn measure(&self, text: &str, size: f32, bold: bool) -> f32 {
        text.chars()
            .map(|letter| self.advance(Self::font_of(letter, bold), letter, size))
            .sum()
    }

    /// `text` cut with «…» to fit `limit` points.
    pub(crate) fn fit(&self, text: &str, size: f32, bold: bool, limit: f32) -> String {
        if self.measure(text, size, bold) <= limit {
            return text.to_owned();
        }
        let room = limit - self.measure("…", size, bold);
        let mut kept = String::new();
        let mut width = 0.0;
        for letter in text.chars() {
            let next = self.advance(Self::font_of(letter, bold), letter, size);
            if width + next > room {
                break;
            }
            width += next;
            kept.push(letter);
        }
        format!("{}…", kept.trim_end())
    }

    /// Draw `text` at `x` on the current line, run by run of one font.
    pub(crate) fn text_at(&mut self, left: f32, text: &str, size: f32, bold: bool) {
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

    pub(crate) fn right(&mut self, right: f32, text: &str, size: f32, bold: bool) {
        let width = self.measure(text, size, bold);
        self.text_at(right - width, text, size, bold);
    }

    /// A paragraph wrapped by words to the page width; the cursor goes below it.
    pub(crate) fn paragraph(&mut self, text: &str, size: f32, bold: bool) {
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

    pub(crate) fn rule(&mut self, from: f32, to: f32) {
        self.content
            .set_line_width(0.5)
            .move_to(from, self.baseline)
            .line_to(to, self.baseline)
            .stroke();
    }

    /// The fill colour of what is drawn next: 0 is black, 1 is white.
    pub(crate) fn gray(&mut self, level: f32) {
        self.content.set_fill_gray(level);
    }

    /// A filled box from `left` to `right`, `top` points above the baseline down to `bottom` below it.
    pub(crate) fn band(&mut self, left: f32, right: f32, top: f32, bottom: f32) {
        self.content
            .rect(left, self.baseline - bottom, right - left, top + bottom)
            .fill_nonzero();
    }

    pub(crate) fn gap(&mut self, points: f32) {
        self.baseline -= points;
    }

    /// Points left above the bottom margin.
    pub(crate) fn room(&self) -> f32 {
        self.baseline - MARGIN
    }

    /// Close the current page and start the next one at its top.
    pub(crate) fn new_page(&mut self) {
        self.pages
            .push(std::mem::replace(&mut self.content, Content::new()));
        self.baseline = self.height - MARGIN;
    }

    /// Draw on every page once the layout is done (a page number «2 / 5»): `draw` gets the page's index and the
    /// page count, with the cursor at the bottom margin.
    pub(crate) fn each_page(&mut self, mut draw: impl FnMut(&mut Self, usize, usize)) {
        self.new_page();
        let count = self.pages.len();
        for index in 0..count {
            std::mem::swap(&mut self.content, &mut self.pages[index]);
            self.baseline = MARGIN / 2.0;
            draw(self, index, count);
            std::mem::swap(&mut self.content, &mut self.pages[index]);
        }
        let last = self.pages.pop().unwrap_or_else(Content::new);
        self.content = last;
    }
}

const FLATE_LEVEL: u8 = 6;

/// The PDF of the drawn pages, every font a subset of the glyphs used. One page keeps the object numbers a document
/// has always had: catalog 1, pages 2, page 3, contents 4, fonts from 5.
pub(crate) fn write_pdf(mut sheet: Sheet) -> Result<Vec<u8>, String> {
    let (width, height) = (sheet.width, sheet.height);
    sheet
        .pages
        .push(std::mem::replace(&mut sheet.content, Content::new()));
    let mut pdf = Pdf::new();
    let catalog = Ref::new(1);
    let pages = Ref::new(2);
    let count = i32::try_from(sheet.pages.len()).unwrap_or(i32::MAX);
    let page_refs: Vec<(Ref, Ref)> = (0..count)
        .map(|index| (Ref::new(3 + 2 * index), Ref::new(4 + 2 * index)))
        .collect();
    let mut next = 3 + 2 * count;
    let mut alloc = || {
        next += 1;
        Ref::new(next - 1)
    };
    pdf.catalog(catalog).pages(pages);
    pdf.pages(pages)
        .kids(page_refs.iter().map(|(page, _)| *page))
        .count(count);
    let font_refs: Vec<Option<Ref>> = sheet
        .fonts
        .iter()
        .map(|font| font.used.then(&mut alloc))
        .collect();
    for ((page, contents), content) in page_refs.iter().zip(sheet.pages) {
        {
            let mut page_writer = pdf.page(*page);
            page_writer
                .media_box(Rect::new(0.0, 0.0, width, height))
                .parent(pages)
                .contents(*contents);
            let mut resources = page_writer.resources();
            let mut fonts = resources.fonts();
            for (index, font_ref) in font_refs.iter().enumerate() {
                if let Some(font_ref) = font_ref {
                    let name = format!("F{index}");
                    fonts.pair(Name(name.as_bytes()), *font_ref);
                }
            }
        }
        let body = content.finish();
        pdf.stream(*contents, &compress_to_vec_zlib(&body, FLATE_LEVEL))
            .filter(Filter::FlateDecode);
    }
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

/// Checks the PDFs of this crate share.
#[cfg(test)]
pub(crate) mod checks {
    /// What `qpdf --check` verifies first: the header, every xref offset pointing at its `N 0 obj`, the
    /// `startxref` pointing at the table, and the file ending with `%%EOF` (no prefix, no trailing bytes).
    pub(crate) fn assert_structurally_valid(bytes: &[u8]) {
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

    /// The page count the page tree declares.
    pub(crate) fn page_count(bytes: &[u8]) -> usize {
        let text = String::from_utf8_lossy(bytes);
        text.split("/Type /Pages")
            .nth(1)
            .and_then(|tail| tail.split("/Count").nth(1))
            .and_then(|tail| tail.split_whitespace().next())
            .and_then(|number| number.trim_end_matches(">>").parse().ok())
            .expect("page count")
    }
}
