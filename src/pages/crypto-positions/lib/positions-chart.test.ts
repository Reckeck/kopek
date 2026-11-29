import { describe, expect, it } from 'vitest'

import { niceStep, positionsGeometry, positionsPointAt, positionsSeries } from './positions-chart'

const point = (at: string, value: string, invested = value): CryptoPositionValuePoint => ({
  at,
  value_usd: value,
  invested_usd: invested,
})

describe('positionsSeries', () => {
  it('sorts by time and drops unreadable points', () => {
    const series = positionsSeries([
      point('2026-05-01T00:00:00Z', '200'),
      point('nope', '1'),
      point('2026-03-01T00:00:00Z', '100'),
    ])
    expect(series.map((item) => item.value)).toEqual([100, 200])
  })
})

describe('positionsGeometry', () => {
  it('needs two points', () => {
    expect(positionsGeometry(positionsSeries([point('2026-03-01T00:00:00Z', '100')]), 520, 160)).toBeNull()
  })

  it('places x by the clock, not by the index', () => {
    const series = positionsSeries([
      point('2026-03-01T00:00:00Z', '100'),
      point('2026-03-02T00:00:00Z', '150'),
      point('2026-05-01T00:00:00Z', '200'),
    ])
    const chart = positionsGeometry(series, 520, 160)
    expect(chart?.points[0].x).toBe(48)
    expect(chart?.points[2].x).toBe(510)
    // A day of two months is a sliver of the width, not a half of it.
    expect((chart?.points[1].x ?? 0) - 48).toBeLessThan(10)
    expect(chart?.labels).toHaveLength(3)
  })

  it('keeps zero on the axis so a closed position reads as empty', () => {
    const chart = positionsGeometry(
      positionsSeries([point('2026-03-01T00:00:00Z', '500'), point('2026-04-01T00:00:00Z', '0', '0')]),
      520,
      160,
    )
    expect(chart?.ticks.at(-1)?.value).toBe(0)
  })
})

describe('positionsPointAt', () => {
  it('finds the nearest point in time', () => {
    const series = positionsSeries([
      point('2026-03-01T00:00:00Z', '1'),
      point('2026-03-02T00:00:00Z', '2'),
      point('2026-05-01T00:00:00Z', '3'),
    ])
    expect(positionsPointAt(series, 49, 520)).toBe(0)
    expect(positionsPointAt(series, 500, 520)).toBe(2)
  })
})

describe('niceStep', () => {
  it('rounds to a readable step', () => {
    expect(niceStep(300)).toBe(100)
    expect(niceStep(0)).toBeGreaterThan(0)
  })
})
