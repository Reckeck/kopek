//! Amounts and currencies as banks write them.

use kopek_base::Amount;

/// An amount inside a template: digits with or without groups, up to two digits after the mark.
pub(crate) const AMOUNT: &str =
    r"[-+\x{2212}\x{2013}]?\s?(?:\d{1,3}(?:[\s.,'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)";

/// A currency inside a template: an upper-case code, a sign or the rouble's abbreviation.
pub(crate) const CURRENCY: &str = r"(?:(?-i:[A-Z]{3})\b|руб\b\.?|р\b\.?|[₽$€£¥₸₴₺₾֏฿₫₹₩₪])";

/// The unsigned amount of a captured number. `None`: the text can be read in two ways or is out of range.
///
/// The last mark with one or two digits after it is the decimal mark; a mark before three digits is a group,
/// unless the number starts with a zero (`0,500`), which no bank writes as five hundred.
pub(crate) fn amount(raw: &str) -> Option<Amount> {
    let body = raw.trim_start_matches(|sign: char| {
        sign.is_whitespace() || matches!(sign, '-' | '+' | '\u{2212}' | '\u{2013}')
    });
    let body = body.trim();
    let decimals = body
        .rfind(['.', ','])
        .filter(|&mark| matches!(body.len() - mark - 1, 1 | 2));
    let (whole, fraction) = match decimals {
        Some(mark) => (&body[..mark], &body[mark + 1..]),
        None => (body, ""),
    };
    let digits: String = whole.chars().filter(char::is_ascii_digit).collect();
    let grouped = whole.chars().any(|symbol| !symbol.is_ascii_digit());
    if digits.is_empty() || (grouped && digits.starts_with('0')) {
        return None;
    }
    let plain = if fraction.is_empty() {
        digits
    } else {
        format!("{digits}.{fraction}")
    };
    Amount::parse(&plain).ok()
}

/// The ISO code of a captured currency. `None` for a sign several currencies share with no common default.
pub(crate) fn currency(raw: &str) -> Option<String> {
    let text = raw.trim().trim_end_matches('.').to_lowercase();
    let code = match text.as_str() {
        "₽" | "руб" | "р" => "RUB",
        "$" => "USD",
        "€" => "EUR",
        "£" => "GBP",
        "₸" => "KZT",
        "₴" => "UAH",
        "₺" => "TRY",
        "₾" => "GEL",
        "֏" => "AMD",
        "฿" => "THB",
        "₫" => "VND",
        "₹" => "INR",
        "₩" => "KRW",
        "₪" => "ILS",
        code if code.len() == 3 && code.bytes().all(|byte| byte.is_ascii_lowercase()) => {
            return Some(code.to_uppercase());
        }
        _ => return None,
    };
    Some(code.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(raw: &str) -> Option<String> {
        amount(raw).map(|value| value.to_string())
    }

    #[test]
    fn reads_the_ways_banks_write_a_number() {
        for (raw, expected) in [
            ("500", "500"),
            ("1 250,50", "1250.50"),
            ("1\u{a0}250,5", "1250.5"),
            ("1\u{202f}250\u{202f}000", "1250000"),
            ("1,250.50", "1250.50"),
            ("1.250,50", "1250.50"),
            ("1.250", "1250"),
            ("0,50", "0.50"),
            ("\u{2212}300", "300"),
            ("+ 300", "300"),
        ] {
            assert_eq!(read(raw).as_deref(), Some(expected), "{raw}");
        }
    }

    #[test]
    fn a_number_with_two_readings_is_refused() {
        assert_eq!(read("0,500"), None);
        assert_eq!(read(""), None);
        assert_eq!(read("9999999999999999999999"), None);
    }

    #[test]
    fn a_shared_sign_names_no_currency() {
        assert_eq!(currency("руб.").as_deref(), Some("RUB"));
        assert_eq!(currency("USD").as_deref(), Some("USD"));
        assert_eq!(currency("¥"), None);
    }
}
