import { describe, expect, it } from 'vitest'

import { analyticsContext } from '../market'
import { mockCapitalChange } from './capital-change'

describe('mock capital change', () => {
  it('is the end less the start, and its share of the start', () => {
    const result = mockCapitalChange('2026-01-01', '2099-12-31', analyticsContext())
    expect(Number(result.at_end) - Number(result.at_start)).toBeCloseTo(Number(result.change), 1)
    if (Number(result.at_start) !== 0) {
      expect(Number(result.change_pct)).toBeCloseTo(
        (Number(result.change) / Math.abs(Number(result.at_start))) * 100,
        0,
      )
    } else expect(result.change_pct).toBeNull()
  })

  it('starts from nothing before the first operation', () => {
    expect(mockCapitalChange('1999-01-01', '1999-01-31', analyticsContext()).change_pct).toBeNull()
  })
})
