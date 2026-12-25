//! The month flow on the owner's December 2026 (budget rework W3a): two paydays in one month (D9), a transfer to
//! family as a mandatory payment (D4), a row paid in another currency, the usual level as a median (D11), months
//! before the first data and the running month as a partial one. Money is USD at price 1, a baht is 0.03; "now" is
//! the evening of 6 December in Bangkok.

use pretty_assertions::assert_eq;

use kopek_base::Amount;
use kopek_base::calendar::workdays::WorkdayShift;
use kopek_model::{
    AccountRef, AssetRef, Automation, Category, CategoryGroup, MonthShare, OpPeriod, PeriodKind,
    PriceStamp, Schedule, Spread, SpreadMode, StoreKind, Transaction, TransactionDraft, TransferTx,
    TxMeta, TxOrigin, VaultDoc, Workflow,
};
use kopek_money::books::Books;
use kopek_planning::automations::spec_of;
use kopek_planning::flows::Basis;
use kopek_testkit::builders::{store, topup};

use crate::budget_overview_tests::{Source, income, money, payment};
use crate::month_flow::{
    FlowGroup, FlowGroupKind, FlowRow, FlowSource, FlowStatus, MonthFlow, MovedOperation,
    NativeAmount, flow_row_days, month_flow,
};

const ZONE: &str = "Asia/Bangkok";
/// 2026-12-06 12:00 UTC.
const NOW: i64 = 1_796_558_400;
const BANK: &str = "bank";

fn automation(name: &str, template: TransactionDraft, day: u8, shift: WorkdayShift) -> Workflow {
    let automation = Automation {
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
        workday_shift: shift,
        estimate: None,
        property_id: None,
        time: None,
        asks: false,
        for_month_offset: None,
        operation_template_id: None,
        mandatory: None,
        optional: false,
    };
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
        automation: Some(spec_of(&automation)),
    }
}

fn payday(name: &str, raw: &str, day: u8) -> Workflow {
    let Transaction::Topup(template) = topup(BANK, raw) else {
        unreachable!("topup builds a top-up")
    };
    automation(
        name,
        TransactionDraft::Topup(template),
        day,
        WorkdayShift::Back,
    )
}

