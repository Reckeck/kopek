import { describe, expect, it } from 'vitest'

import { flowReport, pickedMonth } from './report-flow'

const row = (month: string, income: string, fixed: string, daily: string, aside = '0') =>
  ({
    month,
    income,
    fixed,
    daily,
    savings_moved: aside,
    net: String(Number(income) - Number(fixed) - Number(daily)),
  }) as CashflowRow
const shape = (over: Partial<CashflowShape> = {}): CashflowShape => ({
  first_data_month: '2026-10',
  usual_months: 2,
  usual_spent: '60000',
  usual_net: '40000',
  best_month: '2026-10',
  worst_month: '2026-11',
  running: { month: '2026-12', days_elapsed: 7, days_total: 31, forecast_spent: '70000' },
  skipped_no_rate: 0,
  ...over,
})
const report = (over: Partial<CashflowShape> = {}) =>
  ({
    rows: [
      row('2026-09', '0', '0', '0'),
      row('2026-10', '100000', '30000', '20000', '10000'),
      row('2026-11', '100000', '40000', '30000'),
      row('2026-12', '50000', '5000', '10000'),
    ],
    shape: shape(over),
  }) as unknown as CashflowReport

describe('flowReport', () => {
  it('starts at the first month with data and cuts the spending into mandatory and flexible', () => {
    const view = flowReport(report())
    expect(view?.months.map((month) => month.month)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(view?.months[0]).toMatchObject({ fixed: 30000, flexible: 20000, spent: 50000, aside: 10000, net: 50000 })
    expect(view).toMatchObject({ usualSpent: 60000, usualNet: 40000, usualMonths: 2, hasData: true })
  })

  it('marks the running month partial and gives it alone a forecast', () => {
    const view = flowReport(report())
    expect(view?.months.map((month) => [month.partial, month.forecast])).toEqual([
      [false, null],
      [false, null],
      [true, 70000],
    ])
    expect(view?.running).toEqual({ month: '2026-12', elapsed: 7, total: 31 })
  })

  it('names the best and the worst month, and only the best when they are one', () => {
    expect(flowReport(report())?.best?.month).toBe('2026-10')
    expect(flowReport(report())?.worst?.month).toBe('2026-11')
    expect(flowReport(report({ worst_month: '2026-10' }))?.worst).toBeNull()
  })

  it('has no usual month without a baseline and no view without a report', () => {
    const view = flowReport(
      report({ usual_spent: null, usual_net: null, usual_months: 0, best_month: null, worst_month: null }),
    )
    expect(view).toMatchObject({ usualSpent: null, usualNet: null, best: null, worst: null })
    expect(flowReport(null)).toBeNull()
  })
})

describe('pickedMonth', () => {
  it('is the picked month while the report has it, else the last', () => {
    const view = flowReport(report())
    expect(pickedMonth(view, '2026-10')?.month).toBe('2026-10')
    expect(pickedMonth(view, '2025-01')?.month).toBe('2026-12')
    expect(pickedMonth(view, null)?.month).toBe('2026-12')
    expect(pickedMonth(null, null)).toBeNull()
  })
})
