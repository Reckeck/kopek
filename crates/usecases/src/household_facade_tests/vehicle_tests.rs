//! Tests of the vehicle area: the old inline tests (names and bodies unchanged),
//! then the deciders on a bare document and the delegate pins.

use crate::error::Error;
use crate::household::vehicle::*;
use crate::model::ids::StoreId;
use crate::model::store::{CarInfo, PropertyCategory, PropertyInfo, StoreKind};
use crate::service::test_support::*;
use crate::service::{Session, StoreExtras};
use crate::usecases::household::vehicle as scenarios;
use chrono::NaiveDate;

fn day(raw: &str) -> NaiveDate {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
}

fn car(vault: &mut Session, category: PropertyCategory) -> String {
    crate::usecases::money::stores::create_store_with(
        vault,
        "Октавия",
        StoreKind::Property,
        "#555",
        "",
        None,
        StoreExtras {
            property: Some(PropertyInfo {
                category,
                car: Some(CarInfo {
                    service_interval_months: Some(12),
                    service_interval_km: Some(15_000),
                    ..CarInfo::default()
                }),
                ..PropertyInfo::default()
            }),
            ..StoreExtras::default()
        },
    )
    .unwrap()
    .id
}

fn info(vault: &Session, id: &str) -> CarInfo {
    crate::money::tree::find_store(&vault.doc, id)
        .unwrap()
        .property
        .clone()
        .unwrap()
        .car
        .unwrap()
}

#[test]
fn mileage_is_read_with_its_date() {
    let (_dir, mut vault) = empty_vault();
    let id = car(&mut vault, PropertyCategory::Car);
    crate::usecases::household::vehicle::vehicle_update_mileage(
        &mut vault,
        &StoreId::from(&id),
        42_000,
        day("2026-03-10"),
    )
    .unwrap();
    let read = info(&vault, &id);
    assert_eq!(read.mileage_km, Some(42_000));
    assert_eq!(read.mileage_at.as_deref(), Some("2026-03-10"));
}

#[test]
fn service_done_moves_the_next_one_by_the_intervals() {
    let (_dir, mut vault) = empty_vault();
    let id = car(&mut vault, PropertyCategory::Car);
    crate::usecases::household::vehicle::vehicle_service_done(
        &mut vault,
        &StoreId::from(&id),
        day("2026-01-31"),
        Some(45_000),
    )
    .unwrap();
    let done = info(&vault, &id);
    assert_eq!(done.service_due_at.as_deref(), Some("2027-01-31"));
    assert_eq!(done.service_due_km, Some(60_000));
    assert_eq!(done.mileage_km, Some(45_000));
    assert!(!done.service_due_by_km());
}

#[test]
fn only_a_car_has_a_mileage() {
    let (_dir, mut vault) = empty_vault();
    let home = car(&mut vault, PropertyCategory::Flat);
    assert!(matches!(
        crate::usecases::household::vehicle::vehicle_update_mileage(
            &mut vault,
            &StoreId::from(&home),
            1,
            day("2026-03-10")
        ),
        Err(Error::InvalidInput(_))
    ));
    assert!(
        crate::usecases::household::vehicle::vehicle_update_mileage(
            &mut vault,
            &StoreId::from("nope"),
            1,
            day("2026-03-10")
        )
        .is_err()
    );
}

#[test]
fn an_old_property_without_a_car_reads_and_a_house_is_a_home() {
    let old: PropertyInfo = serde_json::from_str(
        r#"{"category":"house","address":"","area":null,"purchased_at":null,"purchase_price":null,"currency":"rub"}"#,
    )
    .unwrap();
    assert!(old.car.is_none());
    assert!(old.category.is_home());
    assert_eq!(
        old.category.automation_presets(),
        PropertyCategory::Flat.automation_presets()
    );
}

#[test]
fn deciders_run_on_a_bare_document_and_change_nothing() {
    let (_dir, mut vault) = empty_vault();
    let id = StoreId::from(car(&mut vault, PropertyCategory::Car));
    let before = vault.doc.clone();
    let read = plan_update_mileage(&vault.doc, &id, 7, day("2026-03-10")).unwrap();
    assert_eq!(read.mileage_km, Some(7));
    let done = plan_service_done(&vault.doc, &id, day("2026-01-31"), None).unwrap();
    assert_eq!(done.service_due_at.as_deref(), Some("2027-01-31"));
    assert_eq!(done.service_due_km, None, "no mileage read, no due mileage");
    assert_eq!(vault.doc, before);
}

