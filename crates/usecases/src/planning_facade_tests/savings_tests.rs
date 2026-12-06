//! «Копилки» over an open vault (budget rework W5): a goal that saves in dollars and baht, the pots as one
//! list, and the stored put-aside rule in the list and in the plan's preview.

use crate::Amount;
use crate::model::ids::StoreId;
use crate::model::planning::{GoalPart, PotShare, PutAsideRule};
use crate::model::store::{AssetRef, StoreKind, StoreScope};
use crate::model::vault::FxPoint;
use crate::planning::envelopes::EnvelopeDraft;
use crate::planning::goals::GoalDraft;
use crate::planning::plan_preview::draft_of;
use crate::planning::savings::{PotKind, envelope_key, goal_key};
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::household::envelopes::{
    create_envelope, fund_envelope, fund_goal_in, withdraw_from_goal_in,
};
use crate::usecases::planning::goals::{create_goal, goal_progress};
use crate::usecases::planning::plan_preview::{apply_month_plan, preview_month_plan};
use crate::usecases::planning::savings::list_savings;

const NOW: &str = "2026-03-10T12:00:00Z";

fn thb() -> AssetRef {
    AssetRef::fiat("THB", "Thai Baht")
}

fn baht_rate(vault: &mut Session, per_usd: &str) {
    crate::usecases::money::rates::apply_fx(
        vault,
        &[FxPoint {
            currency: "thb".into(),
            per_usd: amount(per_usd),
            ts: "2026-03-01T00:00:00Z".into(),
            source: "test".into(),
        }],
    );
}

