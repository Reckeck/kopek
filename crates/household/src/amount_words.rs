//! «Сумма прописью» (T141): an amount in words for a document, Russian and English. Other languages of the packs
//! (Kazakh, Georgian, Serbian) come with their full text (v36-q8b, T142); until then they read the English words.

use kopek_base::Amount;
use rust_decimal::prelude::ToPrimitive;

const RU_UNITS_MALE: [&str; 20] = [
    "",
    "один",
    "два",
    "три",
    "четыре",
    "пять",
    "шесть",
    "семь",
    "восемь",
    "девять",
    "десять",
    "одиннадцать",
    "двенадцать",
    "тринадцать",
    "четырнадцать",
    "пятнадцать",
    "шестнадцать",
    "семнадцать",
    "восемнадцать",
    "девятнадцать",
];
const RU_TENS: [&str; 10] = [
    "",
    "",
    "двадцать",
    "тридцать",
    "сорок",
    "пятьдесят",
    "шестьдесят",
    "семьдесят",
    "восемьдесят",
    "девяносто",
];
const RU_HUNDREDS: [&str; 10] = [
    "",
    "сто",
    "двести",
    "триста",
    "четыреста",
    "пятьсот",
    "шестьсот",
    "семьсот",
    "восемьсот",
    "девятьсот",
];
const EN_UNITS: [&str; 20] = [
    "",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
];
const EN_TENS: [&str; 10] = [
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];

/// The Russian plural form of `count`: «рубль / рубля / рублей».
fn ru_form(count: u64, forms: [&str; 3]) -> &str {
    let (last_two, last) = (count % 100, count % 10);
    if (11..=14).contains(&last_two) {
        forms[2]
    } else if last == 1 {
        forms[0]
    } else if (2..=4).contains(&last) {
        forms[1]
    } else {
        forms[2]
    }
}

fn ru_triple(value: u64, feminine: bool) -> Vec<String> {
    let mut words = Vec::new();
    let hundreds = (value / 100) as usize;
    let rest = value % 100;
    if hundreds > 0 {
        words.push(RU_HUNDREDS[hundreds].to_owned());
    }
    let unit_word = |unit: u64| match (unit, feminine) {
        (1, true) => "одна",
        (2, true) => "две",
        _ => RU_UNITS_MALE[unit as usize],
    };
    let (tens, unit) = if rest < 20 {
        (0, rest)
    } else {
        (rest / 10, rest % 10)
    };
    if tens > 0 {
        words.push(RU_TENS[tens as usize].to_owned());
    }
    if unit > 0 {
        words.push(unit_word(unit).to_owned());
    }
    words
}

/// A whole number in Russian words; `feminine` for the units («одна копейка»).
pub fn ru_number(value: u64, feminine: bool) -> String {
    if value == 0 {
        return "ноль".into();
    }
    let scales: [([&str; 3], bool); 3] = [
        (["миллиард", "миллиарда", "миллиардов"], false),
        (["миллион", "миллиона", "миллионов"], false),
        (["тысяча", "тысячи", "тысяч"], true),
    ];
    let mut words = Vec::new();
    let mut rest = value;
    for (index, (forms, scale_feminine)) in scales.iter().enumerate() {
        let divisor = 1000u64.pow(3 - index as u32);
        let part = rest / divisor;
        rest %= divisor;
        if part > 0 {
            words.extend(ru_triple(part, *scale_feminine));
            words.push(ru_form(part, *forms).to_owned());
        }
    }
    words.extend(ru_triple(rest, feminine));
    words.join(" ")
}

fn en_triple(value: u64) -> Vec<String> {
    let mut words = Vec::new();
    let hundreds = value / 100;
    let rest = value % 100;
    if hundreds > 0 {
        words.push(format!("{} hundred", EN_UNITS[hundreds as usize]));
    }
    if rest >= 20 {
        let tens = EN_TENS[(rest / 10) as usize];
        words.push(if rest.is_multiple_of(10) {
            tens.to_owned()
        } else {
            format!("{tens}-{}", EN_UNITS[(rest % 10) as usize])
        });
    } else if rest > 0 {
        words.push(EN_UNITS[rest as usize].to_owned());
    }
    words
}

