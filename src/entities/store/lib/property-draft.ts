import { localDay } from '@/shared/lib/datetime'
import { parseDecimal } from '@/shared/lib/decimal'

/**
 * What a property is and the fields of its kind (owner Q75, 29.11): the kind first — home, car, land or other —
 * then the facts that fit it. Every field is optional; a blank one is saved as «not known yet».
 */

/** The kinds a user picks from; a legacy `house` reads as a home and is never offered. */
export const PROPERTY_KINDS = ['flat', 'car', 'land', 'other'] as const
export type PropertyKind = (typeof PROPERTY_KINDS)[number]

/** The kind a stored category is shown as. */
export const propertyKindOf = (category: PropertyCategory | null | undefined): PropertyKind =>
  !category || category === 'house' ? 'flat' : category

/** Whether a property keeps utilities: a home (a flat or an older vault's house). */
export const isHomeProperty = (info: PropertyInfo | null | undefined) =>
  Boolean(info) && propertyKindOf(info?.category) === 'flat'

/** The fields a property form shows. */
export interface PropertyFieldSet {
  /** The «Аренда» switch: only a home can be rented. */
  rentable: boolean
  address: boolean
  area: boolean
  payDay: boolean
  /** The purchase date and price (or the link to the purchase operation). */
  purchase: boolean
  car: boolean
}

/**
 * Which fields fit a kind (owner Q100, 29.11): a home has the address, area, utilities pay day and the purchase — a
 * rented one (`rented`) only the address, area and pay day, it is not an asset; land the address, area and purchase;
 * a car its own fields and the purchase; «Другое» only the purchase (no address).
 */
export function propertyFieldsOf(kind: PropertyKind, rented: boolean): PropertyFieldSet {
  const home = kind === 'flat'
  const renting = home && rented
  return {
    rentable: home,
    address: home || kind === 'land',
    area: home || kind === 'land',
    payDay: home,
    purchase: !renting,
    car: kind === 'car',
  }
}

/** Whether a saved property is a rented home (Q100). */
export const isRentedProperty = (info: PropertyInfo | null | undefined) => isHomeProperty(info) && Boolean(info?.rented)

/** The form's copy of `PropertyInfo`: every value as typed. */
export interface PropertyDraft {
  category: PropertyCategory
  /** A rented home (Q100). */
  rented: boolean
  address: string
  area: string
  purchasedAt: string
  purchasePrice: string
  currency: string
  payDay: string
  model: string
  year: string
  plate: string
  mileage: string
  osagoUntil: string
  kaskoUntil: string
  serviceDueAt: string
  serviceDueKm: string
  intervalMonths: string
  intervalKm: string
}

export function emptyPropertyDraft(currency: string, category: PropertyCategory = 'flat'): PropertyDraft {
  return {
    category,
    rented: false,
    address: '',
    area: '',
    purchasedAt: '',
    purchasePrice: '',
    currency,
    payDay: '',
    model: '',
    year: '',
    plate: '',
    mileage: '',
    osagoUntil: '',
    kaskoUntil: '',
    serviceDueAt: '',
    serviceDueKm: '',
    intervalMonths: '',
    intervalKm: '',
  }
}

const text = (value: number | string | null | undefined) => (value === null || value === undefined ? '' : String(value))

/** The draft of a saved property; an account without one starts as a home in `currency`. */
export function propertyDraftOf(info: PropertyInfo | null | undefined, currency: string): PropertyDraft {
  if (!info) return emptyPropertyDraft(currency)
  const car = info.car
  return {
    category: info.category,
    rented: Boolean(info.rented),
    address: info.address,
    area: text(info.area),
    purchasedAt: text(info.purchased_at),
    purchasePrice: text(info.purchase_price),
    currency: info.currency || currency,
    payDay: text(info.utilities_pay_day),
    model: text(car?.model),
    year: text(car?.year),
    plate: text(car?.plate),
    mileage: text(car?.mileage_km),
    osagoUntil: text(car?.osago_until),
    kaskoUntil: text(car?.kasko_until),
    serviceDueAt: text(car?.service_due_at),
    serviceDueKm: text(car?.service_due_km),
    intervalMonths: text(car?.service_interval_months),
    intervalKm: text(car?.service_interval_km),
  }
}

