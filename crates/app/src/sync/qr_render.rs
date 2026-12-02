//! The QR drawn as an SVG string. The payload string is read here and
//! nowhere else leaves Rust: the screen gets the picture, never the text.

use kopek_base::error::{Error, Result};
use qrcode::render::svg;
use qrcode::{EcLevel, QrCode};

const DARK: &str = "#000000";
const LIGHT: &str = "#ffffff";
const MIN_SIDE_PX: u32 = 256;

/// Level M, a quiet zone, black on white (scanners read dark on light).
pub(crate) fn svg_of(payload: &str) -> Result<String> {
    let code = QrCode::with_error_correction_level(payload.as_bytes(), EcLevel::M)
        .map_err(|_| Error::InvalidInput("qr payload".into()))?;
    Ok(code
        .render::<svg::Color>()
        .min_dimensions(MIN_SIDE_PX, MIN_SIDE_PX)
        .dark_color(svg::Color(DARK))
        .light_color(svg::Color(LIGHT))
        .quiet_zone(true)
        .build())
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAYLOAD: &str =
        "kopek-pair:1:t:00112233445566778899aabbccddeeff:abcdefghijklmnopqrstuvwxyz";

    #[test]
    fn the_picture_is_an_svg_without_the_text() {
        let svg = svg_of(PAYLOAD).unwrap();
        assert!(svg.contains("<svg"));
        assert!(svg.contains("<path"));
        assert!(!svg.contains("kopek-pair"));
        assert!(!svg.contains("abcdefghijkl"));
    }

    #[test]
    fn the_longest_payload_still_fits() {
        let longest = "k".repeat(kopek_sync::pairing_qr::MAX_PAYLOAD_BYTES);
        assert!(svg_of(&longest).is_ok());
    }

    #[test]
    fn a_payload_that_cannot_be_coded_is_an_error_not_a_panic() {
        assert!(svg_of(&"k".repeat(4000)).is_err());
    }
}