#[test]
fn a_missing_archived_or_non_car_store_is_refused_before_any_write() {
    let (_dir, mut vault) = empty_vault();
    let home = car(&mut vault, PropertyCategory::Flat);
    vault.doc.stores.iter_mut().for_each(|store| {
        if store.id == home {
            store.name = "Flat".into();
        }
    });
    let home = StoreId::from(home);
    let parked = car(&mut vault, PropertyCategory::Car);
    vault.doc.stores.iter_mut().for_each(|store| {
        if store.id == parked {
            store.archived = true;
        }
    });
    let parked = StoreId::from(parked);
    let today = day("2026-03-10");
    assert!(matches!(
        car_info(&vault.doc, &StoreId::from("nope")),
        Err(Error::Missing(_))
    ));
    assert!(matches!(
        plan_update_mileage(&vault.doc, &home, 1, today),
        Err(Error::InvalidInput(_))
    ));
    assert!(matches!(
        plan_service_done(&vault.doc, &parked, today, None),
        Err(Error::Archived(_))
    ));
}

#[test]
fn the_delegates_equal_the_scenarios() {
    let (_first_dir, mut delegated) = empty_vault();
    let (_second_dir, mut direct) = empty_vault();
    let first = car(&mut delegated, PropertyCategory::Car);
    let second = car(&mut direct, PropertyCategory::Car);
    let today = day("2026-03-10");
    let by_delegate = crate::usecases::household::vehicle::vehicle_update_mileage(
        &mut delegated,
        &StoreId::from(&first),
        42_000,
        today,
    )
    .unwrap();
    let by_scenario =
        scenarios::vehicle_update_mileage(&mut direct, &StoreId::from(&second), 42_000, today)
            .unwrap();
    assert_eq!(by_delegate.property, by_scenario.property);
    let by_delegate = crate::usecases::household::vehicle::vehicle_service_done(
        &mut delegated,
        &StoreId::from(&first),
        today,
        Some(45_000),
    )
    .unwrap();
    let by_scenario =
        scenarios::vehicle_service_done(&mut direct, &StoreId::from(&second), today, Some(45_000))
            .unwrap();
    // Each log entry gets a fresh id (ADR 09); the rest must match.
    let without_ids = |property: Option<PropertyInfo>| {
        property.map(|mut info| {
            if let Some(car) = info.car.as_mut() {
                car.service_log
                    .iter_mut()
                    .for_each(|entry| entry.id.clear());
            }
            info
        })
    };
    assert_eq!(
        without_ids(by_delegate.property),
        without_ids(by_scenario.property)
    );
}

#[test]
fn a_recorded_service_joins_the_log_and_moves_the_next_one_only_when_asked() {
    let (_dir, mut vault) = empty_vault();
    let id = StoreId::from(car(&mut vault, PropertyCategory::Car));
    let quiet = NewService {
        id: "s1".into(),
        amount: Some(amount("18400")),
        currency: "RUB".into(),
        work: " ТО-4: масло ".into(),
        remind: false,
        ..NewService::default()
    };
    let store =
        scenarios::vehicle_service_record(&mut vault, &id, day("2026-10-12"), Some(84_200), quiet)
            .unwrap();
    let read = store.property.unwrap().car.unwrap();
    assert_eq!(read.service_log.len(), 1);
    assert_eq!(read.service_log[0].work, "ТО-4: масло");
    assert_eq!(read.service_log[0].currency, "rub");
    assert_eq!(read.mileage_km, Some(84_200));
    assert_eq!(
        read.service_due_at, None,
        "remind off leaves the next service alone"
    );
    let again = NewService {
        id: "s1".into(),
        ..NewService::default()
    };
    assert!(matches!(
        scenarios::vehicle_service_record(&mut vault, &id, day("2026-10-13"), None, again),
        Err(Error::InvalidInput(_))
    ));
    let older = NewService {
        id: "s0".into(),
        remind: true,
        ..NewService::default()
    };
    let store =
        scenarios::vehicle_service_record(&mut vault, &id, day("2026-03-01"), Some(70_000), older)
            .unwrap();
    let read = store.property.unwrap().car.unwrap();
    assert_eq!(read.service_log[0].id, "s0", "oldest first");
    assert_eq!(
        read.mileage_km,
        Some(84_200),
        "an older reading does not turn the odometer back"
    );
}

