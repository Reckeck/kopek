import { describe, expect, it } from 'vitest'

import { evenPace, monthElapsed, monthLimits, restOfMonth, screenOf } from './month-view'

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
  it('adds the active monthly limits, leaving out the overall one, weekly ones and paused ones', () => {
    const statuses = [
      status('29000'),
      status('25000'),
      status('90000', { target: 'total' }),
      status('5000', { period: 'week' }),
      status('7000', { active: false }),
    ]
    expect(monthLimits(statuses)).toBe(54000)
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