fn to_mother(raw: &str) -> TransferTx {
    TransferTx {
        meta: TxMeta::new("transfer"),
        from: AccountRef::Store(BANK.into()),
        to: AccountRef::Contact {
            contact_id: "mother".into(),
            account_id: None,
        },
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

fn baht(raw: &str, categories: &[&str], at: &str) -> Transaction {
    let mut tx = payment(BANK, raw, categories, at);
    if let Transaction::Payment(inner) = &mut tx {
        inner.asset = AssetRef::fiat("THB", "Thai Baht");
        inner.price.price_usd = Some(money("0.03"));
    }
    tx
}

/// Salary 71 182 and bonus 45 000 on the 5th moved back off days off, advance 81 802 on the 18th, 30 000 to mother
/// on the 10th, rent 12 200 on the 25th; a tenth of the income is put aside. Booked in December: 99 000 by hand on
/// the 1st, the salary of the 4th, groceries 817 + 1 428, a taxi for 1 000 baht. Groceries before: September 9 000,
/// October 11 000, November 30 000 (1 000, 2 000 and 3 000 of them in the first six days).
fn doc() -> VaultDoc {
    let mut doc = VaultDoc::default();
    let mut bank = store("Bank", StoreKind::Bank);
    bank.id = BANK.into();
    doc.stores = vec![bank];
    doc.settings.savings_rate = money("0.1");
    doc.categories = vec![
        Category::builtin("salary", CategoryGroup::Income),
        Category::builtin("rent", CategoryGroup::Fixed),
        Category::builtin("groceries", CategoryGroup::Daily),
        Category::builtin("taxi", CategoryGroup::Daily),
    ];
    let Transaction::Payment(rent) = payment(BANK, "12200", &["rent"], "") else {
        unreachable!("payment builds a payment")
    };
    doc.workflows = vec![
        payday("advance", "81802", 18),
        payday("salary", "71182", 5),
        payday("bonus", "45000", 5),
        automation(
            "mother",
            TransactionDraft::Transfer(to_mother("30000")),
            10,
            WorkdayShift::None,
        ),
        automation(
            "rent",
            TransactionDraft::Payment(rent),
            25,
            WorkdayShift::None,
        ),
    ];
    let mut salary = income(BANK, "71182", "2026-12-04T02:00:00Z");
    salary.meta_mut().origin = TxOrigin::Automation {
        automation_id: "wf-salary".into(),
        planned_at: "2026-12-04T02:00:00Z".into(),
    };
    doc.transactions = vec![
        income(BANK, "99000", "2026-12-01T05:00:00Z"),
        salary,
        payment(BANK, "817", &["groceries"], "2026-12-02T05:00:00Z"),
        payment(BANK, "1428", &["groceries"], "2026-12-05T05:00:00Z"),
        baht("1000", &["taxi"], "2026-12-03T05:00:00Z"),
        payment(BANK, "1000", &["groceries"], "2026-09-03T05:00:00Z"),
        payment(BANK, "8000", &["groceries"], "2026-09-20T05:00:00Z"),
        payment(BANK, "2000", &["groceries"], "2026-10-05T05:00:00Z"),
        payment(BANK, "9000", &["groceries"], "2026-10-25T05:00:00Z"),
        payment(BANK, "3000", &["groceries"], "2026-11-02T05:00:00Z"),
        payment(BANK, "27000", &["groceries"], "2026-11-28T05:00:00Z"),
    ];
    for (index, tx) in doc.transactions.iter_mut().enumerate() {
        tx.meta_mut().id = format!("tx-{index}");
    }
    doc
}

fn flow_of(doc: VaultDoc, month: &str) -> MonthFlow {
    let source = Source(doc);
    month_flow(&Books::new(&source), month, Basis::MoneyDate, NOW, ZONE).expect("a month")
}

fn group(flow: &MonthFlow, kind: FlowGroupKind) -> &FlowGroup {
    flow.groups
        .iter()
        .find(|group| group.kind == kind)
        .expect("the group")
}

fn row<'flow>(flow: &'flow MonthFlow, kind: FlowGroupKind, key: &str) -> &'flow FlowRow {
    group(flow, kind)
        .rows
        .iter()
        .find(|row| row.key == key)
        .unwrap_or_else(|| panic!("no row {key}"))
}

/// D9: the salary and the bonus of 5 January come on 31 December, so December has each twice; every occurrence is
/// its own row and the moved one says which date it was planned for.
#[test]
fn december_has_two_paydays_each_its_own_row() {
    let flow = flow_of(doc(), "2026-12");
    let income = group(&flow, FlowGroupKind::Income);
    let rows: Vec<(&str, Option<u32>, FlowStatus, Amount)> = income
        .rows
        .iter()
        .map(|row| {
            (
                row.key.as_str(),
                row.day,
                row.status,
                row.planned.unwrap_or(row.actual),
            )
        })
        .collect();
    assert_eq!(
        rows,
        vec![
            (
                "operation:tx-0",
                Some(1),
                FlowStatus::Unplanned,
                money("99000")
            ),
            (
                "automation:wf-bonus:2026-12-04",
                Some(4),
                FlowStatus::Overdue,
                money("45000")
            ),
            (
                "automation:wf-salary:2026-12-04",
                Some(4),
                FlowStatus::Done,
                money("71182")
            ),
            (
                "automation:wf-advance:2026-12-18",
                Some(18),
                FlowStatus::Ahead,
                money("81802")
            ),
            (
                "automation:wf-bonus:2026-12-31",
                Some(31),
                FlowStatus::Ahead,
                money("45000")
            ),
            (
                "automation:wf-salary:2026-12-31",
                Some(31),
                FlowStatus::Ahead,
                money("71182")
            ),
        ]
    );
    let moved = row(
        &flow,
        FlowGroupKind::Income,
        "automation:wf-salary:2026-12-31",
    );
    let occurrence = moved.occurrence.as_ref().expect("an occurrence");
    assert_eq!(occurrence.planned_date.as_deref(), Some("2027-01-05"));
    let kept = row(
        &flow,
        FlowGroupKind::Income,
        "automation:wf-advance:2026-12-18",
    );
    assert_eq!(
        kept.occurrence
            .as_ref()
            .expect("an occurrence")
            .planned_date,
        None
    );
    assert_eq!(income.planned, money("314166"));
    assert_eq!(income.actual, money("170182"));
    // January is left with the advance alone.
    let january = flow_of(doc(), "2027-01");
    assert_eq!(
        group(&january, FlowGroupKind::Income).planned,
        money("81802")
    );
}

