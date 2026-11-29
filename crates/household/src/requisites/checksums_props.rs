//! Laws of the control digits: a number built with its control digit passes,
//! the same number with any other control digit fails, and an IBAN catches
//! every single changed digit.

use proptest::prelude::*;

use super::checksums::{iban_ok, inn_ok, kz_bin_ok, ogrn_ok, rs_pib_ok, settlement_account_ok};

fn text(numbers: &[u32]) -> String {
    numbers
        .iter()
        .map(|number| char::from_digit(*number, 10).unwrap())
        .collect()
}

fn control(numbers: &[u32], weights: &[u32]) -> u32 {
    numbers
        .iter()
        .zip(weights)
        .map(|(value, weight)| value * weight)
        .sum::<u32>()
        % 11
        % 10
}

fn inn10(body: &[u32]) -> String {
    let mut numbers = body[..9].to_vec();
    numbers.push(control(&numbers, &[2, 4, 10, 3, 5, 9, 4, 6, 8]));
    text(&numbers)
}

fn inn12(body: &[u32]) -> String {
    let mut numbers = body[..10].to_vec();
    numbers.push(control(&numbers, &[7, 2, 4, 10, 3, 5, 9, 4, 6, 8]));
    numbers.push(control(&numbers, &[3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]));
    text(&numbers)
}

fn ogrn(body: &[u32], len: usize) -> String {
    let head = format!("{}{}", 1 + body[0] % 9, text(&body[1..len - 1]));
    let modulus = if len == 13 { 11 } else { 13 };
    let last = head.parse::<u64>().unwrap() % modulus % 10;
    format!("{head}{last}")
}

fn kz_bin(body: &[u32]) -> Option<String> {
    let numbers = body[..11].to_vec();
    let first: u32 = numbers
        .iter()
        .zip(1..=11)
        .map(|(value, weight)| value * weight)
        .sum::<u32>()
        % 11;
    let digit = if first == 10 {
        let weights = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
        numbers
            .iter()
            .zip(weights)
            .map(|(value, weight)| value * weight)
            .sum::<u32>()
            % 11
    } else {
        first
    };
    (digit != 10).then(|| format!("{}{digit}", text(&numbers)))
}

fn rs_pib(body: &[u32]) -> String {
    let mut product = 10;
    for number in &body[..8] {
        let mut sum = (number + product) % 10;
        if sum == 0 {
            sum = 10;
        }
        product = (sum * 2) % 11;
    }
    format!("{}{}", text(&body[..8]), (11 - product) % 10)
}

/// A German-shaped IBAN with its check digits computed.
fn iban(body: &[u32]) -> String {
    let bban = text(&body[..18]);
    let numeric = format!("{bban}131400");
    let rest = numeric.chars().fold(0u32, |rest, symbol| {
        (rest * 10 + symbol.to_digit(10).unwrap()) % 97
    });
    format!("DE{:02}{bban}", 98 - rest)
}

fn settlement(body: &[u32]) -> (String, String) {
    let bic = format!("04{}", text(&body[..7]));
    let mut account = body[7..26].to_vec();
    let weights = [7, 1, 3];
    let key: Vec<u32> = bic[6..]
        .chars()
        .map(|symbol| symbol.to_digit(10).unwrap())
        .collect();
    for candidate in 0..10 {
        let mut numbers = key.clone();
        numbers.extend(&account);
        numbers.push(candidate);
        let sum: u32 = numbers
            .iter()
            .enumerate()
            .map(|(index, value)| value * weights[index % 3])
            .sum();
        if sum.is_multiple_of(10) {
            account.push(candidate);
            break;
        }
    }
    (bic, text(&account))
}

fn other_last(value: &str, shift: u32) -> String {
    let (head, last) = value.split_at(value.len() - 1);
    let digit = last.parse::<u32>().unwrap();
    format!("{head}{}", (digit + shift) % 10)
}

fn body() -> impl Strategy<Value = Vec<u32>> {
    proptest::collection::vec(0u32..10, 26)
}

proptest! {
    #[test]
    fn a_built_number_passes(body in body()) {
        prop_assert!(inn_ok(&inn10(&body)));
        prop_assert!(inn_ok(&inn12(&body)));
        prop_assert!(ogrn_ok(&ogrn(&body, 13)));
        prop_assert!(ogrn_ok(&ogrn(&body, 15)));
        prop_assert!(rs_pib_ok(&rs_pib(&body)));
        prop_assert!(iban_ok(&iban(&body)));
        if let Some(bin) = kz_bin(&body) {
            prop_assert!(kz_bin_ok(&bin));
        }
        let (bic, account) = settlement(&body);
        prop_assert!(settlement_account_ok(&bic, &account));
    }

    #[test]
    fn another_control_digit_fails(body in body(), shift in 1u32..10) {
        prop_assert!(!inn_ok(&other_last(&inn10(&body), shift)));
        prop_assert!(!inn_ok(&other_last(&inn12(&body), shift)));
        prop_assert!(!ogrn_ok(&other_last(&ogrn(&body, 13), shift)));
        prop_assert!(!ogrn_ok(&other_last(&ogrn(&body, 15), shift)));
        prop_assert!(!rs_pib_ok(&other_last(&rs_pib(&body), shift)));
        if let Some(bin) = kz_bin(&body) {
            prop_assert!(!kz_bin_ok(&other_last(&bin, shift)));
        }
        let (bic, account) = settlement(&body);
        prop_assert!(!settlement_account_ok(&bic, &other_last(&account, shift)));
    }

    #[test]
    fn an_iban_catches_any_single_changed_digit(body in body(), place in 4usize..22, shift in 1u32..10) {
        let valid = iban(&body);
        let mut chars: Vec<char> = valid.chars().collect();
        let digit = chars[place].to_digit(10).unwrap();
        chars[place] = char::from_digit((digit + shift) % 10, 10).unwrap();
        prop_assert!(!iban_ok(&chars.into_iter().collect::<String>()));
    }
}