/// A bank with 5 000 $ and 100 000 ฿ (40 ฿ a dollar), earned on 2 March.
fn household() -> (tempfile::TempDir, Session, String) {
    let (dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    quote_usd(&mut vault);
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    for mut earned in [
        income(&bank, "5000", "salary"),
        income_of(&bank, thb(), "100000", "0.025", "salary"),
    ] {
        at(&mut earned, "2026-03-02T10:00:00Z");
        crate::usecases::money::transactions::add_transaction(&mut vault, earned).unwrap();
    }
    baht_rate(&mut vault, "40");
    (dir, vault, bank)
}

fn trip(bank: &str, parts: Vec<GoalPart>) -> GoalDraft {
    GoalDraft {
        name: "Trip".into(),
        active: true,
        target_amount: amount("3250"),
        currency: "usd".into(),
        starts_at: "2026-01-01T00:00:00Z".into(),
        deadline: None,
        priority: 3,
        monthly_commitment: None,
        scope: StoreScope {
            store_ids: vec![bank.into()],
            include_children: true,
        },
        scenario_id: None,
        expected_return: None,
        parts,
    }
}

fn two_parts() -> Vec<GoalPart> {
    vec![
        GoalPart {
            currency: "USD".into(),
            target_amount: amount("2000"),
        },
        GoalPart {
            currency: "thb".into(),
            target_amount: amount("50000"),
        },
    ]
}

#[test]
fn a_goal_saves_in_dollars_and_baht_and_a_rate_moves_no_part() {
    let (_dir, mut vault, bank) = household();
    let goal = create_goal(&mut vault, trip(&bank, two_parts())).unwrap();
    assert_eq!(goal.parts[0].currency, "usd", "codes are stored lowercase");
    let store_id = StoreId::from(&bank);
    let put = |vault: &mut Session, raw: &str, code: Option<&str>| {
        fund_goal_in(vault, &goal.id, &store_id, amount(raw), code).unwrap()
    };
    assert_eq!(put(&mut vault, "500", None), amount("500"));
    assert_eq!(put(&mut vault, "20000", Some("THB")), amount("20000"));
    assert!(
        fund_goal_in(&mut vault, &goal.id, &store_id, amount("1"), Some("eur")).is_err(),
        "the goal does not save in euro"
    );

    let read = |vault: &Session| {
        goal_progress(&vault.books(), secs(NOW), "UTC")
            .into_iter()
            .next()
            .unwrap()
    };
    let before = read(&vault);
    assert_eq!(before.parts.len(), 2);
    assert_eq!(
        (before.parts[0].saved, before.parts[0].pct),
        (amount("500"), Some(amount("25")))
    );
    assert_eq!(
        (before.parts[1].saved, before.parts[1].pct),
        (amount("20000"), Some(amount("40")))
    );
    // 500 + 20 000 / 40 = 1 000 of 2 000 + 50 000 / 40 = 3 250.
    assert_eq!(before.saved, amount("1000"));
    assert_eq!(before.pct, amount("30.8"));

    baht_rate(&mut vault, "25");
    let after = read(&vault);
    assert_eq!(
        after.parts, before.parts,
        "a part is measured in its own currency"
    );
    assert_ne!(after.pct, before.pct, "the whole is valued at today's rate");

    // Back from the baht part only.
    let back = withdraw_from_goal_in(&mut vault, &goal.id, &store_id, amount("5000"), Some("thb"))
        .unwrap();
    assert_eq!(back, amount("5000"));
    let last = read(&vault);
    assert_eq!(last.parts[0].saved, amount("500"));
    assert_eq!(last.parts[1].saved, amount("15000"));
}

#[test]
fn goals_envelopes_and_the_rule_are_one_list_of_pots() {
    let (_dir, mut vault, bank) = household();
    let goal = create_goal(&mut vault, trip(&bank, two_parts())).unwrap();
    let store_id = StoreId::from(&bank);
    fund_goal_in(&mut vault, &goal.id, &store_id, amount("500"), None).unwrap();
    fund_goal_in(
        &mut vault,
        &goal.id,
        &store_id,
        amount("20000"),
        Some("thb"),
    )
    .unwrap();
    let taxes = create_envelope(
        &mut vault,
        EnvelopeDraft {
            store_id: bank.clone(),
            name: "Taxes".into(),
            asset: usd(),
            target: None,
            goal_id: None,
        },
    )
    .unwrap();
    fund_envelope(&mut vault, &taxes.id, amount("300")).unwrap();

    let mut draft = draft_of(&vault.doc.settings);
    draft.savings_rate = amount("0.2");
    draft.manual_income = Some(amount("5000"));
    let rule = PutAsideRule {
        pots: vec![
            PotShare {
                pot: envelope_key(&taxes.id),
                share: None,
                fixed: Some(amount("100")),
            },
            PotShare {
                pot: goal_key(&goal.id),
                share: Some(amount("50")),
                fixed: None,
            },
            PotShare {
                pot: "goal:gone".into(),
                share: Some(amount("10")),
                fixed: None,
            },
        ],
    };
    draft.put_aside = Some(rule.clone());

    let preview = preview_month_plan(&vault, &draft, &[], secs(NOW), "UTC").unwrap();
    assert!(preview.changed);
    let pool = preview.after.put_aside;
    assert!(pool.is_positive());
    let effect = |key: &str| {
        preview
            .goals
            .iter()
            .find(|effect| effect.pot == key)
            .unwrap_or_else(|| panic!("no effect for {key}"))
    };
    assert_eq!(effect(&envelope_key(&taxes.id)).adds_after, amount("100"));
    assert_eq!(effect(&goal_key(&goal.id)).adds_after, pool / amount("2"));
    assert_eq!(preview.goals.len(), 2, "a pot that is gone gets nothing");
    assert!(
        vault.doc.settings.put_aside.is_empty(),
        "a preview stores nothing"
    );

    let settings = apply_month_plan(&mut vault, &draft).unwrap();
    assert_eq!(settings.put_aside, rule);
    // A draft that names no rule keeps the stored one.
    draft.put_aside = None;
    assert_eq!(
        apply_month_plan(&mut vault, &draft).unwrap().put_aside,
        rule
    );

    let list = list_savings(&vault, secs(NOW), "UTC");
    assert_eq!(list.currency, "usd");
    let kinds: Vec<PotKind> = list.pots.iter().map(|pot| pot.kind).collect();
    assert_eq!(kinds, [PotKind::Goal, PotKind::Envelope]);
    let (trip_pot, tax_pot) = (&list.pots[0], &list.pots[1]);
    assert_eq!(trip_pot.balances.len(), 2);
    assert_eq!(trip_pot.total, amount("1000"));
    assert_eq!(trip_pot.target_total, Some(amount("3250")));
    assert_eq!(trip_pot.month_planned, list.put_aside / amount("2"));
    assert_eq!(tax_pot.month_planned, amount("100"));
    assert_eq!((tax_pot.total, tax_pot.pct), (amount("300"), None));
    assert_eq!(
        list.unassigned,
        list.put_aside - trip_pot.month_planned - amount("100")
    );
    assert_eq!(list.total, amount("1300"));
    let held = |code: &str| {
        list.by_currency
            .iter()
            .find(|sum| sum.currency == code)
            .map(|sum| sum.amount)
    };
    assert_eq!(held("usd"), Some(amount("800")));
    assert_eq!(held("thb"), Some(amount("20000")));
    assert_eq!(
        list.rule.pots.len(),
        2,
        "the list shows the live lines only"
    );
}

#[test]
fn a_rule_that_does_not_add_up_is_refused() {
    let (_dir, mut vault, _bank) = household();
    let mut draft = draft_of(&vault.doc.settings);
    let line = |share: &str| PotShare {
        pot: "fund".into(),
        share: Some(amount(share)),
        fixed: None,
    };
    draft.put_aside = Some(PutAsideRule {
        pots: vec![line("120")],
    });
    assert!(preview_month_plan(&vault, &draft, &[], secs(NOW), "UTC").is_err());
    assert!(apply_month_plan(&mut vault, &draft).is_err());
    assert!(vault.doc.settings.put_aside.is_empty());
    let _ = Amount::ZERO;
}

/// W5c: a goal that is the fund gives its row to the fund — one pot, the goal's targets and plan on it, the
/// money counted once.
#[test]
fn the_goal_that_is_the_fund_is_one_pot_with_it() {
    use crate::model::store::Purpose;
    use crate::usecases::planning::emergency::set_emergency_fund;
    let (_dir, mut vault, bank) = household();
    let reserve = store(&mut vault, "Reserve", StoreKind::Bank, None);
    vault
        .doc
        .stores
        .iter_mut()
        .find(|entry| entry.id == reserve)
        .unwrap()
        .purpose = Purpose::Savings;
    let goal = create_goal(&mut vault, trip(&bank, Vec::new())).unwrap();
    fund_goal_in(
        &mut vault,
        &goal.id,
        &StoreId::from(&bank),
        amount("500"),
        None,
    )
    .unwrap();
    let mut fund = vault.doc.emergency_fund.clone();
    fund.scope.store_ids = vec![reserve.clone()];
    set_emergency_fund(&mut vault, fund.clone()).unwrap();

    let apart = list_savings(&vault, secs(NOW), "UTC");
    let kinds: Vec<PotKind> = apart.pots.iter().map(|pot| pot.kind).collect();
    assert_eq!(kinds, [PotKind::Fund, PotKind::Goal]);

    fund.goal_id = Some(goal.id.clone());
    set_emergency_fund(&mut vault, fund.clone()).unwrap();
    let list = list_savings(&vault, secs(NOW), "UTC");
    assert_eq!(list.pots.len(), 1);
    let pot = &list.pots[0];
    assert_eq!((pot.kind, pot.id.as_ref()), (PotKind::Fund, Some(&goal.id)));
    assert_eq!(pot.balances, apart.pots[1].balances);
    assert_eq!(list.total, apart.total);
    assert_eq!(list.by_currency, apart.by_currency);

    fund.goal_id = Some("gone".into());
    assert_eq!(set_emergency_fund(&mut vault, fund).unwrap().goal_id, None);
}