/// D4: «Маме 30 000» is a mandatory row next to the rent, and the three "mandatory" sums of the old screens are one.
#[test]
fn a_transfer_to_family_is_a_mandatory_row() {
    let flow = flow_of(doc(), "2026-12");
    let mother = row(
        &flow,
        FlowGroupKind::Fixed,
        "automation:wf-mother:2026-12-10",
    );
    assert_eq!(mother.source, FlowSource::Automation);
    assert_eq!(mother.planned, Some(money("30000")));
    assert_eq!(mother.status, FlowStatus::Ahead);
    assert_eq!(group(&flow, FlowGroupKind::Fixed).planned, money("42200"));
    // Switched off on the payment, it is flexible money again.
    let mut doc = doc();
    for workflow in &mut doc.workflows {
        if workflow.id == "wf-mother" {
            workflow.automation.as_mut().expect("a spec").mandatory = Some(false);
        }
    }
    let flow = flow_of(doc, "2026-12");
    assert_eq!(group(&flow, FlowGroupKind::Fixed).planned, money("12200"));
}

/// The income is cut into its uses without a remainder, the pool is the flexible part, and a group's actual is the
/// sum of the operations its rows list.
#[test]
fn the_parts_add_up_to_the_income() {
    let flow = flow_of(doc(), "2026-12");
    let planned = |kind| group(&flow, kind).planned;
    assert_eq!(
        planned(FlowGroupKind::Income),
        planned(FlowGroupKind::Fixed)
            + planned(FlowGroupKind::PutAside)
            + planned(FlowGroupKind::Flexible)
    );
    assert_eq!(planned(FlowGroupKind::PutAside), money("31416.6"));
    assert_eq!(flow.free.pool, Some(planned(FlowGroupKind::Flexible)));
    for group in &flow.groups {
        let rows = group
            .rows
            .iter()
            .fold(Amount::ZERO, |total, row| total + row.actual);
        assert_eq!(group.actual, rows, "{:?}", group.kind);
    }
    assert_eq!(group(&flow, FlowGroupKind::Flexible).actual, money("2275"));
}

/// A taxi paid in baht counts in the budget currency and keeps its own amount; what was spent is listed per
/// currency without conversion.
#[test]
fn a_row_paid_in_another_currency_keeps_its_own_amount() {
    let flow = flow_of(doc(), "2026-12");
    let taxi = row(&flow, FlowGroupKind::Flexible, "category:taxi");
    assert_eq!(taxi.actual, money("30"));
    assert_eq!(
        taxi.native,
        Some(NativeAmount {
            currency: "THB".into(),
            amount: money("1000")
        })
    );
    assert_eq!(
        row(&flow, FlowGroupKind::Flexible, "category:groceries").native,
        None
    );
    assert_eq!(
        flow.spent_native,
        vec![
            NativeAmount {
                currency: "THB".into(),
                amount: money("1000")
            },
            NativeAmount {
                currency: "USD".into(),
                amount: money("2245")
            },
        ]
    );
}

