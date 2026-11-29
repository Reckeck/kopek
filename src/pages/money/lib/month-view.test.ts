import { describe, expect, it } from 'vitest'

import { evenPace, isMonthCategory, monthElapsed, monthLimits } from './month-view'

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
