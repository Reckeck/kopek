import { describe, expect, it } from 'vitest'

import type { ChartColors } from '@/shared/lib/chart-theme'

import { projectionOption, projectionSeries, projectionTicks } from './projection-chart'

const day = (number: number, before: number, after: number, projected: boolean): ProjectionDay => ({
  date: `2026-12-${String(number).padStart(2, '0')}`,
  before: String(before),
  after: String(after),
  projected,
})
const DAYS = [day(1, 900, 900, false), day(2, 800, 800, false), day(3, 700, 720, true), day(4, 600, 640, true)]
const colors = new Proxy(
  {},
  { get: (_target, key) => (key === 'heat' || key === 'palette' ? [] : `c-${String(key)}`) },
) as ChartColors
const labels = { actual: 'a', before: 'b', after: 'c', low: 'l' }

describe('projection chart', () => {
  it('draws the lived days once and both plans from today on', () => {
    const lines = projectionSeries(DAYS)
    expect(lines.actual).toEqual([900, 800, null, null])
    expect(lines.before).toEqual([null, 800, 700, 600])
    expect(lines.after).toEqual([null, 800, 720, 640])
    expect(lines.today).toBe(1)
  })

  it('shows the stored plan as its own line only when the draft differs', () => {
    const input = { days: DAYS, low: { date: '2026-12-04', balance: 640 }, currency: 'usd', labels }
    const names = (changed: boolean) =>
      (projectionOption(colors, { ...input, changed }).series as { name: string }[]).map((entry) => entry.name)
    expect(names(false)).toEqual(['a', 'c', 'l'])
    expect(names(true)).toEqual(['a', 'c', 'l', 'b'])
  })

  it('keeps zero on the axis until the balance goes under it', () => {
    const axisMin = (balance: number) => {
      const option = projectionOption(colors, {
        days: [...DAYS, day(5, balance, balance, true)],
        low: { date: '2026-12-05', balance },
        changed: false,
        currency: 'usd',
        labels,
      })
      return (option.yAxis as { min?: number }).min
    }
    expect(axisMin(100)).toBe(0)
    expect(axisMin(-50)).toBeUndefined()
  })

  it('ticks the first day, the weeks and the last day', () => {
    expect(projectionTicks(31)).toEqual([1, 8, 15, 22, 31])
  })
})