/// D11: the usual month is the median of the full months with data — the 30 000 of November does not move it —
/// and "by this day" compares the first six days with the first six days.
#[test]
fn usual_is_the_median_of_the_full_months_with_data() {
    let flow = flow_of(doc(), "2026-12");
    assert_eq!(flow.first_data_month.as_deref(), Some("2026-09"));
    assert_eq!(flow.usual_months, 3);
    let groceries = row(&flow, FlowGroupKind::Flexible, "category:groceries");
    assert_eq!(
        groceries.months,
        vec![money("9000"), money("11000"), money("30000")]
    );
    assert_eq!(groceries.usual, Some(money("11000")));
    assert_eq!(groceries.usual_to_date, Some(money("2000")));
    assert_eq!(
        group(&flow, FlowGroupKind::Flexible).usual,
        Some(money("11000"))
    );
}

/// Months before the first operation are not history: October has one month behind it, which is no baseline.
#[test]
fn months_before_the_first_data_give_no_baseline() {
    let flow = flow_of(doc(), "2026-10");
    assert_eq!(flow.usual_months, 0);
    let groceries = row(&flow, FlowGroupKind::Flexible, "category:groceries");
    assert_eq!(groceries.months, vec![money("9000")]);
    assert_eq!(groceries.usual, None);
    assert_eq!(groceries.usual_to_date, None);
    assert!(flow.cumulative.iter().all(|day| day.usual.is_none()));
    let empty = flow_of(VaultDoc::default(), "2026-12");
    assert_eq!(empty.first_data_month, None);
    assert_eq!(empty.free.pool, None);
    assert!(empty.groups.iter().all(|group| group.rows.is_empty()));
}

/// The running month is partial: six days of thirty-one, nothing drawn for the days ahead, a forecast next to the
/// fact. A closed month is whole and has neither a forecast nor a per-day figure.
#[test]
fn the_running_month_is_partial_and_carries_a_forecast() {
    let flow = flow_of(doc(), "2026-12");
    assert!(flow.running);
    assert_eq!((flow.days_elapsed, flow.days_total), (6, 31));
    assert_eq!(flow.cumulative[5].spent, Some(money("2275")));
    assert_eq!(flow.cumulative[5].usual, Some(money("2000")));
    assert_eq!(flow.cumulative[6].spent, None);
    assert_eq!(flow.cumulative[30].usual, Some(money("11000")));
    let groceries = row(&flow, FlowGroupKind::Flexible, "category:groceries");
    assert_eq!(groceries.forecast, Some(money("11599.17")));
    assert_eq!(flow.free.forecast, Some(money("11754.17")));
    assert_eq!(flow.free.left, Some(money("238274.4")));
    assert_eq!(flow.free.per_day, Some(money("9530.98")));

    let closed = flow_of(doc(), "2026-11");
    assert!(!closed.running);
    assert_eq!((closed.days_elapsed, closed.days_total), (30, 30));
    assert!(closed.cumulative.iter().all(|day| day.spent.is_some()));
    assert_eq!(closed.free.forecast, None);
    assert_eq!(closed.free.per_day, None);
    assert_eq!(closed.usual_months, 2);
}

/// The panel's line of one category: the month so far next to the usual month, day by day.
#[test]
fn a_category_has_its_own_days() {
    let source = Source(doc());
    let books = Books::new(&source);
    let days = |key: &str| flow_row_days(&books, "2026-12", Basis::MoneyDate, key, NOW, ZONE);
    let groceries = days("category:groceries").expect("days");
    assert_eq!(groceries.len(), 31);
    assert_eq!(groceries[1].spent, Some(money("817")));
    assert_eq!(groceries[4].spent, Some(money("2245")));
    assert_eq!(groceries[6].spent, None);
    assert_eq!(groceries[30].usual, Some(money("11000")));
    assert_eq!(
        days("flexible").expect("days")[5].spent,
        Some(money("2275"))
    );
    assert!(days("nonsense").is_err());
}

