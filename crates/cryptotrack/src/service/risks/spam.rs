//! `spam_tokens`: unknown tokens that only ever arrived.
//!
//! The quarantine already keeps such a token out of every total and price
//! (`tokens`), so this is not a per-token alarm: it is one summary that makes
//! the user look at the review list once. The tokens' own names are not put
//! into the finding — a spam token's name is the bait.

use std::collections::{BTreeMap, BTreeSet};

use kopek_model::{CryptoDirection, VaultDoc};

use super::limits;
use super::{RiskAction, RiskCode, RiskFinding, Severity, digest16};
use crate::service::positions::crypto_account_counts;
use crate::tokens::{self, TokenStatus};

/// The asset keys of the tokens the summary counts: quarantined with no
/// verdict, not hidden, met in the events, and never sent, swapped away or
/// spent on gas by the user. Events of an account that does not count
/// (archived) are not looked at.
pub(super) fn inbound_only_strangers(doc: &VaultDoc) -> BTreeSet<String> {
    let mut arrived = BTreeSet::new();
    let mut left = BTreeSet::new();
    for event in doc
        .crypto_events
        .iter()
        .filter(|event| crypto_account_counts(doc, &event.account_id))
    {
        for leg in &event.legs {
            match leg.direction {
                CryptoDirection::In => arrived.insert(leg.asset.key()),
                CryptoDirection::Out => left.insert(leg.asset.key()),
            };
        }
        if let Some(gas) = &event.gas {
            left.insert(gas.asset.key());
        }
    }
    doc.crypto_tokens
        .iter()
        .filter(|record| {
            !record.hidden && tokens::status(doc, &record.id()) == TokenStatus::Quarantined
        })
        .map(|record| record.id().key())
        .filter(|key| arrived.contains(key) && !left.contains(key))
        .collect()
}

pub(super) fn findings(doc: &VaultDoc, now: &str) -> Vec<RiskFinding> {
    let strangers = inbound_only_strangers(doc);
    let count = strangers.len();
    if count == 0 {
        return Vec::new();
    }
    let severity = if count >= limits::SPAM_WARNING_COUNT {
        Severity::Warning
    } else {
        Severity::Info
    };
    vec![RiskFinding {
        code: RiskCode::SpamTokens,
        severity,
        // A newly arrived token is a new subject: an old «understood» does not hide it.
        subject: digest16(&strangers.into_iter().collect::<Vec<_>>().join(",")),
        params: BTreeMap::from([("count".to_string(), count.to_string())]),
        at: now.to_string(),
        action: RiskAction::ReviewTokens,
    }]
}

#[cfg(test)]
mod tests {
    use kopek_model::{Chain, CryptoAccount, CryptoAsset, CryptoToken, TokenId, TokenVerdict};

    use super::super::test_support::{NOW, USDC, transfer};
    use super::*;

    const STRANGER: &str = "0x5555555555555555555555555555555555555555";

    fn token(contract: &str) -> CryptoAsset {
        CryptoAsset::Token(TokenId::new(Chain::Ethereum, contract))
    }

    fn met(doc: &mut VaultDoc, contract: &str) {
        if doc.crypto_accounts.is_empty() {
            doc.crypto_accounts.push(CryptoAccount::new(
                "cacc-1",
                "Cold",
                Chain::Ethereum,
                "0xabcd00000000000000000000000000000000ef01",
                "2026-01-01T00:00:00Z",
            ));
        }
        doc.crypto_tokens.push(CryptoToken::new(
            TokenId::new(Chain::Ethereum, contract),
            "CLAIM",
            18,
        ));
        doc.crypto_events.push(transfer(
            &format!("in-{contract}"),
            "2026-12-01T00:00:00Z",
            CryptoDirection::In,
            token(contract),
            "1000",
            "0x9999999999999999999999999999999999999999",
        ));
    }

    #[test]
    fn a_quarantined_token_that_only_arrived_is_one_info_summary() {
        let mut doc = VaultDoc::default();
        met(&mut doc, STRANGER);
        let found = findings(&doc, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].severity, Severity::Info);
        assert_eq!(found[0].params["count"], "1");
        assert_eq!(found[0].action, RiskAction::ReviewTokens);
        assert!(found[0].id().starts_with("spam_tokens|"));
        assert!(!found[0].id().contains(STRANGER));
    }

    #[test]
    fn a_verdict_either_way_takes_the_token_out_of_the_count() {
        for verdict in [TokenVerdict::Rejected, TokenVerdict::Confirmed] {
            let mut doc = VaultDoc::default();
            met(&mut doc, STRANGER);
            doc.crypto_tokens[0].verdict = Some(verdict);
            assert!(findings(&doc, NOW).is_empty());
        }
    }

    #[test]
    fn a_hidden_token_and_a_known_token_are_not_counted() {
        let mut doc = VaultDoc::default();
        met(&mut doc, STRANGER);
        doc.crypto_tokens[0].hidden = true;
        met(&mut doc, USDC);
        assert!(findings(&doc, NOW).is_empty());
    }

    #[test]
    fn a_token_the_user_ever_sent_never_counts() {
        let mut doc = VaultDoc::default();
        met(&mut doc, STRANGER);
        doc.crypto_events.push(transfer(
            "out",
            "2026-12-02T00:00:00Z",
            CryptoDirection::Out,
            token(STRANGER),
            "10",
            "0x9999999999999999999999999999999999999999",
        ));
        assert!(findings(&doc, NOW).is_empty());
    }

    #[test]
    fn two_tokens_are_an_info_and_three_are_a_warning() {
        let mut doc = VaultDoc::default();
        met(&mut doc, STRANGER);
        met(&mut doc, "0x6666666666666666666666666666666666666666");
        assert_eq!(findings(&doc, NOW)[0].severity, Severity::Info);
        met(&mut doc, "0x7777777777777777777777777777777777777777");
        let found = findings(&doc, NOW);
        assert_eq!(found[0].severity, Severity::Warning);
        assert_eq!(found[0].params["count"], "3");
    }

    #[test]
    fn a_token_the_module_registered_and_never_met_is_not_counted() {
        let mut doc = VaultDoc::default();
        doc.crypto_tokens.push(CryptoToken::new(
            TokenId::new(Chain::Ethereum, STRANGER),
            "CLAIM",
            18,
        ));
        assert!(findings(&doc, NOW).is_empty());
    }

    #[test]
    fn a_new_token_is_a_new_subject_and_the_order_of_arrival_is_not() {
        let mut doc = VaultDoc::default();
        met(&mut doc, STRANGER);
        let one = findings(&doc, NOW)[0].subject.clone();
        met(&mut doc, "0x6666666666666666666666666666666666666666");
        let two = findings(&doc, NOW)[0].subject.clone();
        assert_ne!(one, two);
        let mut reversed = VaultDoc::default();
        met(&mut reversed, "0x6666666666666666666666666666666666666666");
        met(&mut reversed, STRANGER);
        assert_eq!(findings(&reversed, NOW)[0].subject, two);
    }

    #[test]
    fn tokens_met_only_by_an_archived_account_are_not_counted() {
        let mut doc = VaultDoc::default();
        met(&mut doc, STRANGER);
        assert_eq!(findings(&doc, NOW).len(), 1);
        doc.crypto_accounts[0].archived = true;
        assert!(findings(&doc, NOW).is_empty());
    }
}
