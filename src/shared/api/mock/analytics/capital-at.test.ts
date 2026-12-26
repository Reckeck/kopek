import { describe, expect, it } from 'vitest'

import { analyticsContext } from '../market'
import { mockCapitalAt } from './capital-at'

describe('mock capital at a date', () => {
  it('caps a future day at today and calls it live', () => {
    const result = mockCapitalAt('2099-01-01', analyticsContext())
    expect(result.is_live).toBe(true)
    expect(result.stores.length).toBeGreaterThan(0)
  })

  it('shows nothing before the first operation, every store not yet open or empty', () => {
    const result = mockCapitalAt('1999-01-01', analyticsContext())
    expect(result.is_live).toBe(false)
    expect(result.stores.every((row) => Number(row.own_base) === 0)).toBe(true)
  })
})
