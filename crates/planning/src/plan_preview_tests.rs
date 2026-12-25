//! The plan as a draft (budget rework W4): the lowest point of the projection, a draft equal to the stored plan,
//! one account against all of them (D6), the split under another share, and what a goal gets. Money is USD at
//! price 1; today is 6 December 2026 in Bangkok.

use chrono::NaiveDate;

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_base::calendar::workdays::WorkdayShift;
use kopek_model::{
    AccountRef, AssetRef, Automation, DailyBudgetMode, EmergencyFund, Holding, PotShare,
    PriceStamp, PutAsideRule, Schedule, Store, StoreKind, Transaction, TransactionDraft,
    TransferTx, TxMeta, VaultDoc, Workflow,
};
use kopek_money::books::Books;
use kopek_testkit::builders::{goal, store, topup};

use super::{MarkerKind, PlanDraft, PlanPreview, PutAside, draft_of, plan_preview, pot_effects};
use crate::automations::spec_of;
use crate::emergency::EmergencyStatus;
use crate::flows_basis_tests::Source;
use crate::goals::GoalProgress;

const ZONE: &str = "Asia/Bangkok";

fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
}

fn today() -> NaiveDate {
    NaiveDate::from_ymd_opt(2026, 12, 6).expect("a date")
}

fn now() -> i64 {
    Calendar::new(ZONE).at_local(today(), 12)
}

fn transfer(from: &Store, to: AccountRef, raw: &str) -> TransferTx {
    TransferTx {
        meta: TxMeta::new("transfer"),
        from: AccountRef::Store(from.id.clone()),
        to,
        asset: AssetRef::fiat("USD", "US Dollar"),
        amount: money(raw),
        fee: None,
        network: None,
        tx_hash: None,
        debt: None,
        price: PriceStamp {
            price_usd: Some(money("1")),
            ..PriceStamp::default()
        },
    }
}

fn landlord() -> AccountRef {
    AccountRef::Contact {
        contact_id: "landlord".into(),
        account_id: None,
    }
}

fn monthly(name: &str, day: u8, template: TransactionDraft) -> Automation {
    Automation {
        id: format!("wf-{name}"),
        name: name.into(),
        active: true,
        preset: None,
        schedule: Schedule::Monthly { day },
        starts_at: "2026-06-01T00:00:00Z".into(),
        template,
        last_planned_at: None,
        created_at: "2026-06-01T00:00:00Z".into(),
        amount_mode: Default::default(),
        workday_shift: WorkdayShift::None,
        estimate: None,
        property_id: None,
        time: None,
        asks: false,
        for_month_offset: None,
        operation_template_id: None,
        mandatory: None,
        optional: false,
    }
}

fn income(name: &str, day: u8, bank: &Store, raw: &str) -> Automation {
    let Transaction::Topup(template) = topup(&bank.id, raw) else {
        unreachable!("topup builds a top-up")
    };
    monthly(name, day, TransactionDraft::Topup(template))
}

fn payment(name: &str, day: u8, bank: &Store, to: AccountRef, raw: &str) -> Automation {
    monthly(
        name,
        day,
        TransactionDraft::Transfer(transfer(bank, to, raw)),
    )
}

fn workflow(automation: &Automation) -> Workflow {
    Workflow {
        id: automation.id.clone(),
        name: automation.name.clone(),
        description: String::new(),
        active: true,
        graph: String::new(),
        created_at: automation.created_at.clone(),
        updated_at: automation.created_at.clone(),
        react_to_workflows: false,
        max_amount: None,
        max_amount_currency: None,
        versions: Vec::new(),
        tests: Vec::new(),
        draft: None,
        automation: Some(spec_of(automation)),
    }
}

fn holds(store: &Store, raw: &str) -> Holding {
    Holding {
        id: format!("holding-{}", store.id),
        store_id: store.id.clone(),
        asset: AssetRef::fiat("USD", "US Dollar"),
        quantity: money(raw),
        avg_cost: None,
    }
}

