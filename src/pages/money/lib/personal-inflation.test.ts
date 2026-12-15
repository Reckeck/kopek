import { describe, expect, it } from 'vitest'

import {
  changeLine,
  countKey,
  crossesYears,
  leftOutGroups,
  MOVERS,
  movers,
  ownMonths,
  shownCurrency,
} from './personal-inflation'

const entry = (currency: string): PersonalInflationCurrency => ({
  currency,
  products_ready: 0,
  figure: null,
  left_out: [],
  official: null,
})
const report: PersonalInflation = {
  month: '2026-12',
  window_start: '2025-12',
  products_needed: 3,
  currencies: [entry('rub'), entry('thb')],
}
const product = (name: string, change: string, contribution = '0'): PersonalInflationProduct => ({
  product_id: name,
  name,
  unit: null,
  archived: false,
  first_month: '2026-01',
  last_month: '2026-12',
  first_price: '100',
  last_price: '110',
  change_pct: change,
  contribution,
})
const left = (name: string, reason: PersonalInflationReason): PersonalInflationLeftOut => ({
  product_id: name,
  name,
  unit: null,
  archived: false,
  reason,
  lines: 1,
  counted: false,
})

describe('shownCurrency', () => {
  it('keeps the picked currency while the answer has it, else shows the first', () => {
    expect(shownCurrency(report, null)?.currency).toBe('rub')
    expect(shownCurrency(report, 'thb')?.currency).toBe('thb')
    expect(shownCurrency(report, 'usd')?.currency).toBe('rub')
    expect(shownCurrency({ ...report, currencies: [] }, 'thb')).toBeNull()
    expect(shownCurrency(null, null)).toBeNull()
  })
})

describe('changeLine', () => {
  it('starts at zero and reads in percent', () => {
    expect(
      changeLine([
        { month: '2026-01', index: '100' },
        { month: '2026-02', index: '104.5' },
        { month: '2026-03', index: '98' },
      ]),
    ).toEqual([0, 4.5, -2])
  })
})

describe('movers', () => {
  it('orders by the percent itself, not by the weight in the basket', () => {
    const { risen, fallen } = movers([
      product('milk', '8', '5'),
      product('coffee', '25', '1'),
      product('salt', '0'),
      product('tea', '-3', '-2'),
      product('rice', '-12', '-1'),
    ])
    expect(risen.map((row) => row.name)).toEqual(['coffee', 'milk'])
    expect(fallen.map((row) => row.name)).toEqual(['rice', 'tea'])
  })

  it('shows a few of many', () => {
    const many = Array.from({ length: MOVERS + 3 }, (_unused, at) => product(`p${at}`, String(at + 1)))
    expect(movers(many).risen).toHaveLength(MOVERS)
    expect(movers(many).risen[0].change_pct).toBe(String(MOVERS + 3))
  })
})

describe('ownMonths', () => {
  const figure = { first_month: '2026-01', last_month: '2026-12' }

  it('names the months of a product only when they are not those of the figure', () => {
    expect(ownMonths(figure, figure)).toBeNull()
    expect(ownMonths({ first_month: '2026-03', last_month: '2026-12' }, figure)).toEqual({
      from: '2026-03',
      to: '2026-12',
    })
  })
})

describe('leftOutGroups', () => {
  it('puts what the user can fix first and drops the reasons without a product', () => {
    const groups = leftOutGroups([
      left('soap', 'outside_run'),
      left('tea', 'suspect'),
      left('sugar', 'no_quantity'),
      left('jam', 'suspect'),
      { ...left('milk', 'suspect'), counted: true },
    ])
    expect(groups.map((group) => [group.kind, group.rows.map((row) => row.name)])).toEqual([
      ['no_quantity', ['sugar']],
      ['suspect_lines', ['milk']],
      ['suspect', ['tea', 'jam']],
      ['outside_run', ['soap']],
    ])
  })
})

describe('the words of the span', () => {
  it('agrees with the count and names the years only across a year', () => {
    expect(countKey('months', 11, 'ru')).toBe('months.many')
    expect(countKey('months', 3, 'ru')).toBe('months.few')
    expect(countKey('months', 1, 'en')).toBe('months.one')
    expect(crossesYears('2026-01', '2026-12')).toBe(false)
    expect(crossesYears('2025-12', '2026-12')).toBe(true)
  })
})
