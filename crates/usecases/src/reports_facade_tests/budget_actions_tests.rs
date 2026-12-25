//! The Budget page's «what to do» list: each code, its numbers, the order, and the dismissals. «Now» is the evening of
//! 2026-11-20 UTC, day 20 of 30.

use crate::model::planning::{
    BudgetPeriod, BudgetTarget, Schedule, TransactionDraft, WorkdayShift,
};
use crate::model::store::{StoreKind, StoreScope};
use crate::model::transaction::{AccountRef, Transaction};
use crate::planning::automations::AutomationDraft;
use crate::planning::budget::BudgetDraft;
use crate::planning::flows::Basis;
use crate::planning::goals::GoalDraft;
use crate::service::Session;
use crate::service::test_support::*;
use crate::usecases::reports::budget_actions::{
    BudgetAction, BudgetActionCode, BudgetActionExtra, budget_actions, dismiss_budget_action,
};

const ZONE: &str = "UTC";

fn now() -> i64 {
    secs("2026-11-20T12:00:00Z")
}

fn vault_with_bank() -> (tempfile::TempDir, Session, String) {
    let (dir, mut vault) = empty_vault();
    vault.set_base_currency("usd");
    quote_usd(&mut vault);
    let bank = store(&mut vault, "Bank", StoreKind::Bank, None);
    let mut salary = income(&bank, "5000", "salary");
    at(&mut salary, "2026-06-01T09:00:00Z");
    crate::usecases::money::transactions::add_transaction(&mut vault, salary).unwrap();
    (dir, vault, bank)
}

fn spend(vault: &mut Session, bank: &str, sum: &str, note: &str, category: &str, stamp: &str) {
    let mut tx = payment(bank, sum, note);
    tx.meta_mut().categories = vec![category.into()];
    at(&mut tx, stamp);
    crate::usecases::money::transactions::add_transaction(vault, tx).unwrap();
}

fn limit(vault: &mut Session, category: &str, raw: &str) {
    crate::usecases::planning::budget::create_budget(
        vault,
        BudgetDraft {
            active: true,
            target: BudgetTarget::Category(category.into()),
            period: BudgetPeriod::Month,
            limit: amount(raw),
            currency: "usd".into(),
            warn: true,
        },
    )
    .unwrap();
}

fn read(vault: &Session, month: &str) -> Vec<BudgetAction> {
    budget_actions(&vault.books(), month, Basis::Period, now(), ZONE).unwrap()
}

fn of_code(actions: &[BudgetAction], code: BudgetActionCode) -> Vec<&BudgetAction> {
    actions
        .iter()
        .filter(|action| action.code == code)
        .collect()
}

fn monthly_subscription(vault: &mut Session, bank: &str) {
    for month in ["06", "07", "08", "09", "10"] {
        spend(
            vault,
            bank,
            "4.99",
            "Music",
            "subscriptions",
            &format!("2026-{month}-15T09:00:00Z"),
        );
    }
}

fn saving_goal(vault: &mut Session, savings: &str, commitment: &str) -> String {
    crate::usecases::planning::goals::create_goal(
        vault,
        GoalDraft {
            name: "Cushion".into(),
            active: true,
            target_amount: amount("2400"),
            currency: "usd".into(),
            starts_at: "2026-06-01T00:00:00Z".into(),
            deadline: Some("2026-12-31T00:00:00Z".into()),
            priority: 3,
            monthly_commitment: Some(amount(commitment)),
            scope: StoreScope {
                store_ids: vec![savings.to_owned()],
                include_children: true,
            },
            scenario_id: None,
            expected_return: None,
            parts: Vec::new(),
        },
    )
    .unwrap()
    .id
}

fn usd_transfer(from: &str, to: &str, raw: &str) -> Transaction {
    transfer_between(
        AccountRef::Store(from.into()),
        AccountRef::Store(to.into()),
        usd(),
        raw,
    )
}

fn automation(name: &str, template: TransactionDraft) -> AutomationDraft {
    AutomationDraft {
        time: None,
        asks: false,
        for_month_offset: None,
        operation_template_id: None,
        mandatory: None,
        optional: false,
        name: name.into(),
        active: true,
        preset: None,
        schedule: Schedule::Monthly { day: 15 },
        starts_at: "2026-06-01T00:00:00Z".into(),
        template,
        amount_mode: Default::default(),
        workday_shift: WorkdayShift::Back,
        property_id: None,
    }
}

