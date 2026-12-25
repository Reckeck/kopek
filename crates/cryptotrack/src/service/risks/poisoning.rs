//! `address_poisoning`: an inbound dust transfer from a lookalike of an
//! address the user sent to. The scammer grinds an address whose first and
//! last characters match a real counterparty and sends dust from it, hoping
//! the user later copies it out of the history.
//!
//! Wave 1 covers dust only: zero-value transfers never reach
//! `doc.crypto_events` (`engine::normalize` drops them). EVM networks only.

use std::collections::{BTreeMap, BTreeSet};

use chrono::{DateTime, Duration, Utc};

use kopek_base::Amount;
use kopek_model::{CryptoAsset, CryptoDirection, CryptoTx, VaultDoc, is_evm};

use super::limits;
use super::{RiskAction, RiskCode, RiskFinding, Severity};
use crate::service::positions::crypto_account_counts;

/// The 40 hex characters of an EVM address, lowercase; `None` for anything
/// else.
fn hex_of(address: &str) -> Option<String> {
    let hex = address
        .trim()
        .strip_prefix("0x")
        .or_else(|| address.trim().strip_prefix("0X"))?;
    (hex.len() == 40 && hex.chars().all(|letter| letter.is_ascii_hexdigit()))
        .then(|| hex.to_ascii_lowercase())
}

/// Whether two addresses are different and agree in their first and last
/// [`limits::LOOKALIKE_EDGE_CHARS`] hex characters.
pub(super) fn lookalike(left: &str, right: &str) -> bool {
    let (Some(left), Some(right)) = (hex_of(left), hex_of(right)) else {
        return false;
    };
    let edge = limits::LOOKALIKE_EDGE_CHARS;
    left != right
        && left[..edge] == right[..edge]
        && left[left.len() - edge..] == right[right.len() - edge..]
}

fn moment(time: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(time)
        .ok()
        .map(|parsed| parsed.with_timezone(&Utc))
}

/// The other side of every leg of one direction: the leg's own counterparty,
/// else the sender or the recipient of the transaction.
fn other_sides(event: &CryptoTx, direction: CryptoDirection) -> Vec<String> {
    let fallback = match direction {
        CryptoDirection::In => &event.from,
        CryptoDirection::Out => &event.to,
    };
    event
        .legs
        .iter()
        .filter(|leg| leg.direction == direction)
        .filter_map(|leg| hex_of(leg.counterparty.as_deref().unwrap_or(fallback)))
        .map(|hex| format!("0x{hex}"))
        .collect()
}

