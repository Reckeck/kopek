//! One-time codes. They are recognised before any rule and never go further than this check.

use std::sync::LazyLock;

use regex::Regex;

/// A word for a code and 4-8 digits within a few words of each other, in either order.
static ONE_TIME_CODE: LazyLock<Option<Regex>> = LazyLock::new(|| {
    const WORD: &str = r"\b(?:код(?:а|ом|у)?|пароль|code|password|passcode|otp|cvc|cvv|пин|pin)\b";
    const DIGITS: &str = r"\b(?:\d{4,8}|\d{3}[\s-]\d{3})\b";
    const GAP: &str = r"\W+(?:[^\W\d]+\W+){0,4}";
    Regex::new(&format!("(?i){WORD}{GAP}{DIGITS}|{DIGITS}{GAP}{WORD}")).ok()
});

/// Whether a text carries a one-time code. Without the pattern every text counts as secret: a lost
/// operation is better than a stored code.
pub(crate) fn has_code(text: &str) -> bool {
    ONE_TIME_CODE
        .as_ref()
        .is_none_or(|pattern| pattern.is_match(text))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_codes_and_leaves_operations() {
        for text in [
            "Код 1234. Никому не сообщайте",
            "Никому не говорите код: 123456",
            "1234 — код для входа",
            "Your code is 000000. Do not share it.",
            "Code 123-456",
            "Покупка 500 RUB. Код подтверждения 4321",
        ] {
            assert!(has_code(text), "{text}");
        }
        for text in [
            "Purchase 1 250,50 RUB. Test Cafe. Card *1111. Balance 10 000,00",
            "Покупка 1500 ₽. Тест Кафе",
            "Промокод на скидку 1500 ₽",
        ] {
            assert!(!has_code(text), "{text}");
        }
    }
}
