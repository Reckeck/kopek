import { describe, expect, it } from 'vitest'

import { averageOf, gridStep, monthBars, monthsUpTo } from './utility-months'

const series = [
  {
    name: 'Отопление',
    byPeriod: new Map([
      ['2025-10', 3000],
      ['2026-10', 3600],
      ['2026-09', 500],
    ]),
  },
  {
    name: 'Вода',
    byPeriod: new Map([
      ['2025-10', 1000],
      ['2026-10', 900],
    ]),
  },
]

describe('utility months', () => {
  it('lists the months up to the last one', () => {
    expect(monthsUpTo('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  })

  it('compares a month with a year ago and names what moved it', () => {
    const [september, october] = monthBars(series, ['2026-09', '2026-10'])
    expect(october).toMatchObject({ total: 4500, yearAgo: 4000, cause: 'Отопление' })
    expect(october.changePct).toBeCloseTo(12.5)
    expect(september).toMatchObject({ total: 500, yearAgo: null, changePct: null, cause: null })
  })

  it('averages only billed months', () => {
    expect(averageOf(monthBars(series, ['2026-08', '2026-09', '2026-10']))).toBe(2500)
    expect(averageOf(monthBars(series, ['2026-01']))).toBeNull()
  })

  it('picks a round grid step', () => {
    expect(gridStep(9400)).toBe(5000)
    expect(gridStep(8000)).toBe(3000)
    expect(gridStep(0)).toBe(1)
  })
})
