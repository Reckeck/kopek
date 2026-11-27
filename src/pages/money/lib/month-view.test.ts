import { describe, expect, it } from 'vitest'

import {
  evenPace,
  isMonthCategory,
  ownTransferIds,
  upcomingFlow,
  monthElapsed,
  monthLimits,
  restOfMonth,
  screenOf,
} from './month-view'

const status = (limit: string, extra: Partial<Budget> = {}) =>
  ({
    budget: {
      id: limit,
      active: true,
      target: { category: 'food' },
      period: 'month',
      limit,
      currency: 'rub',
      warn: true,
      ...extra,
    },
    spent: '1000',
  }) as unknown as BudgetStatus

const item = (date: string) => ({ date }) as UpcomingItem

describe('screenOf', () => {
  it('lights «Месяц» on the landing and the month, «План» on the plan, nothing elsewhere', () => {
    expect(screenOf('money')).toBe('month')
    expect(screenOf('money-month')).toBe('month')
    expect(screenOf('money-plan')).toBe('plan')
    expect(screenOf('money-where')).toBeNull()
  })
})

describe('evenPace', () => {
  it('is the share of the period gone, clamped to the track', () => {
    const start = '2026-11-01T00:00:00Z'
    const end = '2026-11-11T00:00:00Z'
    expect(evenPace(start, end, Date.parse('2026-11-06T00:00:00Z'))).toBe(50)
    expect(evenPace(start, end, Date.parse('2026-10-01T00:00:00Z'))).toBe(0)
    expect(evenPace(start, end, Date.parse('2026-12-01T00:00:00Z'))).toBe(100)
    expect(evenPace(end, start)).toBe(0)
  })
})

describe('monthLimits', () => {
  it('adds the active monthly limits and their spending, leaving out the overall one, weekly ones and paused ones', () => {
    const statuses = [
      status('29000'),
      status('25000'),
      status('90000', { target: 'total' }),
      status('5000', { period: 'week' }),
      status('7000', { active: false }),
    ]
    expect(monthLimits(statuses)).toEqual({ limit: 54000, spent: 2000, currency: 'rub' })
  })
  it('has no one sum for limits in several currencies, nor for none', () => {
    expect(monthLimits([status('29000'), status('500', { currency: 'usd' })])).toBeNull()
    expect(monthLimits([])).toBeNull()
  })
})

describe('restOfMonth', () => {
  it('keeps the items from today to the end of this month', () => {
    const items = [item('2026-11-10'), item('2026-11-20'), item('2026-11-30'), item('2026-12-01')]
    expect(restOfMonth(items, '2026-11-20').map((entry) => entry.date)).toEqual(['2026-11-20', '2026-11-30'])
  })
})

describe('monthElapsed', () => {
  it('is today of the month’s days, from the backend pace or the local date', () => {
    expect(monthElapsed('2026-11-26', 26, 30)).toBeCloseTo(86.67, 1)
    expect(monthElapsed('2026-11-26')).toBeCloseTo(86.67, 1)
    expect(monthElapsed('2026-02-14')).toBe(50)
    expect(monthElapsed('')).toBe(0)
  })
})

describe('isMonthCategory', () => {
  it('keeps category and wallet limits in force, drops the overall one and a paused one', () => {
    expect(isMonthCategory({ active: true, target: { category: 'food' } })).toBe(true)
    expect(isMonthCategory({ active: true, target: { store: {} } as unknown as BudgetTarget })).toBe(true)
    expect(isMonthCategory({ active: true, target: 'total' })).toBe(false)
    expect(isMonthCategory({ active: false, target: { category: 'food' } })).toBe(false)
  })
})

describe('upcomingFlow', () => {
  const transfers = ownTransferIds([
    { id: 'bybit', from_store: 'card', to_store: 'bybit' },
    { id: 'rent', from_store: 'card', to_store: null },
  ])
  const planned = (source: string, amount: string, kind: UpcomingKind = 'automation') =>
    ({ kind, source_id: source, amount }) as UpcomingItem

  it('draws an own transfer plain', () => {
    expect([...transfers]).toEqual(['bybit'])
    expect(upcomingFlow(planned('bybit', '15000'), transfers)).toBeUndefined()
  })
  it('colours money in and out by the sign', () => {
    expect(upcomingFlow(planned('rent', '-45000'), transfers)).toBe('expense')
    expect(upcomingFlow(planned('salary', '30000', 'reminder'), transfers)).toBe('income')
  })
})
