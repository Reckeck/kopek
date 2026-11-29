import { describe, expect, it } from 'vitest'

import { nextServiceOf } from './vehicle-facts'

const car = (patch: Partial<CarInfo>): CarInfo => ({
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
  ...patch,
})

describe('nextServiceOf', () => {
  it('is nothing without a date or a mileage', () => {
    expect(nextServiceOf(null, '2026-11-29')).toBeNull()
    expect(nextServiceOf(car({ mileage_km: 100 }), '2026-11-29')).toBeNull()
  })

  it('counts the kilometres left and is due within the last thousand', () => {
    expect(nextServiceOf(car({ service_due_km: 75000, mileage_km: 72400 }), '2026-11-29')).toEqual({
      date: null,
      km: 75000,
      kmLeft: 2600,
      due: false,
    })
    expect(nextServiceOf(car({ service_due_km: 75000, mileage_km: 74500 }), '2026-11-29')?.due).toBe(true)
  })

  it('is due on its date', () => {
    expect(nextServiceOf(car({ service_due_at: '2026-11-29' }), '2026-11-29')?.due).toBe(true)
    expect(nextServiceOf(car({ service_due_at: '2027-01-20' }), '2026-11-29')?.due).toBe(false)
  })
})