fn for_period(mut tx: Transaction, id: &str, start: &str, end: &str) -> Transaction {
    let meta = tx.meta_mut();
    meta.id = id.into();
    meta.period = Some(OpPeriod {
        kind: PeriodKind::Range,
        start: start.into(),
        end: end.into(),
    });
    tx
}

/// December with a bill paid in it for January, a bill for December paid in November and an insurance of 900
/// paid in December for December–February, 300 a month.
fn moved_doc() -> VaultDoc {
    let mut doc = doc();
    let mut insurance = for_period(
        payment(BANK, "900", &["groceries"], "2026-12-03T05:00:00Z"),
        "insurance",
        "2026-12-01",
        "2027-02-28",
    );
    insurance.meta_mut().spread = Some(Spread {
        mode: SpreadMode::Even,
        shares: ["2026-12", "2027-01", "2027-02"]
            .iter()
            .map(|month| MonthShare {
                month: (*month).into(),
                amount: money("300"),
            })
            .collect(),
    });
    doc.transactions.extend([
        for_period(
            payment(BANK, "50", &["groceries"], "2026-12-02T05:00:00Z"),
            "for-january",
            "2027-01-01",
            "2027-01-31",
        ),
        for_period(
            payment(BANK, "70", &["groceries"], "2026-11-20T05:00:00Z"),
            "from-november",
            "2026-12-01",
            "2026-12-31",
        ),
        insurance,
    ]);
    doc
}

fn moved_of(basis: Basis) -> Vec<MovedOperation> {
    let source = Source(moved_doc());
    month_flow(&Books::new(&source), "2026-12", basis, NOW, ZONE)
        .expect("a month")
        .moved
}

fn moved(id: &str, money_month: &str, months: &[&str], here: &str, other: &str) -> MovedOperation {
    MovedOperation {
        tx_id: id.into(),
        money_month: money_month.into(),
        months: months.iter().map(|month| (*month).into()).collect(),
        here: money(here),
        other: money(other),
    }
}

/// The operations the reading moves between months are named, with what each adds to the shown month under either
/// reading — an operation spread over several months included (it is in the month under both, with another sum).
#[test]
fn the_reading_names_the_operations_it_moves() {
    let spread = ["2026-12", "2027-01", "2027-02"];
    assert_eq!(
        moved_of(Basis::Period),
        vec![
            moved("from-november", "2026-11", &["2026-12"], "70", "0"),
            moved("for-january", "2026-12", &["2027-01"], "0", "50"),
            moved("insurance", "2026-12", &spread, "300", "900"),
        ]
    );
    assert_eq!(
        moved_of(Basis::MoneyDate),
        vec![
            moved("from-november", "2026-11", &["2026-12"], "0", "70"),
            moved("for-january", "2026-12", &["2027-01"], "50", "0"),
            moved("insurance", "2026-12", &spread, "900", "300"),
        ]
    );
}

/// A month whose operations have no period reads the same either way: nothing moves.
#[test]
fn without_periods_nothing_moves() {
    assert_eq!(flow_of(doc(), "2026-12").moved, Vec::new());
}

/// The whole December, pinned.
#[test]
fn the_owners_december() {
    insta::assert_json_snapshot!(flow_of(doc(), "2026-12"));
}

