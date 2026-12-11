//! A car's mileage and service (plan G2): the two actions the car card offers.
//! The reminders follow by themselves (`auto_reminders`).
//!
//! Pure part of the area: each decider reads a document and returns the car's
//! new info. The write is the scenario in `usecases::household::vehicle`.

use chrono::{Months, NaiveDate};

use kopek_base::Amount;
use kopek_base::calendar::Calendar;
use kopek_base::error::{Error, Result};
use kopek_model::StoreId;
use kopek_model::VaultDoc;
use kopek_model::{CarInfo, Osago, PropertyCategory, ServiceEntry, StoreKind, Transaction};
use kopek_money::interest::{calendar_of, tx_day};
use kopek_money::tree::find_store;

fn date_key(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

/// The car's own info as it is now (empty on first use); a refusal when the
/// store is missing, is not a car or is archived.
pub fn car_info(doc: &VaultDoc, store_id: &StoreId) -> Result<CarInfo> {
    let store = find_store(doc, store_id.as_str())
        .ok_or_else(|| Error::Missing(format!("store {store_id}")))?;
    let info = store
        .property
        .as_ref()
        .filter(|info| store.kind == StoreKind::Property && info.category == PropertyCategory::Car)
        .ok_or_else(|| Error::InvalidInput("not a car".into()))?;
    if store.archived {
        return Err(Error::Archived(store.name.clone()));
    }
    Ok(info.car.clone().unwrap_or_default())
}

/// The odometer read today: the car's info to write.
pub fn plan_update_mileage(
    doc: &VaultDoc,
    store_id: &StoreId,
    km: u32,
    today: NaiveDate,
) -> Result<CarInfo> {
    let mut car = car_info(doc, store_id)?;
    car.mileage_km = Some(km);
    car.mileage_at = Some(date_key(today));
    Ok(car)
}

/// What «Записать» adds to the log besides the day and the mileage (board «Vehicle service»).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct NewService {
    pub id: String,
    pub amount: Option<Amount>,
    pub currency: String,
    pub work: String,
    pub transaction_id: Option<String>,
    /// «Напомнить о следующем»: the next service moves by the intervals; off leaves it as it was.
    pub remind: bool,
}

/// «ТО пройдено» (plan G2): a bare entry joins the log and the next service moves by the intervals.
pub fn plan_service_done(
    doc: &VaultDoc,
    store_id: &StoreId,
    date: NaiveDate,
    km: Option<u32>,
) -> Result<CarInfo> {
    let service = NewService {
        id: uuid::Uuid::new_v4().to_string(),
        remind: true,
        ..NewService::default()
    };
    plan_service_record(doc, store_id, date, km, service)
}

/// The service was done on `date` (at `km`, if read): an entry joins the log (ADR 09), the mileage moves, and with
/// `remind` the next one moves by the intervals (without an interval that side is cleared).
pub fn plan_service_record(
    doc: &VaultDoc,
    store_id: &StoreId,
    date: NaiveDate,
    km: Option<u32>,
    service: NewService,
) -> Result<CarInfo> {
    let mut car = car_info(doc, store_id)?;
    if car.service_log.iter().any(|entry| entry.id == service.id) {
        return Err(Error::InvalidInput(
            "this service is already in the log".into(),
        ));
    }
    if let Some(km) = km
        && car.mileage_km.is_none_or(|now| km >= now)
    {
        car.mileage_km = Some(km);
        car.mileage_at = Some(date_key(date));
    }
    car.service_log.push(ServiceEntry {
        id: service.id,
        date: date_key(date),
        mileage: km,
        amount: service.amount,
        currency: service.currency.to_lowercase(),
        work: service.work.trim().to_owned(),
        transaction_id: service.transaction_id,
    });
    car.service_log
        .sort_by(|left, right| left.date.cmp(&right.date));
    if !service.remind {
        return Ok(car);
    }
    car.service_due_at = car
        .service_interval_months
        .filter(|months| *months > 0)
        .and_then(|months| date.checked_add_months(Months::new(u32::from(months))))
        .map(date_key);
    car.service_due_km = match (
        car.service_interval_km.filter(|step| *step > 0),
        km.or(car.mileage_km),
    ) {
        (Some(step), Some(now)) => Some(now.saturating_add(step)),
        _ => None,
    };
    Ok(car)
}

