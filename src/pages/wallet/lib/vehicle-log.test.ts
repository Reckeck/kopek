import { describe, expect, it } from 'vitest'

import { costWorthShowing, newestServices, osagoOf } from './vehicle-log'

const entry = (id: string, date: string): ServiceEntry => ({ id, date, currency: 'rub', work: id })
const car = (extra: Partial<CarInfo>): CarInfo =>
  ({
    model: '',
    plate: '',
    year: null,
    osago_until: null,
    kasko_until: null,
    service_due_at: null,
    service_due_km: null,
    service_interval_months: null,
    service_interval_km: null,
    mileage_km: null,
    mileage_at: null,
    ...extra,
  }) as CarInfo

describe('vehicle log', () => {
  it('lists the newest services first and cuts the short list', () => {
    const log = car({ service_log: [entry('a', '2026-03-01'), entry('b', '2026-10-12'), entry('c', '2026-11-03')] })
    expect(newestServices(log).map((service) => service.id)).toEqual(['c', 'b', 'a'])
    expect(newestServices(log, 2).map((service) => service.id)).toEqual(['c', 'b'])
    expect(newestServices(null)).toEqual([])
  })

  it('reads the ОСАГО from its record, else from the old end date', () => {
    expect(osagoOf(car({ osago: { amount: '9800', currency: 'rub', valid_to: '2026-12-14' } }))).toEqual({
      validTo: '2026-12-14',
      amount: '9800',
      currency: 'rub',
    })
    expect(osagoOf(car({ osago_until: '2027-01-01' }))?.amount).toBeNull()
    expect(osagoOf(car({}))).toBeNull()
  })

  it('shows the ownership line only for a cost above zero', () => {
    expect(costWorthShowing({ currency: 'rub', per_month: '0', fuel_month: '0', fuel_count: 0 })).toBe(false)
    expect(costWorthShowing({ currency: 'rub', per_month: '9300', fuel_month: '0', fuel_count: 0 })).toBe(true)
    expect(costWorthShowing(undefined)).toBe(false)
  })
})
