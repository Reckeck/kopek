import { describe, expect, it } from 'vitest'

import { compareView, dayTicks, flowView, insightLines, reportTab, spendingShares, yearView } from './reports-view'

const cash = (month: string, income: string, fixed: string, daily: string) => ({ month, income, fixed, daily })
const day = (date: string, spent: string) => ({ date, spent }) as unknown as CalendarDay
const month = (days: CalendarDay[]) => ({ days }) as unknown as CalendarMonth

describe('reportTab', () => {
  it('knows the five tabs and falls back to the flow', () => {
    expect(reportTab('compare')).toBe('compare')
    expect(reportTab(['year'])).toBe('year')
    expect(reportTab(undefined)).toBe('flow')
    expect(reportTab('nope')).toBe('flow')
  })
})

describe('flowView', () => {
  it('adds the fixed and the everyday spending and reads the savings rate off the income', () => {
    const view = flowView({
      rows: [cash('2026-10', '100000', '30000', '20000'), cash('2026-11', '100000', '40000', '40000')],
    } as unknown as CashflowReport)
    expect(view?.months[0]).toMatchObject({ spent: 50000, net: 50000 })
    expect(view).toMatchObject({ income: 200000, spent: 130000, net: 70000, rate: 35, hasData: true })
  })

  it('has no rate without income and no data without money', () => {
    const view = flowView({ rows: [cash('2026-10', '0', '0', '0')] } as unknown as CashflowReport)
    expect(view).toMatchObject({ rate: null, hasData: false })
    expect(flowView(null)).toBeNull()
  })
})

describe('yearView', () => {
  it('takes the totals, the best and the worst month, and marks empty months', () => {
    const row = (monthKey: string, empty: boolean) => ({
      ...cash(monthKey, '100', '20', '30'),
      savings_fact: '50',
      saved_pct: '50',
      empty,
    })
    const view = yearView({
      year: 2026,
      rows: [row('2026-01', false), row('2026-02', true)],
      total: { income: '100', savings_fact: '50', saved_pct: '50' },
      best_month: '2026-01',
      worst_month: null,
    } as unknown as YearReport)
    expect(view).toMatchObject({ saved: 50, savedPct: 50, best: '2026-01', worst: null, hasData: true })
    expect(view?.months[1].savedPct).toBeNull()
  })
})

describe('spendingShares', () => {
  const rowOf = (key: string, total: string, parent?: string) => ({ key, total, parent })
  const report = (rows: ReturnType<typeof rowOf>[]) =>
    ({
      groups: [
        { group: 'daily', rows },
        { group: 'income', rows: [rowOf('salary', '999')] },
      ],
    }) as unknown as CategoriesReport

  it('ranks top-level spending categories, skips income and subcategories, folds the tail into one rest', () => {
    const shares = spendingShares(
      report([rowOf('a', '50'), rowOf('b', '30'), rowOf('a1', '40', 'a'), rowOf('c', '10'), rowOf('d', '10')]),
      2,
    )
    expect(shares.map((share) => share.key)).toEqual(['a', 'b', '__rest'])
    expect(shares[0].share).toBeCloseTo(50)
    expect(shares.reduce((sum, share) => sum + share.share, 0)).toBeCloseTo(100)
  })

  it('is empty without spending', () => {
    expect(spendingShares(report([rowOf('a', '0')]))).toEqual([])
    expect(spendingShares(null)).toEqual([])
  })
})

describe('compareView', () => {
  const nov = month([day('2026-11-01', '10'), day('2026-11-02', '20'), day('2026-11-03', '0')])
  const dec = month([day('2026-12-01', '5'), day('2026-12-02', '5'), day('2026-12-03', '50'), day('2026-12-04', '0')])

  it('piles spending up by day and stops the running month at today', () => {
    const view = compareView(month(dec.days), nov, '2026-12-02')
    expect(view?.current).toEqual([5, 10, null, null])
    expect(view?.previous).toEqual([10, 30, 30, 30])
    expect(view?.todayIndex).toBe(1)
    expect(view?.atToday).toEqual({ current: 10, previous: 30, diff: -20 })
  })

  it('keeps a whole past month whole', () => {
    const view = compareView(nov, dec, '2026-12-20')
    expect(view?.current).toEqual([10, 30, 30, 30])
    expect(view?.todayIndex).toBeNull()
    expect(view?.atToday?.current).toBe(30)
  })

  it('has no today for a month that has not begun', () => {
    const view = compareView(dec, nov, '2026-11-20')
    expect(view?.atToday).toBeNull()
    expect(view?.current.every((value) => value === null)).toBe(true)
  })

  it('waits for both months', () => {
    expect(compareView(nov, null, '2026-12-01')).toBeNull()
  })
})

describe('insightLines', () => {
  it('keeps the facts that have a sentence and picks the one without a share when there is none', () => {
    const fact = (code: InsightCode, pct: string | null) => ({ code, amount: '1', pct, subject: null }) as Insight
    const lines = insightLines([fact('saved', '10'), fact('wealth_up', null), fact('top_category', null)])
    expect(lines.map((line) => line.key)).toEqual(['insight.saved', 'insight.top_category_abs'])
    expect(insightLines(undefined)).toEqual([])
  })
})

describe('dayTicks', () => {
  it('names the 1st, each week and the last day, not a week crowding the last', () => {
    expect(dayTicks(31)).toEqual([0, 7, 14, 21, 30])
    expect(dayTicks(29)).toEqual([0, 7, 14, 21, 28])
    expect(dayTicks(1)).toEqual([0])
    expect(dayTicks(0)).toEqual([])
  })
})