/// A bank with 1 000, a cash wallet with 300; the advance of 5 000 on the 18th, the rent of 600 on the 10th and
/// 100 moved from the bank to cash on the 12th.
fn household() -> (VaultDoc, Store, Store) {
    let bank = store("Bank", StoreKind::Bank);
    let cash = store("Cash", StoreKind::Cash);
    let automations = [
        income("advance", 18, &bank, "5000"),
        payment("rent", 10, &bank, landlord(), "600"),
        payment("cash", 12, &bank, AccountRef::Store(cash.id.clone()), "100"),
    ];
    let mut doc = VaultDoc {
        workflows: automations.iter().map(workflow).collect(),
        holdings: vec![holds(&bank, "1000"), holds(&cash, "300")],
        stores: vec![bank.clone(), cash.clone()],
        ..VaultDoc::default()
    };
    doc.settings.savings_rate = money("0.1");
    doc.settings.daily_budget_mode = DailyBudgetMode::Month;
    (doc, bank, cash)
}

fn preview(doc: VaultDoc, change: impl Fn(&mut PlanDraft), store_ids: &[String]) -> PlanPreview {
    let source = Source(doc);
    let books = Books::new(&source);
    let mut draft = draft_of(&books.doc().settings);
    change(&mut draft);
    plan_preview(&books, now(), ZONE, &draft, store_ids)
}

fn balance_on(preview: &PlanPreview, date: &str) -> (Amount, Amount) {
    let day = preview
        .projection
        .iter()
        .find(|day| day.date == date)
        .expect("a day of the month");
    (day.before, day.after)
}

/// «Минимум 17 декабря, за день до аванса»: the balance falls by the rent and the daily allowance until the income.
#[test]
fn the_lowest_point_is_the_day_before_the_income() {
    let (doc, _, _) = household();
    let preview = preview(doc, |_| {}, &[]);
    assert_eq!(preview.month, "2026-12");
    assert_eq!(preview.projection.len(), 31);
    assert_eq!(preview.lowest_before.date, "2026-12-17");
    assert_eq!(
        preview.lowest_before.next_income.as_deref(),
        Some("2026-12-18")
    );
    assert_eq!(
        preview.lowest_before.next_income_name.as_deref(),
        Some("advance")
    );
    // 1 300 held − 600 rent − 11 days of the allowance.
    let per_day = preview.before.per_day;
    assert_eq!(
        preview.lowest_before.balance,
        money("700") - per_day * Amount::from(11u32)
    );
    assert_eq!(
        balance_on(&preview, "2026-12-17").0,
        preview.lowest_before.balance
    );
    let kinds: Vec<(&str, MarkerKind)> = preview
        .markers
        .iter()
        .map(|marker| (marker.date.as_str(), marker.kind))
        .collect();
    assert_eq!(
        kinds,
        vec![
            ("2026-12-10", MarkerKind::Fixed),
            ("2026-12-18", MarkerKind::Income)
        ]
    );
}

#[test]
fn a_draft_equal_to_the_stored_plan_changes_nothing() {
    let (doc, _, _) = household();
    let preview = preview(doc, |_| {}, &[]);
    assert!(!preview.changed);
    assert_eq!(preview.before, preview.after);
    assert_eq!(preview.lowest_before, preview.lowest_after);
    assert!(preview.projection.iter().all(|day| day.before == day.after));
}

/// The split holds under any share: income = mandatory + put aside + flexible; a larger share takes from the
/// flexible part and the day's allowance, never from the mandatory one.
#[test]
fn a_larger_share_moves_money_from_flexible_to_put_aside() {
    let (doc, _, _) = household();
    let preview = preview(doc, |draft| draft.savings_rate = money("0.25"), &[]);
    assert!(preview.changed);
    assert_eq!(preview.before.income, money("5000"));
    assert_eq!(preview.before.fixed, money("600"));
    assert_eq!(preview.before.put_aside, money("500"));
    assert_eq!(preview.after.put_aside, money("1250"));
    assert_eq!(preview.after.fixed, preview.before.fixed);
    for parts in [preview.before, preview.after] {
        assert_eq!(parts.income, parts.fixed + parts.put_aside + parts.flexible);
    }
    assert!(preview.after.per_day < preview.before.per_day);
    // Less is spent a day, so before the income the balance stands higher; the income then leaves more aside.
    assert!(preview.lowest_after.balance > preview.lowest_before.balance);
    let (before, after) = balance_on(&preview, "2026-12-18");
    assert!(after < before);
}