#[test]
fn a_category_over_its_limit_is_overspent_with_the_overrun() {
    let (_dir, mut vault, bank) = vault_with_bank();
    limit(&mut vault, "groceries", "100");
    for (month, sum) in [("08", "60"), ("09", "90"), ("10", "120")] {
        spend(
            &mut vault,
            &bank,
            sum,
            "food",
            "groceries",
            &format!("2026-{month}-10T09:00:00Z"),
        );
    }
    spend(
        &mut vault,
        &bank,
        "150",
        "food",
        "groceries",
        "2026-11-05T09:00:00Z",
    );
    let actions = read(&vault, "2026-11");
    let over = of_code(&actions, BudgetActionCode::Overspent);
    assert_eq!(over.len(), 1);
    assert_eq!(over[0].subject_id.as_deref(), Some("groceries"));
    assert_eq!(over[0].amount, Some(amount("50")));
    assert_eq!(over[0].limit, Some(amount("100")));
    assert_eq!(over[0].usual, Some(amount("90")));
    assert_eq!(over[0].forecast, Some(amount("225")));
    assert!(of_code(&actions, BudgetActionCode::ForecastOver).is_empty());
}

#[test]
fn a_pace_that_crosses_the_limit_is_forecast_over_in_the_running_month_only() {
    let (_dir, mut vault, bank) = vault_with_bank();
    limit(&mut vault, "groceries", "100");
    spend(
        &mut vault,
        &bank,
        "80",
        "food",
        "groceries",
        "2026-11-10T09:00:00Z",
    );
    let actions = read(&vault, "2026-11");
    let forecast = of_code(&actions, BudgetActionCode::ForecastOver);
    assert_eq!(forecast.len(), 1);
    assert_eq!(forecast[0].amount, Some(amount("20")));
    assert!(of_code(&actions, BudgetActionCode::Overspent).is_empty());
    assert!(read(&vault, "2026-10").is_empty());
}

#[test]
fn a_category_without_a_limit_that_grew_three_months_is_growing() {
    let (_dir, mut vault, bank) = vault_with_bank();
    for (month, sum) in [("07", "10"), ("08", "20"), ("09", "30"), ("10", "40")] {
        spend(
            &mut vault,
            &bank,
            sum,
            "fun",
            "entertainment",
            &format!("2026-{month}-10T09:00:00Z"),
        );
    }
    let actions = read(&vault, "2026-11");
    let growing = of_code(&actions, BudgetActionCode::GrowingUnlimited);
    assert_eq!(growing.len(), 1);
    assert_eq!(growing[0].subject_id.as_deref(), Some("entertainment"));
    assert_eq!(growing[0].amount, Some(amount("30")));
    assert_eq!(
        growing[0].extra,
        Some(BudgetActionExtra::Growing {
            first: amount("10"),
            last: amount("40"),
            months: 3
        })
    );
}

#[test]
fn two_rises_or_a_limit_are_not_growth() {
    let (_dir, mut vault, bank) = vault_with_bank();
    for (month, sum) in [("08", "20"), ("09", "30"), ("10", "40")] {
        spend(
            &mut vault,
            &bank,
            sum,
            "fun",
            "entertainment",
            &format!("2026-{month}-10T09:00:00Z"),
        );
    }
    assert!(of_code(&read(&vault, "2026-11"), BudgetActionCode::GrowingUnlimited).is_empty());
    spend(
        &mut vault,
        &bank,
        "5",
        "fun",
        "entertainment",
        "2026-07-10T09:00:00Z",
    );
    assert_eq!(
        of_code(&read(&vault, "2026-11"), BudgetActionCode::GrowingUnlimited).len(),
        1
    );
    limit(&mut vault, "entertainment", "500");
    assert!(of_code(&read(&vault, "2026-11"), BudgetActionCode::GrowingUnlimited).is_empty());
}

#[test]
fn a_goal_getting_less_than_it_needs_is_behind() {
    let (_dir, mut vault, bank) = vault_with_bank();
    let savings = store(&mut vault, "Savings", StoreKind::Bank, None);
    let goal = saving_goal(&mut vault, &savings, "300");
    let mut put = usd_transfer(&bank, &savings, "100");
    at(&mut put, "2026-11-03T09:00:00Z");
    crate::usecases::money::transactions::add_transaction(&mut vault, put).unwrap();
    let actions = read(&vault, "2026-11");
    let behind = of_code(&actions, BudgetActionCode::GoalBehind);
    assert_eq!(behind.len(), 1);
    assert_eq!(behind[0].subject_id.as_deref(), Some(goal.as_str()));
    assert_eq!(behind[0].subject_name.as_deref(), Some("Cushion"));
    assert!(behind[0].amount.is_some_and(|gap| gap >= amount("200")));
    let Some(BudgetActionExtra::Goal {
        contributed,
        automated,
        ..
    }) = &behind[0].extra
    else {
        panic!("goal extra");
    };
    assert_eq!(*contributed, amount("100"));
    assert!(!automated);
}

#[test]
fn a_goal_met_by_this_months_contributions_is_not_behind() {
    let (_dir, mut vault, bank) = vault_with_bank();
    let savings = store(&mut vault, "Savings", StoreKind::Bank, None);
    saving_goal(&mut vault, &savings, "100");
    let mut put = usd_transfer(&bank, &savings, "2400");
    at(&mut put, "2026-11-03T09:00:00Z");
    crate::usecases::money::transactions::add_transaction(&mut vault, put).unwrap();
    assert!(of_code(&read(&vault, "2026-11"), BudgetActionCode::GoalBehind).is_empty());
}