/// A whole number in English words.
pub fn en_number(value: u64) -> String {
    if value == 0 {
        return "zero".into();
    }
    let mut words = Vec::new();
    let mut rest = value;
    for (divisor, name) in [
        (1_000_000_000u64, "billion"),
        (1_000_000, "million"),
        (1_000, "thousand"),
    ] {
        let part = rest / divisor;
        rest %= divisor;
        if part > 0 {
            words.extend(en_triple(part));
            words.push(name.to_owned());
        }
    }
    words.extend(en_triple(rest));
    words.join(" ")
}

fn split(amount: Amount) -> (u64, u64) {
    let cents = (amount.abs().0 * rust_decimal::Decimal::from(100))
        .round()
        .to_u64()
        .unwrap_or(0);
    (cents / 100, cents % 100)
}

/// `amount` of `currency` in words, the first letter upper case: «Восемьдесят пять тысяч рублей 00 копеек»,
/// «One thousand two hundred euros and 00 cents».
pub fn amount_in_words(amount: Amount, currency: &str, language: &str) -> String {
    let (whole, cents) = split(amount);
    let text = if language == "ru" {
        let (major, minor): ([&str; 3], [&str; 3]) = match currency {
            "rub" => (
                ["рубль", "рубля", "рублей"],
                ["копейка", "копейки", "копеек"],
            ),
            "usd" => (
                ["доллар США", "доллара США", "долларов США"],
                ["цент", "цента", "центов"],
            ),
            "eur" => (["евро", "евро", "евро"], ["цент", "цента", "центов"]),
            "kzt" => (["тенге", "тенге", "тенге"], ["тиын", "тиына", "тиынов"]),
            "byn" => (
                [
                    "белорусский рубль",
                    "белорусских рубля",
                    "белорусских рублей",
                ],
                ["копейка", "копейки", "копеек"],
            ),
            _ => ([currency, currency, currency], ["", "", ""]),
        };
        format!(
            "{} {} {cents:02} {}",
            ru_number(whole, false),
            ru_form(whole, major),
            ru_form(cents, minor)
        )
        .trim_end()
        .to_owned()
    } else {
        let (major, minor) = match currency {
            "usd" => ("dollars", "cents"),
            "eur" => ("euros", "cents"),
            "gbp" => ("pounds", "pence"),
            "rub" => ("roubles", "kopecks"),
            _ => (currency, "cents"),
        };
        format!("{} {major} and {cents:02} {minor}", en_number(whole))
    };
    let mut letters = text.chars();
    letters
        .next()
        .map(|first| first.to_uppercase().collect::<String>() + letters.as_str())
        .unwrap_or_default()
}

/// «Расшифровка» from a full name: «Орлов Михаил Андреевич» → «Орлов М. А.».
pub fn short_name(full: &str) -> String {
    let mut parts = full.split_whitespace();
    let Some(surname) = parts.next() else {
        return String::new();
    };
    let initials: Vec<String> = parts
        .filter_map(|part| part.chars().next())
        .map(|letter| format!("{letter}."))
        .collect();
    if initials.is_empty() {
        surname.to_owned()
    } else {
        format!("{surname} {}", initials.join(" "))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn amount(raw: &str) -> Amount {
        Amount::parse(raw).unwrap()
    }

    #[test]
    fn russian_words_decline_by_number_and_gender() {
        assert_eq!(ru_number(85_000, false), "восемьдесят пять тысяч");
        assert_eq!(ru_number(1_001, false), "одна тысяча один");
        assert_eq!(
            ru_number(2_342_012, false),
            "два миллиона триста сорок две тысячи двенадцать"
        );
        assert_eq!(
            amount_in_words(amount("85000"), "rub", "ru"),
            "Восемьдесят пять тысяч рублей 00 копеек"
        );
        assert_eq!(
            amount_in_words(amount("21.01"), "rub", "ru"),
            "Двадцать один рубль 01 копейка"
        );
        assert_eq!(
            amount_in_words(amount("1200"), "eur", "ru"),
            "Одна тысяча двести евро 00 центов"
        );
    }

    #[test]
    fn english_words_read_the_boards_invoice() {
        assert_eq!(
            amount_in_words(amount("1200"), "eur", "en"),
            "One thousand two hundred euros and 00 cents"
        );
        assert_eq!(en_number(85_042), "eighty-five thousand forty-two");
    }

    #[test]
    fn the_signature_shows_the_surname_and_initials() {
        assert_eq!(short_name("Орлов Михаил Андреевич"), "Орлов М. А.");
        assert_eq!(short_name("Orlov"), "Orlov");
        assert_eq!(short_name(" "), "");
    }
}