const orNull = (value: string) => (value.trim() === '' ? null : value.trim())
const wholeOrNull = (value: string) => {
  const trimmed = value.trim()
  return trimmed === '' || !Number.isInteger(Number(trimmed)) ? null : Number(trimmed)
}
const amountOrNull = (value: string) => (value.trim() === '' ? null : parseDecimal(value.trim()))

/** The car part of a draft; the date the mileage was read stays unless the mileage changed. */
function carInfoOf(draft: PropertyDraft, before: CarInfo | null | undefined): CarInfo {
  const mileage = wholeOrNull(draft.mileage)
  const sameMileage = mileage === (before?.mileage_km ?? null)
  const today = localDay()
  return {
    model: draft.model.trim(),
    year: wholeOrNull(draft.year),
    plate: draft.plate.trim(),
    osago_until: orNull(draft.osagoUntil),
    kasko_until: orNull(draft.kaskoUntil),
    service_due_at: orNull(draft.serviceDueAt),
    service_due_km: wholeOrNull(draft.serviceDueKm),
    service_interval_months: wholeOrNull(draft.intervalMonths),
    service_interval_km: wholeOrNull(draft.intervalKm),
    mileage_km: mileage,
    mileage_at: mileage === null ? null : sameMileage ? (before?.mileage_at ?? today) : today,
  }
}

/**
 * The `PropertyInfo` a draft saves. Only a home keeps the utilities pay day, only a car its papers; the revaluation
 * rule is the saved one (its own command changes it).
 */
export function propertyInfoOf(draft: PropertyDraft, before?: PropertyInfo | null): PropertyInfo {
  const kind = propertyKindOf(draft.category)
  const fields = propertyFieldsOf(kind, draft.rented)
  const payDay = fields.payDay ? wholeOrNull(draft.payDay) : null
  const info: PropertyInfo = {
    category: draft.category,
    // «Другое» shows no address (Q100) but keeps the one an older form saved.
    address: kind === 'car' ? '' : draft.address.trim(),
    area: fields.area ? amountOrNull(draft.area) : null,
    purchased_at: fields.purchase ? orNull(draft.purchasedAt) : null,
    purchase_price: fields.purchase ? amountOrNull(draft.purchasePrice) : null,
    currency: draft.currency,
  }
  if (payDay !== null) info.utilities_pay_day = payDay
  if (fields.car) info.car = carInfoOf(draft, before?.car)
  if (fields.rentable && draft.rented) info.rented = true
  else if (before?.revalue) info.revalue = before.revalue
  return info
}

/** The fields a draft can get wrong, all optional: whole numbers in range and amounts. */
export type PropertyField =
  | 'area'
  | 'purchasePrice'
  | 'payDay'
  | 'year'
  | 'mileage'
  | 'serviceDueKm'
  | 'intervalMonths'
  | 'intervalKm'

/** A field's check; `Checks` are the form's validators, passed in so this file stays free of i18n. */
export interface PropertyChecks {
  amount: (value: string) => string | null
  whole: (value: string, min: number, max: number) => string | null
}

/** The odometer and service mileage cap, km (as the vehicle dialogs). */
export const PROPERTY_KM_MAX = 5_000_000

export function propertyErrors(draft: PropertyDraft, checks: PropertyChecks): Record<PropertyField, string | null> {
  const kind = propertyKindOf(draft.category)
  const car = kind === 'car'
  const skip = (on: boolean, error: () => string | null) => (on ? error() : null)
  return {
    area: skip(kind === 'flat' || kind === 'land', () => checks.amount(draft.area)),
    purchasePrice: skip(propertyFieldsOf(kind, draft.rented).purchase, () => checks.amount(draft.purchasePrice)),
    payDay: skip(kind === 'flat', () => checks.whole(draft.payDay, 1, 31)),
    year: skip(car, () => checks.whole(draft.year, 1900, 2100)),
    mileage: skip(car, () => checks.whole(draft.mileage, 0, PROPERTY_KM_MAX)),
    serviceDueKm: skip(car, () => checks.whole(draft.serviceDueKm, 0, PROPERTY_KM_MAX)),
    intervalMonths: skip(car, () => checks.whole(draft.intervalMonths, 1, 120)),
    intervalKm: skip(car, () => checks.whole(draft.intervalKm, 1, PROPERTY_KM_MAX)),
  }
}