/// W5c: «Отложить» follows the stored rule — a row per pot with its part of the month's put-aside; a pot nothing
/// is planned for has no row, and a finished month is not rewritten by today's rule.
#[test]
fn put_aside_rows_follow_the_stored_rule() {
    use kopek_model::{Goal, PotShare, PutAsideRule};
    let mut doc = doc();
    let goal = |id: &str, name: &str| Goal {
        id: id.into(),
        name: name.into(),
        active: true,
        target_amount: money("100000"),
        currency: "rub".into(),
        starts_at: "2026-01-01T00:00:00Z".into(),
        deadline: None,
        priority: 3,
        monthly_commitment: None,
        scope: kopek_model::StoreScope {
            store_ids: vec![format!("pot-{id}")],
            include_children: false,
        },
        created_at: "2026-01-01T00:00:00Z".into(),
        scenario_id: None,
        expected_return: None,
        parts: Vec::new(),
    };
    doc.goals = vec![goal("trip", "Trip"), goal("car", "Car")];
    doc.settings.put_aside = PutAsideRule {
        pots: vec![
            PotShare {
                pot: "goal:trip".into(),
                share: Some(money("50")),
                fixed: None,
            },
            PotShare {
                pot: "goal:car".into(),
                share: None,
                fixed: Some(money("0")),
            },
        ],
    };
    let flow = flow_of(doc.clone(), "2026-12");
    let aside = group(&flow, FlowGroupKind::PutAside);
    let keys: Vec<&str> = aside.rows.iter().map(|row| row.key.as_str()).collect();
    assert_eq!(keys, ["pot:goal:trip"]);
    let trip = &aside.rows[0];
    assert_eq!(trip.name, "Trip");
    assert_eq!(trip.source, FlowSource::Pot);
    assert_eq!(trip.planned, Some(aside.planned / money("2")));
    assert_eq!(
        (trip.actual, trip.status),
        (Amount::ZERO, FlowStatus::Ahead)
    );

    let november = flow_of(doc.clone(), "2026-11");
    assert!(group(&november, FlowGroupKind::PutAside).rows.is_empty());

    // An auto-transfer to the pot's account that has not run yet is already a row of the month: the pot's own
    // row asks only for what the schedule does not bring.
    let mut pot = store("Trip pot", StoreKind::Bank);
    pot.id = "pot-trip".into();
    pot.purpose = kopek_model::Purpose::Savings;
    doc.stores.push(pot);
    let mut transfer = to_mother("5000");
    transfer.to = AccountRef::Store("pot-trip".into());
    doc.workflows.push(automation(
        "trip",
        TransactionDraft::Transfer(transfer),
        20,
        WorkdayShift::None,
    ));
    let flow = flow_of(doc, "2026-12");
    let aside = group(&flow, FlowGroupKind::PutAside);
    let scheduled = row(
        &flow,
        FlowGroupKind::PutAside,
        "automation:wf-trip:2026-12-20",
    );
    assert_eq!(
        (scheduled.planned, scheduled.status),
        (Some(money("5000")), FlowStatus::Ahead)
    );
    let trip = row(&flow, FlowGroupKind::PutAside, "pot:goal:trip");
    assert_eq!(
        trip.planned,
        Some(aside.planned / money("2") - money("5000"))
    );
}

fn with_payment_automation(
    doc: &mut VaultDoc,
    name: &str,
    raw: &str,
    category: &str,
    day: u8,
    mandatory: Option<bool>,
) {
    let Transaction::Payment(template) = payment(BANK, raw, &[category], "") else {
        unreachable!("payment builds a payment")
    };
    let mut workflow = automation(
        name,
        TransactionDraft::Payment(template),
        day,
        WorkdayShift::None,
    );
    workflow.automation.as_mut().expect("a spec").mandatory = mandatory;
    doc.workflows.push(workflow);
}