#[test]
fn a_goal_an_automation_funds_says_so() {
    let (_dir, mut vault, bank) = vault_with_bank();
    let savings = store(&mut vault, "Savings", StoreKind::Bank, None);
    saving_goal(&mut vault, &savings, "300");
    let Transaction::Transfer(template) = usd_transfer(&bank, &savings, "50") else {
        unreachable!()
    };
    crate::usecases::planning::automations::create_automation(
        &mut vault,
        automation("To savings", TransactionDraft::Transfer(template)),
    )
    .unwrap();
    let actions = read(&vault, "2026-11");
    let Some(BudgetActionExtra::Goal { automated, .. }) =
        &of_code(&actions, BudgetActionCode::GoalBehind)[0].extra
    else {
        panic!("goal extra");
    };
    assert!(*automated);
}

#[test]
fn a_payment_repeating_every_month_without_an_automation_is_offered() {
    let (_dir, mut vault, bank) = vault_with_bank();
    monthly_subscription(&mut vault, &bank);
    let actions = read(&vault, "2026-11");
    let found = of_code(&actions, BudgetActionCode::RecurringUnautomated);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].subject_name.as_deref(), Some("Music"));
    assert_eq!(found[0].amount, Some(amount("4.99")));
    assert_eq!(
        found[0].extra,
        Some(BudgetActionExtra::Recurring {
            category_id: Some("subscriptions".into()),
            category_name: None,
            day: 15,
            months: 5
        })
    );
}

#[test]
fn an_automation_for_the_same_payment_hides_it() {
    let (_dir, mut vault, bank) = vault_with_bank();
    monthly_subscription(&mut vault, &bank);
    let Transaction::Payment(mut template) = payment(&bank, "4.99", "Music") else {
        unreachable!()
    };
    template.meta.categories = vec!["subscriptions".into()];
    template.to = Some(AccountRef::Raw("Music".into()));
    crate::usecases::planning::automations::create_automation(
        &mut vault,
        automation("Music", TransactionDraft::Payment(template)),
    )
    .unwrap();
    assert!(
        of_code(
            &read(&vault, "2026-11"),
            BudgetActionCode::RecurringUnautomated
        )
        .is_empty()
    );
}

#[test]
fn items_come_most_important_first() {
    let (_dir, mut vault, bank) = vault_with_bank();
    monthly_subscription(&mut vault, &bank);
    limit(&mut vault, "groceries", "100");
    spend(
        &mut vault,
        &bank,
        "150",
        "food",
        "groceries",
        "2026-11-05T09:00:00Z",
    );
    for (month, sum) in [("07", "10"), ("08", "20"), ("09", "30"), ("10", "40")] {
        spend(
            &mut vault,
            &bank,
            sum,
            "fun",
            "entertainment",
            &format!("2026-{month}-10T09:00:00Z"),
        );
    }
    let codes: Vec<BudgetActionCode> = read(&vault, "2026-11")
        .iter()
        .map(|action| action.code)
        .collect();
    assert_eq!(
        codes,
        [
            BudgetActionCode::Overspent,
            BudgetActionCode::RecurringUnautomated,
            BudgetActionCode::GrowingUnlimited
        ]
    );
}

#[test]
fn a_dismissed_item_is_hidden_for_its_month_only_and_the_dismissal_is_stored() {
    let (_dir, mut vault, bank) = vault_with_bank();
    limit(&mut vault, "groceries", "100");
    spend(
        &mut vault,
        &bank,
        "150",
        "food",
        "groceries",
        "2026-11-05T09:00:00Z",
    );
    spend(
        &mut vault,
        &bank,
        "150",
        "food",
        "groceries",
        "2026-10-05T09:00:00Z",
    );
    dismiss_budget_action(
        &mut vault,
        "2026-11",
        BudgetActionCode::Overspent,
        Some("groceries"),
    )
    .unwrap();
    dismiss_budget_action(
        &mut vault,
        "2026-11",
        BudgetActionCode::Overspent,
        Some("groceries"),
    )
    .unwrap();
    assert!(of_code(&read(&vault, "2026-11"), BudgetActionCode::Overspent).is_empty());
    assert_eq!(
        of_code(&read(&vault, "2026-10"), BudgetActionCode::Overspent).len(),
        1
    );
    assert_eq!(
        vault.doc.settings.dismissed_budget_actions,
        ["2026-11|overspent|groceries"]
    );
}

#[test]
fn a_bad_month_is_refused() {
    let (_dir, mut vault, _bank) = vault_with_bank();
    assert!(budget_actions(&vault.books(), "2026-13", Basis::Period, now(), ZONE).is_err());
    assert!(dismiss_budget_action(&mut vault, "soon", BudgetActionCode::Overspent, None).is_err());
}
