//! Control digits of the party and bank numbers (spec «Typed contacts»,
//! «Validation»). Each function takes a normalised value (digits only, upper
//! case) and says whether its control digits match; the length and the
//! characters are checked by the caller first.

fn digits(value: &str) -> Option<Vec<u32>> {
    value.chars().map(|symbol| symbol.to_digit(10)).collect()
}

fn weighted(values: &[u32], weights: &[u32]) -> u32 {
    values
        .iter()
        .zip(weights)
        .map(|(value, weight)| value * weight)
        .sum()
}

/// ИНН: 10 digits (organisation) or 12 (person, ИП), ФНС weights.
pub fn inn_ok(value: &str) -> bool {
    const TEN: [u32; 9] = [2, 4, 10, 3, 5, 9, 4, 6, 8];
    const ELEVEN: [u32; 10] = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    const TWELVE: [u32; 11] = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    let Some(numbers) = digits(value) else {
        return false;
    };
    let control = |part: &[u32], weights: &[u32]| weighted(part, weights) % 11 % 10;
    match numbers.len() {
        10 => control(&numbers[..9], &TEN) == numbers[9],
        12 => {
            control(&numbers[..10], &ELEVEN) == numbers[10]
                && control(&numbers[..11], &TWELVE) == numbers[11]
        }
        _ => false,
    }
}

/// ОГРН (13 digits, mod 11) or ОГРНИП (15 digits, mod 13): the last digit is
/// the rest of the number before it, modulo 11 / 13, then modulo 10.
pub fn ogrn_ok(value: &str) -> bool {
    if !value.chars().all(|symbol| symbol.is_ascii_digit()) {
        return false;
    }
    let modulus = match value.len() {
        13 => 11,
        15 => 13,
        _ => return false,
    };
    let (body, last) = value.split_at(value.len() - 1);
    let (Ok(body), Ok(last)) = (body.parse::<u64>(), last.parse::<u64>()) else {
        return false;
    };
    body % modulus % 10 == last
}

/// A Russian account (р/с or корр. счёт, 20 digits) against its key: the
/// three digits the БИК adds in front, weights 7-1-3, sum divisible by 10.
fn ru_account_key_ok(prefix: &str, account: &str) -> bool {
    const WEIGHTS: [u32; 3] = [7, 1, 3];
    let Some(numbers) = digits(&format!("{prefix}{account}")) else {
        return false;
    };
    if numbers.len() != 23 {
        return false;
    }
    let sum: u32 = numbers
        .iter()
        .enumerate()
        .map(|(index, value)| value * WEIGHTS[index % 3])
        .sum();
    sum.is_multiple_of(10)
}

/// Расчётный счёт against the bank's БИК (its last three digits).
pub fn settlement_account_ok(bic: &str, account: &str) -> bool {
    bic.len() == 9 && ru_account_key_ok(&bic[6..], account)
}

/// Корр. счёт against the БИК: `0` and the БИК's 5th and 6th digits.
pub fn correspondent_account_ok(bic: &str, account: &str) -> bool {
    bic.len() == 9 && ru_account_key_ok(&format!("0{}", &bic[4..6]), account)
}

/// IBAN, ISO 13616: the first four characters moved to the end, letters as
/// 10..35, the number modulo 97 is 1.
pub fn iban_ok(value: &str) -> bool {
    if value.len() < 15 || value.len() > 34 || !value.is_ascii() {
        return false;
    }
    let (head, tail) = value.split_at(4);
    let mut rest: u32 = 0;
    for symbol in tail.chars().chain(head.chars()) {
        let Some(number) = symbol.to_digit(36) else {
            return false;
        };
        let step = if number >= 10 { 100 } else { 10 };
        rest = (rest * step + number) % 97;
    }
    rest == 1
}

/// БИН / ИИН of Kazakhstan, 12 digits: weights 1..11, and when the result is
/// 10 a second pass with weights 3..11, 1, 2; a result of 10 again is invalid.
pub fn kz_bin_ok(value: &str) -> bool {
    const FIRST: [u32; 11] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const SECOND: [u32; 11] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
    let Some(numbers) = digits(value) else {
        return false;
    };
    if numbers.len() != 12 {
        return false;
    }
    let mut control = weighted(&numbers[..11], &FIRST) % 11;
    if control == 10 {
        control = weighted(&numbers[..11], &SECOND) % 11;
    }
    control != 10 && control == numbers[11]
}

/// PIB of Serbia, 9 digits, ISO 7064 MOD 11,10.
pub fn rs_pib_ok(value: &str) -> bool {
    let Some(numbers) = digits(value) else {
        return false;
    };
    if numbers.len() != 9 {
        return false;
    }
    let mut product = 10;
    for number in &numbers[..8] {
        let mut sum = (number + product) % 10;
        if sum == 0 {
            sum = 10;
        }
        product = (sum * 2) % 11;
    }
    (11 - product) % 10 == numbers[8]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_russian_numbers_pass() {
        assert!(inn_ok("7707083893"), "Сбербанк");
        assert!(inn_ok("500100732259"), "a 12-digit ИНН");
        assert!(ogrn_ok("1027700132195"), "ОГРН Сбербанка");
        assert!(ogrn_ok("304500116000157"), "an ОГРНИП");
        assert!(settlement_account_ok("044525225", "40702810938000012345"));
        assert!(correspondent_account_ok(
            "044525225",
            "30101810400000000225"
        ));
    }

    #[test]
    fn a_changed_digit_fails() {
        assert!(!inn_ok("7707083894"));
        assert!(!inn_ok("500100732258"));
        assert!(!ogrn_ok("1027700132196"));
        assert!(!settlement_account_ok("044525225", "40702810938000012346"));
        assert!(!correspondent_account_ok(
            "044525225",
            "30101810400000000226"
        ));
    }

    #[test]
    fn known_international_numbers_pass() {
        assert!(iban_ok("DE89370400440532013000"));
        assert!(iban_ok("GB82WEST12345698765432"));
        assert!(!iban_ok("DE89370400440532013001"));
        assert!(rs_pib_ok("101134702"));
        assert!(!rs_pib_ok("101134703"));
    }

    #[test]
    fn a_wrong_length_or_letter_fails_without_panicking() {
        for value in ["", "12", "77070838931", "77070838 3", "ИНН"] {
            assert!(!inn_ok(value), "{value}");
            assert!(!ogrn_ok(value), "{value}");
            assert!(!kz_bin_ok(value), "{value}");
            assert!(!rs_pib_ok(value), "{value}");
            assert!(!iban_ok(value), "{value}");
        }
        assert!(!settlement_account_ok("0445", "40702810938000012345"));
    }
}