/// T1: a scheduled expense with no mandatory mark counts as mandatory, an explicit `false` makes it flexible, and a
/// fixed-category expense is fixed whatever the schedule says.
#[test]
fn the_class_of_a_scheduled_expense_follows_its_mandatory_mark() {
    let mut unmarked = doc();
    with_payment_automation(&mut unmarked, "gym", "500", "taxi", 20, None);
    let flow = flow_of(unmarked, "2026-12");
    let gym = row(&flow, FlowGroupKind::Fixed, "automation:wf-gym:2026-12-20");
    assert_eq!(gym.planned, Some(money("500")));
    assert_eq!(group(&flow, FlowGroupKind::Fixed).planned, money("42700"));

    let mut optional = doc();
    with_payment_automation(&mut optional, "gym", "500", "taxi", 20, Some(false));
    let flow = flow_of(optional, "2026-12");
    assert_eq!(group(&flow, FlowGroupKind::Fixed).planned, money("42200"));
    assert!(
        group(&flow, FlowGroupKind::Fixed)
            .rows
            .iter()
            .all(|row| row.key != "automation:wf-gym:2026-12-20")
    );

    let rent = row(&flow, FlowGroupKind::Fixed, "automation:wf-rent:2026-12-25");
    assert_eq!(rent.planned, Some(money("12200")));
    let mut forced_off = doc();
    for workflow in &mut forced_off.workflows {
        if workflow.id == "wf-rent" {
            workflow.automation.as_mut().expect("a spec").mandatory = Some(false);
        }
    }
    let flow = flow_of(forced_off, "2026-12");
    assert_eq!(group(&flow, FlowGroupKind::Fixed).planned, money("30000"));
}

/// T1: the free pool is the income less every mandatory row of the month (the paid ones and those still ahead) less
/// the put-aside plan; a mandatory payment still ahead takes its share out of the pool and the per-day figure.
#[test]
fn the_free_pool_takes_the_mandatory_rows_still_ahead() {
    let flow = flow_of(doc(), "2026-12");
    let income = group(&flow, FlowGroupKind::Income).planned;
    let fixed = group(&flow, FlowGroupKind::Fixed).planned;
    let aside = group(&flow, FlowGroupKind::PutAside).planned;
    assert_eq!(
        (income, fixed, aside),
        (money("314166"), money("42200"), money("31416.6"))
    );
    assert_eq!(flow.free.pool, Some(income - fixed - aside));
    assert_eq!(flow.free.pool, Some(money("240549.4")));
    assert_eq!(flow.free.per_day, Some(money("9530.98")));

    let mut ahead = doc();
    with_payment_automation(&mut ahead, "tax", "10000", "taxi", 20, None);
    let flow = flow_of(ahead, "2026-12");
    assert_eq!(flow.free.pool, Some(money("230549.4")));
    assert_eq!(flow.free.left, Some(money("228274.4")));
    assert_eq!(flow.free.per_day, Some(money("9130.98")));
}

/// T3b: the usual month comes with its band — the lowest and the highest month on each day — over the same months
/// as the median; with fewer than two months there is no band.
#[test]
fn the_usual_line_has_a_band_over_the_same_months() {
    let flow = flow_of(doc(), "2026-12");
    let band = |day: usize| {
        let point = &flow.cumulative[day - 1];
        (point.usual_low, point.usual, point.usual_high)
    };
    assert_eq!(
        band(1),
        (Some(money("0")), Some(money("0")), Some(money("0")))
    );
    assert_eq!(
        band(6),
        (
            Some(money("1000")),
            Some(money("2000")),
            Some(money("3000"))
        )
    );
    assert_eq!(
        band(20),
        (
            Some(money("2000")),
            Some(money("3000")),
            Some(money("9000"))
        )
    );
    assert_eq!(
        band(31),
        (
            Some(money("9000")),
            Some(money("11000")),
            Some(money("30000"))
        )
    );
    for point in &flow.cumulative {
        let (low, usual, high) = (
            point.usual_low.expect("a low"),
            point.usual.expect("a usual"),
            point.usual_high.expect("a high"),
        );
        assert!(low <= usual && usual <= high, "day {}", point.day);
    }

    let one_month = flow_of(doc(), "2026-10");
    assert!(
        one_month
            .cumulative
            .iter()
            .all(|point| point.usual_low.is_none() && point.usual_high.is_none())
    );
    let two_months = flow_of(doc(), "2026-11");
    assert_eq!(two_months.usual_months, 2);
    assert_eq!(two_months.cumulative[30 - 1].usual_low, Some(money("9000")));
    assert_eq!(
        two_months.cumulative[30 - 1].usual_high,
        Some(money("11000"))
    );
}