#[test]
fn osago_mirrors_its_end_into_the_reminder_field_and_restore_undoes() {
    let (_dir, mut vault) = empty_vault();
    let id = StoreId::from(car(&mut vault, PropertyCategory::Car));
    let before = info(&vault, id.as_str());
    let osago = crate::model::store::Osago {
        amount: Some(amount("9800")),
        currency: "RUB".into(),
        valid_to: Some("2026-12-14".into()),
    };
    scenarios::vehicle_set_osago(&mut vault, &id, Some(osago)).unwrap();
    let read = info(&vault, id.as_str());
    assert_eq!(read.osago_until.as_deref(), Some("2026-12-14"));
    assert_eq!(read.osago.unwrap().currency, "rub");
    scenarios::vehicle_restore_car(&mut vault, &id, before.clone()).unwrap();
    assert_eq!(info(&vault, id.as_str()), before);
}

#[test]
fn costs_count_the_log_the_osago_and_the_linked_payments() {
    let (_dir, mut vault) = empty_vault();
    let id = car(&mut vault, PropertyCategory::Car);
    vault
        .doc
        .stores
        .iter_mut()
        .filter(|store| store.id == id)
        .for_each(|store| store.property.as_mut().unwrap().currency = "USD".into());
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    let mut fuel = payment(&card, "50", "fuel");
    fuel.meta_mut().categories = vec!["fuel".into()];
    fuel.meta_mut().timestamp = "2026-11-05T10:00:00Z".into();
    crate::usecases::money::transactions::add_transaction_for(&mut vault, fuel, Some(&id)).unwrap();
    let store_id = StoreId::from(&id);
    let paid_elsewhere = NewService {
        id: "s1".into(),
        amount: Some(amount("1150")),
        currency: "usd".into(),
        ..NewService::default()
    };
    scenarios::vehicle_service_record(
        &mut vault,
        &store_id,
        day("2026-06-01"),
        Some(80_000),
        paid_elsewhere,
    )
    .unwrap();
    let osago = crate::model::store::Osago {
        amount: Some(amount("200")),
        currency: "usd".into(),
        valid_to: None,
    };
    scenarios::vehicle_set_osago(&mut vault, &store_id, Some(osago)).unwrap();
    scenarios::vehicle_update_mileage(&mut vault, &store_id, 82_000, day("2026-11-20")).unwrap();
    let costs = scenarios::vehicle_costs(&vault, &store_id, day("2026-11-25")).unwrap();
    assert_eq!(costs.currency, "usd");
    assert_eq!(costs.per_month, amount("116.67"), "(50 + 1150 + 200) / 12");
    assert_eq!(costs.per_km, Some(amount("0.7")), "1400 over 2000 km");
    assert_eq!((costs.fuel_month, costs.fuel_count), (amount("50"), 1));
}

fn fuel_count_in(zone: &str, stamps: &[&str], today: &str) -> u32 {
    let (_dir, mut vault) = empty_vault();
    vault.doc.settings.schedule_timezone = Some(zone.into());
    let id = car(&mut vault, PropertyCategory::Car);
    vault
        .doc
        .stores
        .iter_mut()
        .filter(|store| store.id == id)
        .for_each(|store| store.property.as_mut().unwrap().currency = "USD".into());
    let card = store(&mut vault, "Card", StoreKind::Bank, None);
    for stamp in stamps {
        let mut fuel = payment(&card, "50", "fuel");
        fuel.meta_mut().categories = vec!["fuel".into()];
        fuel.meta_mut().timestamp = (*stamp).into();
        crate::usecases::money::transactions::add_transaction_for(&mut vault, fuel, Some(&id))
            .unwrap();
    }
    scenarios::vehicle_costs(&vault, &StoreId::from(&id), day(today))
        .unwrap()
        .fuel_count
}

#[test]
fn the_fuel_month_is_cut_at_the_local_midnight_east_of_utc() {
    let stamps = ["2026-11-30T17:30:00Z", "2026-11-30T16:30:00Z"];
    assert_eq!(
        fuel_count_in("Asia/Bangkok", &stamps, "2026-12-10"),
        1,
        "00:30 on Dec 1 local is December, 23:30 on Nov 30 local is not"
    );
    assert_eq!(
        fuel_count_in("", &stamps, "2026-12-10"),
        0,
        "a UTC vault: both are November"
    );
}

#[test]
fn the_fuel_month_is_cut_at_the_local_midnight_west_of_utc() {
    let stamps = ["2026-12-01T03:30:00Z", "2026-12-01T05:30:00Z"];
    assert_eq!(
        fuel_count_in("America/New_York", &stamps, "2026-12-10"),
        1,
        "22:30 on Nov 30 local is November, 00:30 on Dec 1 local is December"
    );
}
