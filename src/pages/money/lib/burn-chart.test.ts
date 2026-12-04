import { describe, expect, it } from 'vitest'

import { burnChart } from './burn-chart'

const overview = (
  patch: Partial<BudgetHero> = {},
  burn = [
    { day: 1, left: '90' },
    { day: 2, left: '80' },
  ],
) =>
  ({
    month: '2026-12',
    hero: { plan_left_today: '80', forecast_end: '-20', ...patch },
    burn,
    days: Array.from({ length: 4 }, (_unused, index) => ({ day: index + 1, spent: '0', scheduled: false })),
  }) as unknown as BudgetOverview

describe('burnChart', () => {
  it('has the lived days solid and the days ahead on a line to the forecast', () => {
    const chart = burnChart(overview())
    expect(chart?.days.map((day) => [day.forecast, Math.round(day.left)])).toEqual([
      [false, 90],
      [false, 80],
      [true, 30],
      [true, -20],
    ])
  })

  it('scales the pool back to the 1st from the even pace of today', () => {
    expect(burnChart(overview())?.pool).toBe(160)
  })

  it('has no chart without income to plan from', () => {
    expect(burnChart(overview({ plan_left_today: null }))).toBeNull()
    expect(burnChart(overview({}, []))).toBeNull()
  })
})
