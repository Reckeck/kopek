import { describe, expect, it } from 'vitest'

import {
  cashflowFigures,
  categorySpent,
  monthResult,
  pastMonthBudgets,
  pastRequests,
  pastStatus,
  pastStatuses,
} from './past-month'

const budget = (id: string, target: BudgetTarget, extra: Partial<Budget> = {}): Budget => ({
  id,
  active: true,
  target,
  period: 'month',
  limit: '1000',
  currency: 'rub',
  warn: true,
  ...extra,
})

const row = (key: string, total: string): CategoryRow => ({
  key,
  group: null,
  cells: [total],
  total,
  average: total,
  share: '0',
  delta_pct: null,
  unpriced: 0,
})

const META: ReportMeta = { currency: 'rub', months: ['2026-10'], real_terms: false, inflation_rate: null, insights: [] }

const categoriesReport = (groups: [CategoryGroup, CategoryRow[]][]): CategoriesReport => ({
  meta: META,
  groups: groups.map(([group, rows]) => ({ group, rows, totals: [], total: '0' })),
  top: [],
  unpriced: { count: 0, days: [], currencies: [] },
})

const cashRow = (income: string, fixed: string, daily: string): CashflowRow => ({
  month: '2026-10',
  income,
  withheld: '0',
  fixed,
  daily,
  savings_moved: '0',
  budget_in: '0',
  budget_out: '0',
  net: String(Number(income) - Number(fixed) - Number(daily)),
  income_by_money_date: income,
})

const cashflow = (income: string, fixed: string, daily: string): CashflowReport => ({
  meta: META,
  rows: [cashRow(income, fixed, daily)],
  total: cashRow(income, fixed, daily),
  shape: {
    first_data_month: null,
    usual_months: 0,
    usual_spent: null,
    usual_net: null,
    best_month: null,
    worst_month: null,
    running: null,
    skipped_no_rate: 0,
  },
})

const STORE: StoreScope = { store_ids: ['card'], include_children: true }

describe('pastMonthBudgets', () => {
  it('keeps the monthly category and wallet limits in force', () => {
    const list = [
      budget('food', { category: 'food' }),
      budget('card', { store: STORE }),
      budget('total', 'total'),
      budget('week', { category: 'cafe' }, { period: 'week' }),
      budget('paused', { category: 'taxi' }, { active: false }),
    ]
    expect(pastMonthBudgets(list).map((item) => item.id)).toEqual(['food', 'card'])
  })
})

describe('pastRequests', () => {
  it('asks one categories report per currency and one cash flow per wallet limit, for the one month', () => {
    const list = [
      budget('food', { category: 'food' }),
      budget('cafe', { category: 'cafe' }),
      budget('usd', { category: 'travel' }, { currency: 'usd' }),
      budget('card', { store: STORE }),
    ]
    const requests = pastRequests(list, '2026-10')
    expect(requests.map((request) => [request.id, request.kind, request.filter.currency])).toEqual([
      ['categories:rub', 'categories', 'rub'],
      ['categories:usd', 'categories', 'usd'],
      ['store:card', 'cashflow', 'rub'],
    ])
    expect(requests[2]?.filter).toMatchObject({ from: '2026-10', to: '2026-10', scope: STORE })
  })
})

describe('categorySpent', () => {
  it('adds up the mandatory and everyday rows of the key only', () => {
    const report = categoriesReport([
      ['income', [row('food', '999')]],
      ['fixed', [row('food', '100'), row('rent', '5000')]],
      ['daily', [row('food', '250')]],
    ])
    expect(categorySpent(report, 'food')).toBe(350)
    expect(categorySpent(report, 'taxi')).toBe(0)
  })
})

describe('pastStatus', () => {
  it('measures the month against today’s limit', () => {
    const status = pastStatus(budget('food', { category: 'food' }), 1250, '2026-10')
    expect(status).toMatchObject({ spent: '1250', remaining: '-250', used: '1.25' })
    expect([status.period_start, status.period_end]).toEqual(['2026-10-01', '2026-11-01'])
  })
})

describe('pastStatuses', () => {
  it('fills each limit from its own report and leaves out the ones still on the way', () => {
    const list = [
      budget('food', { category: 'food' }),
      budget('card', { store: STORE }),
      budget('cafe', { category: 'cafe' }, { currency: 'usd' }),
    ]
    const reports = new Map<string, AnalyticsReport | undefined>([
      ['categories:rub', { categories: categoriesReport([['daily', [row('food', '400')]]]) }],
      ['store:card', { cashflow: cashflow('0', '300', '200') }],
      ['categories:usd', undefined],
    ])
    const statuses = pastStatuses(list, '2026-10', reports)
    expect(statuses.get('food')?.spent).toBe('400')
    expect(statuses.get('card')?.spent).toBe('500')
    expect(statuses.has('cafe')).toBe(false)
  })
})

describe('cashflowFigures', () => {
  it('reads income, mandatory plus everyday spending and what is left', () => {
    expect(cashflowFigures(cashflow('5000', '1000', '1500'))).toEqual({
      income: 5000,
      spent: 2500,
      saved: 2500,
      currency: 'rub',
    })
    expect(cashflowFigures(undefined)).toBeNull()
  })
})

describe('monthResult', () => {
  it('says what the limits left or went over by', () => {
    expect(monthResult({ limit: 1000, spent: 400, currency: 'rub' })).toEqual({
      amount: 600,
      over: false,
      currency: 'rub',
    })
    expect(monthResult({ limit: 1000, spent: 1300, currency: 'rub' })).toEqual({
      amount: 300,
      over: true,
      currency: 'rub',
    })
  })
  it('has none without one sum of limits', () => {
    expect(monthResult(null)).toBeNull()
    expect(monthResult({ limit: 0, spent: 0, currency: 'rub' })).toBeNull()
  })
})