/// D6: all everyday accounts together do not feel a move between two of them; one account does.
#[test]
fn a_move_between_own_accounts_dips_only_the_single_account() {
    let (doc, bank, _) = household();
    let whole = preview(doc.clone(), |_| {}, &[]);
    let step = |preview: &PlanPreview| {
        balance_on(preview, "2026-12-12").0 - balance_on(preview, "2026-12-11").0
    };
    assert_eq!(step(&whole), Amount::ZERO - whole.before.per_day);
    let single = preview(doc, |_| {}, std::slice::from_ref(&bank.id));
    assert_eq!(balance_on(&single, "2026-12-06").0, money("1000"));
    assert_eq!(step(&single), money("-100") - single.before.per_day);
    assert!(
        single
            .markers
            .iter()
            .any(|marker| marker.kind == MarkerKind::Other && marker.amount == money("-100"))
    );
}

/// The days behind are what the accounts held: today's balance walked back over the booked operations.
#[test]
fn past_days_are_actual_balances() {
    let (mut doc, bank, _) = household();
    let mut paid = transfer(&bank, landlord(), "200");
    paid.meta.timestamp = "2026-12-03T05:00:00Z".into();
    doc.transactions.push(Transaction::Transfer(paid));
    let preview = preview(doc, |draft| draft.savings_rate = money("0.5"), &[]);
    assert_eq!(
        balance_on(&preview, "2026-12-06"),
        (money("1300"), money("1300"))
    );
    assert_eq!(balance_on(&preview, "2026-12-03").0, money("1300"));
    assert_eq!(
        balance_on(&preview, "2026-12-02"),
        (money("1500"), money("1500"))
    );
    let projected: Vec<bool> = preview.projection.iter().map(|day| day.projected).collect();
    assert_eq!(projected.iter().filter(|ahead| !**ahead).count(), 6);
    assert!(projected[6..].iter().all(|ahead| *ahead));
}

fn progress(name: &str, target: &str, saved: &str, commitment: &str) -> GoalProgress {
    let mut goal = goal(name, target);
    goal.id = name.into();
    goal.currency = "usd".into();
    goal.monthly_commitment = Some(money(commitment));
    GoalProgress {
        goal,
        saved: money(saved),
        contributed: Amount::ZERO,
        fx_gain: Amount::ZERO,
        pct: Amount::ZERO,
        months_total: None,
        months_left: None,
        need_per_month: None,
        realistic: true,
        issues: Vec::new(),
        forecast: None,
        accumulating: false,
        planned_now: None,
        deposits: 0,
        parts: Vec::new(),
    }
}

/// The put-aside goes to the goals in proportion to what each asks a month; a goal is reached in the month the
/// sum of such months covers what is left, this month counted.
#[test]
fn goals_share_the_put_aside_and_get_a_month() {
    let source = Source(VaultDoc::default());
    let books = Books::new(&source);
    let goals = [
        progress("trip", "3000", "0", "100"),
        progress("car", "10000", "1000", "300"),
        progress("done", "500", "500", "100"),
    ];
    let none = PutAsideRule::default();
    let pools = |before: &str, after: &str| {
        (
            PutAside {
                pool: money(before),
                rule: &none,
            },
            PutAside {
                pool: money(after),
                rule: &none,
            },
        )
    };
    let effects = pot_effects(
        &books,
        &goals,
        None,
        pools("400", "800"),
        "usd",
        now(),
        today(),
    );
    assert_eq!(effects.len(), 2);
    assert_eq!(effects[0].goal_id, "trip");
    assert_eq!(
        (effects[0].adds_before, effects[0].adds_after),
        (money("100"), money("200"))
    );
    assert_eq!(
        (effects[1].adds_before, effects[1].adds_after),
        (money("300"), money("600"))
    );
    // 3 000 by 100 a month is 30 months, December 2026 the first: May 2029; by 200 it is 15: February 2028.
    assert_eq!(effects[0].reach_before.as_deref(), Some("2029-05"));
    assert_eq!(effects[0].reach_after.as_deref(), Some("2028-02"));
    let nothing = pot_effects(&books, &goals, None, pools("0", "0"), "usd", now(), today());
    assert_eq!(nothing[0].reach_after, None);
}

