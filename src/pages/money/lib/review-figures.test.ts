import { describe, expect, it } from 'vitest'

import { reviewFigures, reviewMonths } from './review-figures'

const row = (month: string, income: string, fixed: string, daily: string, aside = '0') =>
  ({
    month,
    income,
    fixed,
    daily,
    savings_moved: aside,
    net: String(Number(income) - Number(fixed) - Number(daily)),
  }) as CashflowRow
const report = (total: CashflowRow, rows: CashflowRow[] = []) =>
  ({
    rows,
    total,
    shape: {
      first_data_month: '2026-10',
      usual_months: 0,
      usual_spent: null,
      usual_net: null,
      best_month: null,
      worst_month: null,
      running: { month: '2026-12', days_elapsed: 7, days_total: 31, forecast_spent: null },
      skipped_no_rate: 0,
    },
  }) as unknown as CashflowReport

describe('reviewFigures', () => {
  it('reads the four figures from the total and rounds the put-aside share to a whole percent', () => {
    const figures = reviewFigures(report(row('total', '300000', '90000', '60000', '20000')))
    expect(figures).toEqual({ income: 300000, aside: 20000, asidePercent: 7, mandatory: 90000, flexible: 60000 })
  })

  it('has no percent without income and no figures without a report', () => {
    expect(reviewFigures(report(row('total', '0', '1000', '500', '200')))?.asidePercent).toBeNull()
    expect(reviewFigures(null)).toBeNull()
  })
})

describe('reviewMonths', () => {
  const rows = [
    row('2026-09', '999999', '0', '0'),
    row('2026-10', '100000', '30000', '20000'),
    row('2026-11', '40000', '60000', '40000'),
    row('2026-12', '50000', '5000', '10000'),
  ]
  const months = reviewMonths(report(row('total', '0', '0', '0'), rows))

  it('trims months before the first data month and marks the running one partial', () => {
    expect(months?.rows.map((entry) => [entry.label, entry.partial])).toEqual([
      ['2026-10', false],
      ['2026-11', false],
      ['2026-12', true],
    ])
  })

  it('shares one scale, the largest of income and spent, and gives each part a fraction', () => {
    expect(months?.scale).toBe(100000)
    expect(months?.rows[0]).toMatchObject({
      spent: 50000,
      net: 50000,
      incomeBar: 1,
      mandatoryBar: 0.3,
      flexibleBar: 0.2,
    })
    expect(months?.rows[1]).toMatchObject({ incomeBar: 0.4, mandatoryBar: 0.6, flexibleBar: 0.4, net: -60000 })
  })

  it('has zero fractions without any amount and no rows without a report', () => {
    const empty = reviewMonths(report(row('total', '0', '0', '0'), [row('2026-10', '0', '0', '0')]))
    expect(empty).toMatchObject({ scale: 0 })
    expect(empty?.rows[0]).toMatchObject({ incomeBar: 0, mandatoryBar: 0, flexibleBar: 0 })
    expect(reviewMonths(undefined)).toBeNull()
  })
})
