//! The banks this version knows. A bank gets rules only after its real notifications were seen (spec A3): a
//! guessed wording reads nothing, or reads wrongly. Without rules its notifications still reach the inbox, as
//! texts the user books by hand.

use std::sync::LazyLock;

use crate::rules::{Bank, BankRules};

fn known() -> Vec<Bank> {
    vec![Bank {
        id: "tbank".into(),
        name: "Т-Банк".into(),
        version: 1,
        packages: vec!["com.idamob.tinkoff.android".into()],
        rules: Vec::new(),
    }]
}

/// Every bank of this version, compiled once.
pub fn banks() -> &'static [BankRules] {
    static BANKS: LazyLock<Vec<BankRules>> = LazyLock::new(|| {
        known()
            .iter()
            .filter_map(|bank| BankRules::new(bank).ok())
            .collect()
    });
    &BANKS
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_bank_compiles_and_no_two_share_an_id_or_a_package() {
        let all = known();
        assert_eq!(banks().len(), all.len());
        for (index, bank) in all.iter().enumerate() {
            for other in &all[..index] {
                assert_ne!(bank.id, other.id);
                assert!(!bank.packages.iter().any(|own| other.packages.contains(own)));
            }
        }
    }
}
