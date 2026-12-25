//! Which scheduled payments are mandatory (budget rework D4) and that the plan and the fact of one payment land in
//! one class. Money is USD at price 1; the month is December 2026 in Bangkok.

use chrono::NaiveDate;
use proptest::prelude::*;

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_base::calendar::workdays::WorkdayShift;
use kopek_model::{
    AccountRef, AssetRef, Automation, PriceStamp, Schedule, Store, StoreKind, Transaction,
    TransactionDraft, TransferTx, TxMeta, TxOrigin, VaultDoc, Workflow,
};
use kopek_money::books::Books;
use kopek_money::worth::FlowClass;
use kopek_testkit::builders::store;

use super::{PlannedSource, month_plan_items, scheduled_class};
use crate::automations::spec_of;
use crate::flows::flows_between;
use crate::flows_basis_tests::Source;

const ZONE: &str = "Asia/Bangkok";

fn money(raw: &str) -> Amount {
    Amount::parse(raw).expect("amount")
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

fn mother() -> AccountRef {
    AccountRef::Contact {
        contact_id: "mother".into(),
        account_id: None,
    }
}

fn monthly(name: &str, template: TransferTx, mandatory: Option<bool>) -> Automation {
    Automation {
        id: format!("wf-{name}"),
        name: name.into(),
        active: true,
        preset: None,
        schedule: Schedule::Monthly { day: 10 },
        starts_at: "2026-06-01T00:00:00Z".into(),
        template: TransactionDraft::Transfer(template),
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
        mandatory,
        optional: false,
    }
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

fn december() -> NaiveDate {
    NaiveDate::from_ymd_opt(2026, 12, 6).expect("a date")
}

fn planned_classes(doc: VaultDoc, automations: &[Automation]) -> Vec<FlowClass> {
    let source = Source(doc);
    let books = Books::new(&source);
    month_plan_items(&books, automations, &Calendar::new(ZONE), december(), "USD")
        .into_iter()
        .filter(|item| item.source == PlannedSource::Automation)
        .map(|item| item.class)
        .collect()
}

fn class() -> impl Strategy<Value = FlowClass> {
    prop_oneof![
        Just(FlowClass::Income),
        Just(FlowClass::Fixed),
        Just(FlowClass::Daily),
        Just(FlowClass::Savings),
        Just(FlowClass::BudgetIn),
        Just(FlowClass::BudgetOut),
        Just(FlowClass::Ignored),
    ]
}

proptest! {
    /// The switch never touches money that is not an expense of the budget, and it is the last word on one that is.
    #[test]
    fn the_switch_only_moves_expenses_between_mandatory_and_flexible(
        class in class(),
        mandatory in proptest::option::of(any::<bool>()),
    ) {
        let read = scheduled_class(class, mandatory);
        match class {
            FlowClass::Income | FlowClass::Savings | FlowClass::BudgetIn | FlowClass::Ignored => {
                prop_assert_eq!(read, class);
            }
            FlowClass::Fixed | FlowClass::Daily => {
                let expected = if mandatory == Some(false) { FlowClass::Daily } else { FlowClass::Fixed };
                prop_assert_eq!(read, expected);
            }
            FlowClass::BudgetOut => {
                let expected = if mandatory == Some(true) { FlowClass::Fixed } else { FlowClass::BudgetOut };
                prop_assert_eq!(read, expected);
            }
        }
        // Reading twice changes nothing.
        prop_assert_eq!(scheduled_class(read, mandatory), read);
    }
}

/// «Маме 30 000»: a scheduled transfer to a person is mandatory by default, flexible when switched off; a move
/// between own accounts is neither.
#[test]
fn a_scheduled_transfer_to_family_is_mandatory_unless_switched_off() {
    let bank = store("Bank", StoreKind::Bank);
    let cash = store("Cash", StoreKind::Cash);
    let doc = VaultDoc {
        stores: vec![bank.clone(), cash.clone()],
        ..VaultDoc::default()
    };
    let automations = [
        monthly("mother", transfer(&bank, mother(), "30000"), None),
        monthly("gift", transfer(&bank, mother(), "500"), Some(false)),
        monthly(
            "cash",
            transfer(&bank, AccountRef::Store(cash.id.clone()), "100"),
            None,
        ),
    ];
    assert_eq!(
        planned_classes(doc, &automations),
        vec![FlowClass::Fixed, FlowClass::Daily, FlowClass::Ignored]
    );
}

/// The operation the automation booked is read the same way, so paying it does not eat the flexible pool.
#[test]
fn the_booked_transfer_counts_where_it_was_planned() {
    let bank = store("Bank", StoreKind::Bank);
    let automation = monthly("mother", transfer(&bank, mother(), "30000"), None);
    let mut booked = transfer(&bank, mother(), "30000");
    booked.meta.timestamp = "2026-12-10T02:00:00Z".into();
    booked.meta.origin = TxOrigin::Automation {
        automation_id: automation.id.clone(),
        planned_at: "2026-12-10T02:00:00Z".into(),
    };
    let mut by_hand = transfer(&bank, mother(), "700");
    by_hand.meta.timestamp = "2026-12-11T02:00:00Z".into();
    let doc = VaultDoc {
        workflows: vec![workflow(&automation)],
        stores: vec![bank],
        transactions: vec![
            Transaction::Transfer(booked),
            Transaction::Transfer(by_hand),
        ],
        ..VaultDoc::default()
    };
    let source = Source(doc);
    let books = Books::new(&source);
    let cal = Calendar::new(ZONE);
    let (from, to) = cal.month_bounds(december());
    let flows = flows_between(&books, &cal, "USD", from, to);
    let classes: Vec<(FlowClass, Amount)> =
        flows.iter().map(|flow| (flow.class, flow.value)).collect();
    assert_eq!(
        classes,
        vec![
            (FlowClass::Fixed, money("30000")),
            (FlowClass::Daily, money("700"))
        ]
    );
}
