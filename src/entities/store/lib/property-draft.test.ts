import { describe, expect, it } from 'vitest'

import {
  emptyPropertyDraft,
  isHomeProperty,
  propertyDraftOf,
  propertyErrors,
  propertyInfoOf,
  propertyKindOf,
} from './property-draft'

const checks = {
  amount: (value: string) => (value && Number.isNaN(Number(value)) ? 'number' : null),
  whole: (value: string, min: number, max: number) => {
    if (!value) return null
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed >= min && parsed <= max ? null : 'range'
  },
}

describe('property kinds', () => {
  it('reads a legacy house as a home', () => {
    expect(propertyKindOf('house')).toBe('flat')
    expect(propertyKindOf(null)).toBe('flat')
    expect(propertyKindOf('car')).toBe('car')
    expect(isHomeProperty({ ...propertyInfoOf(emptyPropertyDraft('rub')), category: 'house' })).toBe(true)
    expect(isHomeProperty(null)).toBe(false)
  })
})

describe('propertyInfoOf', () => {
  it('saves only the name-free blanks as nulls', () => {
    const info = propertyInfoOf(emptyPropertyDraft('rub'))
    expect(info).toEqual({
      category: 'flat',
      address: '',
      area: null,
      purchased_at: null,
      purchase_price: null,
      currency: 'rub',
    })
  })

  it('keeps a home its pay day and area, a car its papers only', () => {
    const home = propertyInfoOf({
      ...emptyPropertyDraft('rub'),
      address: ' ул. Ленина, 5 ',
      area: '54,5',
      payDay: '10',
      model: 'Kia',
    })
    expect(home).toMatchObject({ address: 'ул. Ленина, 5', area: '54.5', utilities_pay_day: 10 })
    expect(home.car).toBeUndefined()

    const car = propertyInfoOf({
      ...emptyPropertyDraft('rub', 'car'),
      address: 'гараж',
      area: '20',
      payDay: '10',
      model: 'Kia Rio',
      year: '2019',
      mileage: '72400',
    })
    expect(car.address).toBe('')
    expect(car.area).toBeNull()
    expect(car.utilities_pay_day).toBeUndefined()
    expect(car.car).toMatchObject({ model: 'Kia Rio', year: 2019, mileage_km: 72400 })
    expect(car.car?.mileage_at).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('keeps the mileage date and the revaluation rule of what was saved', () => {
    const before = propertyInfoOf({ ...emptyPropertyDraft('rub', 'car'), mileage: '100' })
    before.car = { ...(before.car as CarInfo), mileage_at: '2026-01-01' }
    before.revalue = { pct_per_year: '-10', floor: null }
    const next = propertyInfoOf({ ...propertyDraftOf(before, 'usd'), plate: 'А123ВС' }, before)
    expect(next.car?.mileage_at).toBe('2026-01-01')
    expect(next.car?.plate).toBe('А123ВС')
    expect(next.revalue).toEqual(before.revalue)
  })

  it('round-trips a saved property through the draft', () => {
    const saved = propertyInfoOf({
      ...emptyPropertyDraft('eur'),
      address: 'Main st',
      purchasedAt: '2024-06-12',
      purchasePrice: '2900000',
    })
    expect(propertyInfoOf(propertyDraftOf(saved, 'rub'), saved)).toEqual(saved)
  })
})

describe('propertyErrors', () => {
  it('checks only the fields of the kind', () => {
    const home = propertyErrors({ ...emptyPropertyDraft('rub'), payDay: '40', year: 'abc' }, checks)
    expect(home.payDay).toBe('range')
    expect(home.year).toBeNull()
    const car = propertyErrors(
      { ...emptyPropertyDraft('rub', 'car'), payDay: '40', year: '1800', intervalKm: '0' },
      checks,
    )
    expect(car.payDay).toBeNull()
    expect(car.year).toBe('range')
    expect(car.intervalKm).toBe('range')
  })
})
