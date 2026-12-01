/** Commands: a car's mileage, service log and ОСАГО, as `usecases/household/vehicle.rs` (ADR 09; costs simplified). */

import { resolve } from './core'
import type { MockCommands } from './core'
import { mockStore } from './tree'

function carOf(storeId: string): CarInfo {
  const store = mockStore(storeId)
  if (store?.property?.category !== 'car') throw { code: 'INVALID_INPUT', message: 'not a car' }
  store.property.car ??= {
    model: '',
    year: null,
    plate: '',
    osago_until: null,
    kasko_until: null,
    service_due_at: null,
    service_due_km: null,
    service_interval_months: null,
    service_interval_km: null,
    mileage_km: null,
    mileage_at: null,
  }
  return store.property.car
}

function moveNext(car: CarInfo, day: string, km: number | null) {
  const date = new Date(day)
  if (car.service_interval_months) {
    date.setMonth(date.getMonth() + car.service_interval_months)
    car.service_due_at = date.toISOString().slice(0, 10)
  } else car.service_due_at = null
  const now = km ?? car.mileage_km
  car.service_due_km = car.service_interval_km && now !== null ? now + car.service_interval_km : null
}

const today = () => new Date().toISOString().slice(0, 10)

export const vehicleCommands: MockCommands = {
  vehicle_update_mileage: ({ body }) => {
    const input = body as VehicleMileageInput
    const car = carOf(input.store_id)
    car.mileage_km = input.km
    car.mileage_at = today()
    return resolve(mockStore(input.store_id))
  },
  vehicle_service_record: ({ body }) => {
    const input = body as VehicleServiceRecordInput
    const car = carOf(input.store_id)
    car.service_log = [
      ...(car.service_log ?? []),
      {
        id: `service-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: input.date,
        mileage: input.km ?? undefined,
        amount: input.amount ?? undefined,
        currency: input.currency.toLowerCase(),
        work: input.work.trim(),
        transaction_id: input.transaction_id ?? undefined,
      },
    ].sort((left, right) => left.date.localeCompare(right.date))
    if (input.km !== null && (car.mileage_km === null || input.km >= car.mileage_km)) {
      car.mileage_km = input.km
      car.mileage_at = input.date
    }
    if (input.remind) moveNext(car, input.date, input.km)
    return resolve(mockStore(input.store_id))
  },
  vehicle_set_osago: ({ args }) => {
    const car = carOf(String(args?.storeId))
    const osago = (args?.osago ?? null) as Osago | null
    car.osago = osago ? { ...osago, currency: osago.currency.toLowerCase() } : undefined
    car.osago_until = osago?.valid_to ?? null
    return resolve(mockStore(String(args?.storeId)))
  },
  vehicle_restore_car: ({ args }) => {
    const store = mockStore(String(args?.storeId))
    if (store?.property) store.property.car = structuredClone(args?.car as CarInfo)
    return resolve(store)
  },
  vehicle_costs: ({ args }) => {
    const store = mockStore(String(args?.storeId))
    const car = store?.property?.car
    const currency = (store?.property?.currency ?? '').toLowerCase()
    const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)
    const log = (car?.service_log ?? []).filter((entry) => entry.date >= since && entry.currency === currency)
    const total =
      log.reduce((sum, entry) => sum + Number(entry.amount ?? 0), 0) +
      (car?.osago?.currency === currency ? Number(car.osago.amount ?? 0) : 0)
    const seen = [
      ...log.flatMap((entry) => (entry.mileage == null ? [] : [entry.mileage])),
      ...(car?.mileage_km == null ? [] : [car.mileage_km]),
    ]
    const driven = seen.length ? Math.max(...seen) - Math.min(...seen) : 0
    const costs: CarCosts = {
      currency,
      per_month: (total / 12).toFixed(2),
      per_km: driven > 0 ? (total / driven).toFixed(2) : undefined,
      fuel_month: '0',
      fuel_count: 0,
    }
    return resolve(costs)
  },
  vehicle_service_done: ({ body }) => {
    const input = body as VehicleServiceDoneInput
    const car = carOf(input.store_id)
    if (input.km !== null) {
      car.mileage_km = input.km
      car.mileage_at = input.date
    }
    const date = new Date(input.date)
    if (car.service_interval_months) {
      date.setMonth(date.getMonth() + car.service_interval_months)
      car.service_due_at = date.toISOString().slice(0, 10)
    } else car.service_due_at = null
    car.service_due_km =
      car.service_interval_km && car.mileage_km !== null ? car.mileage_km + car.service_interval_km : null
    return resolve(mockStore(input.store_id))
  },
}
