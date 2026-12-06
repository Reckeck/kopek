//! The put-aside rule and a goal read by currency (budget rework W5): the split is the rule's, a part's percent
//! has no exchange rate in it, and a goal of one target reads as it always did.

use kopek_base::Amount;
use kopek_model::{AssetRef, Envelope, GoalPart, PotShare, PutAsideRule, StoreKind, VaultDoc};
use kopek_testkit::builders::{goal, store};

use super::{FUND_KEY, check_rule, goal_parts, goal_targets, live_rule, split_put_aside};

fn money(raw: &str) -> Amount {
    Amount::parse(raw).unwrap()
}

fn share(pot: &str, raw: &str) -> PotShare {
    PotShare {
        pot: pot.into(),
        share: Some(money(raw)),
        fixed: None,
    }
}

fn fixed(pot: &str, raw: &str) -> PotShare {
    PotShare {
        pot: pot.into(),
        share: None,
        fixed: Some(money(raw)),
    }
}

fn rule(pots: Vec<PotShare>) -> PutAsideRule {
    PutAsideRule { pots }
}

fn envelope(id: &str, goal_id: &str, store_id: &str, code: &str, raw: &str) -> Envelope {
    Envelope {
        id: id.into(),
        store_id: store_id.into(),
        name: id.into(),
        asset: AssetRef::fiat(code, code),
        allocated: money(raw),
        moves: Vec::new(),
        target: None,
        goal_id: Some(goal_id.into()),
        created_at: "2026-01-01T00:00:00Z".into(),
    }
}

#[test]
fn fixed_sums_go_first_then_the_shares_of_the_whole() {
    let split = split_put_aside(
        &rule(vec![
            share(FUND_KEY, "50"),
            fixed("goal:trip", "300"),
            share("envelope:tax", "20"),
        ]),
        money("1000"),
    );
    assert_eq!(
        split,
        vec![
            (FUND_KEY.to_string(), money("500")),
            ("goal:trip".to_string(), money("300")),
            ("envelope:tax".to_string(), money("200")),
        ]
    );
}

#[test]
fn a_line_gets_at_most_what_is_left_and_the_rest_stays_unassigned() {
    let short = split_put_aside(
        &rule(vec![fixed("goal:trip", "800"), share(FUND_KEY, "50")]),
        money("1000"),
    );
    assert_eq!(short[0].1, money("800"));
    assert_eq!(
        short[1].1,
        money("200"),
        "half of 1 000 does not fit after 800"
    );
    let spare = split_put_aside(&rule(vec![share(FUND_KEY, "30")]), money("1000"));
    assert_eq!(spare[0].1, money("300"));
    assert!(
        split_put_aside(&rule(vec![share(FUND_KEY, "30")]), money("-5"))[0]
            .1
            .is_zero()
    );
}

#[test]
fn a_rule_is_refused_when_it_does_not_add_up() {
    assert!(check_rule(&rule(vec![share(FUND_KEY, "50"), fixed("goal:a", "10")])).is_ok());
    assert!(check_rule(&rule(vec![share(FUND_KEY, "60"), share("goal:a", "50")])).is_err());
    assert!(check_rule(&rule(vec![share(FUND_KEY, "10"), share(FUND_KEY, "10")])).is_err());
    assert!(check_rule(&rule(vec![share("wallet:x", "10")])).is_err());
    assert!(check_rule(&rule(vec![share("goal:", "10")])).is_err());
    assert!(check_rule(&rule(vec![fixed("goal:a", "-1")])).is_err());
    let both = PotShare {
        pot: "goal:a".into(),
        share: Some(money("10")),
        fixed: Some(money("10")),
    };
    assert!(check_rule(&rule(vec![both])).is_err());
}

#[test]
fn lines_of_pots_that_are_gone_drop_out_of_the_rule() {
    let mut trip = goal("Trip", "100");
    trip.id = "trip".into();
    let mut loose = envelope("tax", "", "bank", "USD", "5");
    loose.goal_id = None;
    let doc = VaultDoc {
        goals: vec![trip],
        envelopes: vec![loose, envelope("linked", "trip", "bank", "USD", "5")],
        ..VaultDoc::default()
    };
    let live = live_rule(
        &doc,
        &rule(vec![
            share(FUND_KEY, "10"),
            share("goal:trip", "10"),
            share("goal:gone", "10"),
            share("envelope:tax", "10"),
            share("envelope:linked", "10"),
        ]),
    );
    let keys: Vec<&str> = live.pots.iter().map(|line| line.pot.as_str()).collect();
    assert_eq!(keys, ["goal:trip", "envelope:tax"]);
}

/// D3: 2 000 $ and 50 000 ฿ are two targets; each is measured in its own currency.
#[test]
fn a_goal_of_two_currencies_reads_each_part_in_its_own() {
    let bank = store("Bank", StoreKind::Bank);
    let mut trip = goal("Trip", "3400");
    trip.id = "trip".into();
    trip.currency = "usd".into();
    trip.parts = vec![
        GoalPart {
            currency: "usd".into(),
            target_amount: money("2000"),
        },
        GoalPart {
            currency: "thb".into(),
            target_amount: money("50000"),
        },
    ];
    let doc = VaultDoc {
        envelopes: vec![
            envelope("e1", "trip", &bank.id, "USD", "820"),
            envelope("e2", "trip", "other", "USD", "180"),
            envelope("e3", "trip", &bank.id, "THB", "21000"),
            envelope("e4", "trip", &bank.id, "EUR", "40"),
            envelope("e5", "else", &bank.id, "THB", "999"),
        ],
        goals: vec![trip.clone()],
        stores: vec![bank],
        ..VaultDoc::default()
    };
    let parts = goal_parts(&doc, &trip, Amount::ZERO);
    assert_eq!(parts.len(), 3);
    assert_eq!(
        (parts[0].currency.as_str(), parts[0].saved, parts[0].pct),
        ("usd", money("1000"), Some(money("50")))
    );
    assert_eq!(parts[0].places.len(), 2, "two dollar accounts are one part");
    assert_eq!(
        (parts[1].currency.as_str(), parts[1].saved, parts[1].pct),
        ("thb", money("21000"), Some(money("42")))
    );
    // Held in a currency the goal has no target for: shown, without a percent.
    assert_eq!(
        (parts[2].currency.as_str(), parts[2].target, parts[2].pct),
        ("eur", None, None)
    );
}

#[test]
fn a_goal_of_one_target_reads_as_before() {
    let mut car = goal("Car", "1000");
    car.id = "car".into();
    car.currency = "usd".into();
    assert_eq!(goal_targets(&car), vec![("usd".to_string(), money("1000"))]);
    // No envelope: what its share of its accounts is worth.
    let bare = goal_parts(&VaultDoc::default(), &car, money("250"));
    assert_eq!(bare.len(), 1);
    assert_eq!(
        (bare[0].saved, bare[0].pct),
        (money("250"), Some(money("25")))
    );
    assert!(bare[0].places.is_empty());
    // With an envelope: exactly what it earmarks.
    let doc = VaultDoc {
        envelopes: vec![envelope("e1", "car", "bank", "USD", "400")],
        ..VaultDoc::default()
    };
    let backed = goal_parts(&doc, &car, money("400"));
    assert_eq!(
        (backed[0].saved, backed[0].pct),
        (money("400"), Some(money("40")))
    );
}