/// The ОСАГО with its price; `osago_until` (what the reminders read) follows `valid_to`.
pub fn plan_set_osago(doc: &VaultDoc, store_id: &StoreId, osago: Option<Osago>) -> Result<CarInfo> {
    let mut car = car_info(doc, store_id)?;
    car.osago_until = osago.as_ref().and_then(|value| value.valid_to.clone());
    car.osago = osago.map(|value| Osago {
        currency: value.currency.to_lowercase(),
        ..value
    });
    Ok(car)
}

/// What owning the car costs (ADR 09), in the car's currency: the last 12 months of linked payments, log entries
/// paid elsewhere and the ОСАГО price; fuel of the running month apart.
#[derive(Debug, Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct CarCosts {
    pub currency: String,
    pub per_month: Amount,
    /// `None` until the log saw the car drive in that time.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub per_km: Option<Amount>,
    pub fuel_month: Amount,
    pub fuel_count: u32,
}

fn payment_in(
    tx: &Transaction,
    currency: &str,
    calendar: &Calendar,
) -> Option<(String, Amount, bool)> {
    let Transaction::Payment(payment) = tx else {
        return None;
    };
    if !payment.asset.symbol.eq_ignore_ascii_case(currency) {
        return None;
    }
    let fuel = payment
        .meta
        .categories
        .iter()
        .any(|key| key == "fuel" || key.starts_with("fuel."));
    Some((
        tx_day(calendar, &payment.meta.timestamp)
            .map(date_key)
            .unwrap_or_default(),
        payment.amount,
        fuel,
    ))
}

pub fn car_costs(doc: &VaultDoc, store_id: &StoreId, today: NaiveDate) -> Result<CarCosts> {
    let car = car_info(doc, store_id)?;
    let currency = find_store(doc, store_id.as_str())
        .and_then(|store| store.property.as_ref())
        .map(|info| info.currency.to_lowercase())
        .unwrap_or_default();
    let since = date_key(today.checked_sub_months(Months::new(12)).unwrap_or(today));
    let month = date_key(today).chars().take(7).collect::<String>();
    let calendar = calendar_of(doc);
    let mut total = Amount::ZERO;
    let mut fuel_month = Amount::ZERO;
    let mut fuel_count = 0;
    for link in doc
        .tx_properties
        .iter()
        .filter(|link| link.property_id == store_id.as_str())
    {
        let Some(tx) = doc
            .transactions
            .iter()
            .find(|tx| tx.meta().id == link.tx_id)
        else {
            continue;
        };
        let Some((day, amount, fuel)) = payment_in(tx, &currency, &calendar) else {
            continue;
        };
        if day >= since {
            total += amount;
        }
        if fuel && day.starts_with(&month) {
            fuel_month += amount;
            fuel_count += 1;
        }
    }
    for entry in &car.service_log {
        let own = entry.transaction_id.is_none() && entry.currency.eq_ignore_ascii_case(&currency);
        if own && entry.date >= since {
            total += entry.amount.unwrap_or(Amount::ZERO);
        }
    }
    if let Some(osago) = car
        .osago
        .as_ref()
        .filter(|value| value.currency.eq_ignore_ascii_case(&currency))
    {
        total += osago.amount.unwrap_or(Amount::ZERO);
    }
    let seen: Vec<u32> = car
        .service_log
        .iter()
        .filter(|entry| entry.date >= since)
        .filter_map(|entry| entry.mileage)
        .chain(car.mileage_km)
        .collect();
    let driven = match (seen.iter().min(), seen.iter().max()) {
        (Some(low), Some(high)) if high > low => Some(high - low),
        _ => None,
    };
    Ok(CarCosts {
        currency,
        per_month: (total / Amount::from(12)).round(2),
        per_km: driven.map(|km| (total / Amount::from(km)).round(2)),
        fuel_month,
        fuel_count,
    })
}
