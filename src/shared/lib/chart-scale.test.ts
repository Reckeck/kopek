import { describe, expect, it } from 'vitest'

import { axisScale, axisShare } from './chart-scale'

describe('axisScale', () => {
  it('rounds the top up to a nice tick and keeps zero', () => {
    const scale = axisScale(0, 126_000)
    expect(scale.low).toBe(0)
    expect(scale.high).toBe(150_000)
    expect(scale.ticks).toEqual([0, 50_000, 100_000, 150_000])
  })

  it('reaches under zero for a negative low', () => {
    const scale = axisScale(-30_000, 90_000)
    expect(scale.low).toBeLessThan(0)
    expect(scale.ticks).toContain(0)
    expect(scale.high).toBeGreaterThanOrEqual(90_000)
  })

  it('does not divide by zero on an empty series', () => {
    expect(axisScale(0, 0).ticks).toEqual([0, 1])
  })

  it('shares a value between the ends', () => {
    expect(axisShare({ low: 0, high: 100, ticks: [] }, 25)).toBe(0.25)
  })
})