fn fund_status(goal_id: Option<&str>) -> EmergencyStatus {
    EmergencyStatus {
        fund: EmergencyFund {
            goal_id: goal_id.map(str::to_string),
            ..EmergencyFund::default()
        },
        currency: "usd".into(),
        stores: Vec::new(),
        total: money("1000"),
        e_mand: Some(money("500")),
        e_mand_months: 3,
        months_covered: Some(money("2")),
        target_amount: Some(money("3000")),
        surplus: None,
        interest_12m: Amount::ZERO,
        candidates: Vec::new(),
    }
}

fn line(pot: &str, share: &str) -> PotShare {
    PotShare {
        pot: pot.into(),
        share: Some(money(share)),
        fixed: None,
    }
}

/// The goal that is the fund has no row of its own (W5c's «Копилки», now the plan's «Что даст план» too): the
/// fund's row carries the goal's id and month, and what both lines of the rule add.
#[test]
fn the_fund_and_its_goal_are_one_row() {
    let source = Source(VaultDoc::default());
    let books = Books::new(&source);
    let goals = [
        progress("cushion", "3000", "1000", "100"),
        progress("trip", "3000", "0", "100"),
    ];
    let rule = PutAsideRule {
        pots: vec![
            line("fund", "25"),
            line("goal:trip", "25"),
            line("goal:cushion", "50"),
        ],
    };
    let sides = || {
        (
            PutAside {
                pool: money("400"),
                rule: &rule,
            },
            PutAside {
                pool: money("800"),
                rule: &rule,
            },
        )
    };
    let linked = fund_status(Some("cushion"));
    let effects = pot_effects(
        &books,
        &goals,
        Some(&linked),
        sides(),
        "usd",
        now(),
        today(),
    );
    let pots: Vec<&str> = effects.iter().map(|effect| effect.pot.as_str()).collect();
    assert_eq!(pots, ["fund", "goal:trip"]);
    let fund = &effects[0];
    assert_eq!(fund.goal_id, "cushion");
    assert_eq!(fund.name, "");
    // 25 % + 50 % of the put-aside.
    assert_eq!(
        (fund.adds_before, fund.adds_after),
        (money("300"), money("600"))
    );
    // 2 000 left by 600 a month is 4 months, December 2026 the first: March 2027.
    assert_eq!(fund.reach_after.as_deref(), Some("2027-03"));
    // (1 000 + 600) over 500 of mandatory spending a month.
    assert_eq!(fund.months_covered, Some(money("3.2")));

    // Not linked: the fund and the goal stay two rows.
    let apart = fund_status(None);
    let effects = pot_effects(&books, &goals, Some(&apart), sides(), "usd", now(), today());
    assert_eq!(effects.len(), 3);
    assert_eq!(effects[0].goal_id, "fund");

    // A goal alone in the rule, linked to the fund: still the fund's row.
    let only = PutAsideRule {
        pots: vec![line("goal:cushion", "100")],
    };
    let side = |pool: &str| PutAside {
        pool: money(pool),
        rule: &only,
    };
    let effects = pot_effects(
        &books,
        &goals,
        Some(&linked),
        (side("400"), side("400")),
        "usd",
        now(),
        today(),
    );
    assert_eq!(effects.len(), 1);
    assert_eq!(
        (effects[0].pot.as_str(), effects[0].goal_id.as_str()),
        ("fund", "cushion")
    );
}