/// `price` is USD for one unit now, `None` for a token that is quarantined
/// or has no price: such an inbound is dust whatever its quantity.
pub(super) fn findings(
    doc: &VaultDoc,
    now: &str,
    price: &dyn Fn(&CryptoAsset) -> Option<Amount>,
) -> Vec<RiskFinding> {
    let Some(now) = moment(now) else {
        return Vec::new();
    };
    let since = now - Duration::days(limits::POISONING_WINDOW_DAYS);
    let own: BTreeSet<String> = doc
        .crypto_accounts
        .iter()
        .filter_map(|account| hex_of(&account.address))
        .map(|hex| format!("0x{hex}"))
        .collect();
    let hidden: BTreeSet<&str> = doc
        .crypto_overrides
        .iter()
        .filter(|correction| correction.hidden)
        .map(|correction| correction.event_id.as_str())
        .collect();

    // Every address the user sent to, with the moments of the sends.
    let mut sent: BTreeMap<String, Vec<DateTime<Utc>>> = BTreeMap::new();
    let recent = |event: &&CryptoTx| {
        is_evm(event.chain)
            && crypto_account_counts(doc, &event.account_id)
            && moment(&event.time).is_some_and(|at| at >= since && at <= now)
    };
    for event in doc.crypto_events.iter().filter(recent) {
        let Some(at) = moment(&event.time) else {
            continue;
        };
        for recipient in other_sides(event, CryptoDirection::Out) {
            if !own.contains(&recipient) {
                sent.entry(recipient).or_default().push(at);
            }
        }
    }

    // fake address -> (severity, real address, event id, time of the newest inbound).
    let mut found: BTreeMap<String, (Severity, String, &CryptoTx)> = BTreeMap::new();
    for event in doc.crypto_events.iter().filter(recent) {
        let Some(at) = moment(&event.time) else {
            continue;
        };
        let dust = event
            .legs
            .iter()
            .filter(|leg| leg.direction == CryptoDirection::In)
            .all(|leg| match price(&leg.asset) {
                None => true,
                Some(unit) => leg
                    .amount
                    .checked_mul(unit)
                    .is_some_and(|worth| worth < limits::dust_usd()),
            });
        if !dust {
            continue;
        }
        for sender in other_sides(event, CryptoDirection::In) {
            if own.contains(&sender) {
                continue;
            }
            let sends = sent.get(&sender).map(Vec::as_slice).unwrap_or_default();
            // An address the user already sent to before it wrote is a
            // counterparty of theirs, not a copy of one.
            if sends.iter().any(|sent_at| *sent_at < at) {
                continue;
            }
            let Some(real) = sent.keys().find(|real| lookalike(real, &sender)) else {
                continue;
            };
            let worked = sends.iter().any(|sent_at| *sent_at >= at);
            // Hiding the operation is the user's "seen it"; a send to the
            // fake address afterwards is past that.
            if !worked && hidden.contains(event.id.as_str()) {
                continue;
            }
            let severity = if worked {
                Severity::Danger
            } else {
                Severity::Warning
            };
            let newer = found
                .get(&sender)
                .is_none_or(|(_, _, known)| known.time < event.time);
            if newer {
                found.insert(sender, (severity, real.clone(), event));
            }
        }
    }
    found
        .into_iter()
        .map(|(fake, (severity, real, event))| RiskFinding {
            code: RiskCode::AddressPoisoning,
            severity,
            subject: fake.clone(),
            params: BTreeMap::from([
                ("fake".to_string(), fake),
                ("real".to_string(), real),
                (
                    "sent_to_fake".to_string(),
                    (severity == Severity::Danger).to_string(),
                ),
            ]),
            at: event.time.clone(),
            action: RiskAction::OpenOperation {
                event_id: event.id.clone(),
            },
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use kopek_model::{Chain, CryptoAccount, CryptoOverride, TokenId};
    use proptest::prelude::*;

    use super::super::test_support::{NOW, USDC, amount, transfer};
    use super::*;

    const ME: &str = "0xabcd00000000000000000000000000000000ef01";
    const REAL: &str = "0xaaaa000000000000000000000000000000001111";
    const FAKE: &str = "0xaaaa999999999999999999999999999999991111";

    fn usdc() -> CryptoAsset {
        CryptoAsset::Token(TokenId::new(Chain::Ethereum, USDC))
    }

    fn one_dollar(_asset: &CryptoAsset) -> Option<Amount> {
        Some(amount("1"))
    }

    fn sent_to(id: &str, time: &str, recipient: &str) -> CryptoTx {
        transfer(id, time, CryptoDirection::Out, usdc(), "500", recipient)
    }

    fn received(id: &str, time: &str, quantity: &str, sender: &str) -> CryptoTx {
        transfer(id, time, CryptoDirection::In, usdc(), quantity, sender)
    }

    fn doc_with(events: Vec<CryptoTx>) -> VaultDoc {
        VaultDoc {
            crypto_accounts: vec![CryptoAccount::new(
                "cacc-1",
                "Cold",
                Chain::Ethereum,
                ME,
                "2026-01-01T00:00:00Z",
            )],
            crypto_events: events,
            ..VaultDoc::default()
        }
    }

    fn poisoned() -> VaultDoc {
        doc_with(vec![
            sent_to("out-1", "2026-11-01T00:00:00Z", REAL),
            received("in-1", "2026-11-02T00:00:00Z", "0.01", FAKE),
        ])
    }

    #[test]
    fn the_matcher_wants_four_and_four_and_a_different_address() {
        assert!(lookalike(REAL, FAKE));
        assert!(lookalike(&REAL.to_uppercase().replace("0X", "0x"), FAKE));
        assert!(!lookalike(REAL, REAL));
        assert!(!lookalike(
            REAL,
            "0xaaaa999999999999999999999999999999992111"
        ));
        assert!(!lookalike(
            REAL,
            "0xaaab999999999999999999999999999999991111"
        ));
        assert!(!lookalike(REAL, "not an address"));
    }

    proptest! {
        #[test]
        fn an_address_never_matches_itself_and_matching_is_symmetric(
            left in "0x[0-9a-fA-F]{40}",
            middle in "[0-9a-f]{32}",
            right in "0x[0-9a-f]{40}",
        ) {
            prop_assert!(!lookalike(&left, &left));
            prop_assert!(!lookalike(&left, &left.to_lowercase()));
            prop_assert_eq!(lookalike(&left, &right), lookalike(&right, &left));
            // A ground lookalike of `left`: same edges, another middle.
            let lower = left.to_lowercase();
            let ground = format!("{}{middle}{}", &lower[..6], &lower[38..]);
            prop_assert_eq!(lookalike(&left, &ground), ground != lower);
            prop_assert_eq!(lookalike(&ground, &left), ground != lower);
        }
    }

    #[test]
    fn incoming_dust_from_a_lookalike_of_a_recipient_is_a_warning() {
        let found = findings(&poisoned(), NOW, &one_dollar);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].code, RiskCode::AddressPoisoning);
        assert_eq!(found[0].severity, Severity::Warning);
        assert_eq!(found[0].subject, FAKE);
        assert_eq!(found[0].params["fake"], FAKE);
        assert_eq!(found[0].params["real"], REAL);
        assert_eq!(found[0].at, "2026-11-02T00:00:00Z");
        assert_eq!(
            found[0].action,
            RiskAction::OpenOperation {
                event_id: "in-1".into()
            }
        );
    }

    #[test]
    fn dust_is_under_one_dollar_or_a_token_with_no_price() {
        let at_the_line = doc_with(vec![
            sent_to("out-1", "2026-11-01T00:00:00Z", REAL),
            received("in-1", "2026-11-02T00:00:00Z", "1", FAKE),
        ]);
        assert!(findings(&at_the_line, NOW, &one_dollar).is_empty());
        let under = doc_with(vec![
            sent_to("out-1", "2026-11-01T00:00:00Z", REAL),
            received("in-1", "2026-11-02T00:00:00Z", "0.99", FAKE),
        ]);
        assert_eq!(findings(&under, NOW, &one_dollar).len(), 1);
        let unpriced = doc_with(vec![
            sent_to("out-1", "2026-11-01T00:00:00Z", REAL),
            received("in-1", "2026-11-02T00:00:00Z", "1000000", FAKE),
        ]);
        assert_eq!(findings(&unpriced, NOW, &|_| None).len(), 1);
    }

    #[test]
    fn other_last_characters_or_no_send_at_all_is_not_poisoning() {
        let other = doc_with(vec![
            sent_to("out-1", "2026-11-01T00:00:00Z", REAL),
            received(
                "in-1",
                "2026-11-02T00:00:00Z",
                "0.01",
                "0xaaaa999999999999999999999999999999992222",
            ),
        ]);
        assert!(findings(&other, NOW, &one_dollar).is_empty());
        let never_sent = doc_with(vec![received("in-1", "2026-11-02T00:00:00Z", "0.01", FAKE)]);
        assert!(findings(&never_sent, NOW, &one_dollar).is_empty());
    }

    #[test]
    fn the_followed_addresses_themselves_are_never_fake_or_real() {
        // A second followed address that looks like the recipient.
        let mut doc = poisoned();
        doc.crypto_accounts.push(CryptoAccount::new(
            "cacc-2",
            "Hot",
            Chain::Ethereum,
            FAKE,
            "2026-01-01T00:00:00Z",
        ));
        assert!(findings(&doc, NOW, &one_dollar).is_empty());
    }

    #[test]
    fn sending_to_the_fake_address_afterwards_is_a_danger() {
        let mut doc = poisoned();
        doc.crypto_events
            .push(sent_to("out-2", "2026-11-03T00:00:00Z", FAKE));
        let found = findings(&doc, NOW, &one_dollar);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].severity, Severity::Danger);
        assert_eq!(found[0].params["sent_to_fake"], "true");
    }

    #[test]
    fn an_address_the_user_sent_to_before_it_wrote_is_a_counterparty() {
        let doc = doc_with(vec![
            sent_to("out-1", "2026-10-01T00:00:00Z", REAL),
            sent_to("out-2", "2026-10-02T00:00:00Z", FAKE),
            received("in-1", "2026-11-02T00:00:00Z", "0.01", FAKE),
        ]);
        assert!(findings(&doc, NOW, &one_dollar).is_empty());
    }

    #[test]
    fn transfers_older_than_the_window_are_not_looked_at() {
        let old_dust = doc_with(vec![
            sent_to("out-1", "2025-11-01T00:00:00Z", REAL),
            received("in-1", "2025-11-02T00:00:00Z", "0.01", FAKE),
        ]);
        assert!(findings(&old_dust, NOW, &one_dollar).is_empty());
        let old_send = doc_with(vec![
            sent_to("out-1", "2025-11-01T00:00:00Z", REAL),
            received("in-1", "2026-11-02T00:00:00Z", "0.01", FAKE),
        ]);
        assert!(findings(&old_send, NOW, &one_dollar).is_empty());
    }

    #[test]
    fn a_network_that_is_not_evm_is_not_covered() {
        let mut doc = poisoned();
        for event in &mut doc.crypto_events {
            event.chain = Chain::Solana;
        }
        assert!(findings(&doc, NOW, &one_dollar).is_empty());
    }

    #[test]
    fn hiding_the_operation_quiets_the_warning_and_not_the_danger() {
        let mut doc = poisoned();
        doc.crypto_overrides.push(CryptoOverride {
            id: "ovr-1".into(),
            event_id: "in-1".into(),
            kind: None,
            comment: None,
            categories: Vec::new(),
            flow_id: None,
            contact_id: None,
            not_exchange: false,
            hidden: true,
            fiat_tx_id: None,
            attached: None,
            updated_at: NOW.into(),
        });
        assert!(findings(&doc, NOW, &one_dollar).is_empty());
        doc.crypto_events
            .push(sent_to("out-2", "2026-11-03T00:00:00Z", FAKE));
        assert_eq!(
            findings(&doc, NOW, &one_dollar)[0].severity,
            Severity::Danger
        );
    }

    #[test]
    fn nothing_of_an_archived_account_is_looked_at() {
        let mut doc = poisoned();
        assert_eq!(findings(&doc, NOW, &one_dollar).len(), 1);
        doc.crypto_accounts[0].archived = true;
        assert!(findings(&doc, NOW, &one_dollar).is_empty());
    }
}
