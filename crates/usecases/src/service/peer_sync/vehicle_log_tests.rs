//! A car's service log syncs per entry by `id` (ADR 09): entries added on two
//! devices offline both survive, one entry edited on both keeps the later edit,
//! and an entry deleted on one device stays deleted.

use chrono::NaiveDate;

use super::tests::{settle, two_devices};
use super::*;
use crate::household::vehicle::NewService;
use crate::model::ids::StoreId;
use crate::model::store::{CarInfo, PropertyCategory, PropertyInfo, ServiceEntry, StoreKind};
use crate::service::StoreExtras;
use crate::usecases::household::vehicle as scenarios;

fn day(raw: &str) -> NaiveDate {
    NaiveDate::parse_from_str(raw, "%Y-%m-%d").unwrap()
}

fn shared_car(left: &mut Session, right: &mut Session) -> StoreId {
    let extras = StoreExtras {
        property: Some(PropertyInfo {
            category: PropertyCategory::Car,
            car: Some(CarInfo::default()),
            ..PropertyInfo::default()
        }),
        ..StoreExtras::default()
    };
    let store = crate::usecases::money::stores::create_store_with(
        left,
        "Октавия",
        StoreKind::Property,
        "#555",
        "",
        None,
        extras,
    )
    .unwrap();
    settle(left, right);
    StoreId::from(store.id)
}

fn record(vault: &mut Session, car: &StoreId, id: &str, date: &str) {
    let service = NewService {
        id: id.into(),
        work: id.into(),
        ..NewService::default()
    };
    scenarios::vehicle_service_record(vault, car, day(date), None, service).unwrap();
}

fn log(vault: &Session, car: &StoreId) -> Vec<ServiceEntry> {
    crate::household::vehicle::car_info(&vault.doc, car)
        .unwrap()
        .service_log
}

fn ids(vault: &Session, car: &StoreId) -> Vec<String> {
    let mut ids: Vec<String> = log(vault, car).into_iter().map(|entry| entry.id).collect();
    ids.sort();
    ids
}

/// The car's info with `change` applied to it, written as the restore command does.
fn edit_car(vault: &mut Session, car: &StoreId, change: impl FnOnce(&mut CarInfo)) {
    let mut info = crate::household::vehicle::car_info(&vault.doc, car).unwrap();
    change(&mut info);
    scenarios::vehicle_restore_car(vault, car, info).unwrap();
}

#[test]
fn entries_added_offline_on_two_devices_both_survive() {
    let (_dir, mut left, mut right) = two_devices();
    let car = shared_car(&mut left, &mut right);
    record(&mut left, &car, "tyres", "2026-11-03");
    record(&mut right, &car, "service-4", "2026-10-12");
    settle(&mut left, &mut right);
    for vault in [&left, &right] {
        assert_eq!(ids(vault, &car), ["service-4", "tyres"]);
    }
}

#[test]
fn one_entry_edited_on_both_devices_keeps_the_later_edit() {
    let (_dir, mut left, mut right) = two_devices();
    let car = shared_car(&mut left, &mut right);
    record(&mut left, &car, "service-4", "2026-10-12");
    settle(&mut left, &mut right);
    edit_car(&mut left, &car, |info| {
        info.service_log[0].work = "earlier".into()
    });
    std::thread::sleep(std::time::Duration::from_millis(5));
    edit_car(&mut right, &car, |info| {
        info.service_log[0].work = "later".into()
    });
    settle(&mut left, &mut right);
    for vault in [&left, &right] {
        let entries = log(vault, &car);
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].work, "later");
    }
}

#[test]
fn a_deleted_entry_stays_deleted_while_the_other_device_adds_one() {
    let (_dir, mut left, mut right) = two_devices();
    let car = shared_car(&mut left, &mut right);
    record(&mut left, &car, "service-4", "2026-10-12");
    record(&mut left, &car, "tyres", "2026-11-03");
    settle(&mut left, &mut right);
    edit_car(&mut left, &car, |info| {
        info.service_log.retain(|entry| entry.id != "tyres")
    });
    record(&mut right, &car, "wash", "2026-11-20");
    settle(&mut left, &mut right);
    for vault in [&left, &right] {
        assert_eq!(ids(vault, &car), ["service-4", "wash"]);
    }
    // Another round moves nothing back.
    settle(&mut left, &mut right);
    assert_eq!(ids(&right, &car), ["service-4", "wash"]);
}
