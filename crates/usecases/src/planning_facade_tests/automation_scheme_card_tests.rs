//! The card of a scheme made from a template (Q64): it switches, it checks, and its steps name their accounts.

use std::collections::BTreeMap;

use crate::model::planning::EmergencyFund;
use crate::model::store::{Binding, StoreKind, StoreScope, SubType};
use crate::service::test_support::*;
use crate::service::{Session, StoreExtras};

const NOW: &str = "2026-01-02T00:00:00Z";

fn savings(vault: &mut Session, name: &str) -> String {
    let bank = store(vault, &format!("{name} bank"), StoreKind::Bank, None);
    let extras = StoreExtras {
        sub_type: Some(SubType::Savings),
        binding: Some(Binding::Asset(usd())),
        ..StoreExtras::default()
    };
    crate::usecases::money::stores::create_store_with(
        vault,
        name,
        StoreKind::Bank,
        "#000",
        "",
        Some(bank),
        extras,
    )
    .unwrap()
    .id
}

fn pay_yourself_first(vault: &mut Session, target: &str) -> String {
    let params: BTreeMap<String, String> =
        [("category", "salary"), ("pct", "10"), ("target", target)]
            .into_iter()
            .map(|(key, value)| (key.to_string(), value.to_string()))
            .collect();
    crate::usecases::workflow::records::workflow_from_template(
        vault,
        "pay_yourself_first",
        &params,
        "ru",
        secs(NOW),
    )
    .unwrap()
    .workflow
    .id
}

fn card(vault: &Session, id: &str) -> crate::planning::automation_card::AutomationCard {
    crate::usecases::planning::automation_card::automation_card(vault, id, secs(NOW), "UTC")
        .unwrap()
}

#[test]
fn a_template_scheme_switches_off_and_on_from_its_card() {
    let (_dir, mut vault) = empty_vault();
    let target = savings(&mut vault, "Savings");
    let id = pay_yourself_first(&mut vault, &target);
    assert!(card(&vault, &id).active);

    crate::usecases::workflow::records::set_workflow_active(&mut vault, &id, false, secs(NOW))
        .unwrap();
    assert!(!card(&vault, &id).active);
    crate::usecases::workflow::records::set_workflow_active(&mut vault, &id, true, secs(NOW))
        .unwrap();
    assert!(card(&vault, &id).active);
}

#[test]
fn the_check_of_a_scheme_plays_it_out_instead_of_refusing_it() {
    let (_dir, mut vault) = empty_vault();
    let target = savings(&mut vault, "Savings");
    let id = pay_yourself_first(&mut vault, &target);

    let simulation = crate::usecases::planning::automations::simulate_automations(
        &vault,
        Some(&id),
        90,
        secs(NOW),
        "UTC",
    );
    assert!(
        simulation.is_ok(),
        "«Проверить» of a scheme: {simulation:?}"
    );
    assert!(
        crate::usecases::planning::automations::simulate_automations(
            &vault,
            Some("nope"),
            90,
            secs(NOW),
            "UTC"
        )
        .is_err()
    );
}

#[test]
fn the_steps_of_a_template_scheme_name_where_the_money_goes() {
    let (_dir, mut vault) = empty_vault();
    let cushion = savings(&mut vault, "Cushion");
    let target = savings(&mut vault, "Savings");
    crate::usecases::planning::emergency::set_emergency_fund(
        &mut vault,
        EmergencyFund {
            scope: StoreScope {
                store_ids: vec![cushion.clone()],
                include_children: false,
            },
            ..EmergencyFund::default()
        },
    )
    .unwrap();
    let id = pay_yourself_first(&mut vault, &target);

    let targets: Vec<Option<String>> = card(&vault, &id)
        .actions
        .into_iter()
        .map(|action| action.money.to_store)
        .collect();
    assert_eq!(targets, vec![Some(cushion), Some(target)]);
}
