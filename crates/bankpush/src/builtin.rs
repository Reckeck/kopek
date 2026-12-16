//! The banks this version knows. A bank gets rules only after its real notifications were seen (spec A3): a
//! guessed wording reads nothing, or reads wrongly. Without rules its notifications still reach the inbox, as
//! texts the user books by hand or writes a rule for.

use std::sync::LazyLock;

use crate::rules::Bank;

/// Every bank of this version.
pub fn builtin() -> &'static [Bank] {
    static BANKS: LazyLock<Vec<Bank>> = LazyLock::new(|| {
        vec![Bank {
            id: "tbank".into(),
            name: "Т-Банк".into(),
            version: 1,
            packages: vec!["com.idamob.tinkoff.android".into()],
            rules: Vec::new(),
        }]
    });
    &BANKS
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::BankRules;

    #[test]
    fn every_bank_compiles_and_no_two_share_an_id_or_a_package() {
        let all = builtin();
        for (index, bank) in all.iter().enumerate() {
            BankRules::new(bank).unwrap();
            for other in &all[..index] {
                assert_ne!(bank.id, other.id);
                assert!(!bank.packages.iter().any(|own| other.packages.contains(own)));
            }
        }
    }
}
