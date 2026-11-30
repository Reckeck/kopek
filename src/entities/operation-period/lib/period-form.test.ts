import { describe, expect, it } from 'vitest'

import { MAX_PERIOD_DAYS } from '@/shared/lib/limits'

import {
  halfPeriod,
  isNormalPeriod,
  monthPeriod,
  periodDays,
  periodMonths,
  periodOfKind,
  periodProblem,
  quarterPeriod,
  samePeriod,
  spansMonths,
  yearPeriod,
} from './period-form'

const range = (start: string, end: string): OpPeriod => ({ kind: 'range', start, end })

describe('normal forms (P2)', () => {
  it('builds a month, a half, a quarter and a year around a day', () => {
    expect(monthPeriod('2026-02-14')).toEqual({ kind: 'month', start: '2026-02-01', end: '2026-02-28' })
    expect(monthPeriod('2026-11-05', -1)).toEqual({ kind: 'month', start: '2026-10-01', end: '2026-10-31' })
    expect(halfPeriod('2026-10-03', 'second')).toEqual({ kind: 'half', start: '2026-10-16', end: '2026-10-31' })
    expect(halfPeriod('2026-02-20', 'first')).toEqual({ kind: 'half', start: '2026-02-01', end: '2026-02-15' })
    expect(quarterPeriod('2026-11-05')).toEqual({ kind: 'quarter', start: '2026-10-01', end: '2026-12-31' })
    expect(yearPeriod('2026-11-05')).toEqual({ kind: 'year', start: '2026-01-01', end: '2026-12-31' })
    expect(periodOfKind('half', '2026-11-20')).toEqual({ kind: 'half', start: '2026-11-16', end: '2026-11-30' })
  })

  it('accepts every built form and refuses a shifted one', () => {
    for (const kind of ['month', 'half', 'quarter', 'year'] as const) {
      expect(isNormalPeriod(periodOfKind(kind, '2024-02-29'))).toBe(true)
    }
    expect(periodProblem({ kind: 'month', start: '2026-10-02', end: '2026-10-31' })).toBe('notNormal')
    expect(periodProblem({ kind: 'half', start: '2026-10-01', end: '2026-10-16' })).toBe('notNormal')
    expect(periodProblem({ kind: 'quarter', start: '2026-02-01', end: '2026-04-30' })).toBe('notNormal')
    expect(periodProblem({ kind: 'year', start: '2026-01-01', end: '2026-12-30' })).toBe('notNormal')
  })

  it(`a range is at most ${MAX_PERIOD_DAYS} days: the limit passes, one day more fails`, () => {
    expect(periodDays('2026-01-01', '2027-01-01')).toBe(366)
    expect(periodProblem(range('2026-01-01', '2027-01-01'))).toBeNull()
    expect(periodProblem(range('2026-01-01', '2027-01-02'))).toBe('tooLong')
  })

  it('refuses a range that ends before it starts and a date that is not a day', () => {
    expect(periodProblem(range('2026-05-02', '2026-05-01'))).toBe('endBeforeStart')
    expect(periodProblem(range('2026-02-30', '2026-03-01'))).toBe('badDate')
    expect(periodProblem(range('', '2026-03-01'))).toBe('badDate')
  })
})

describe('months touched', () => {
  it('lists the months of a period and tells a multi-month one', () => {
    expect(periodMonths(range('2026-10-20', '2027-01-03'))).toEqual(['2026-10', '2026-11', '2026-12', '2027-01'])
    expect(spansMonths(halfPeriod('2026-10-01', 'second'))).toBe(false)
    expect(spansMonths(quarterPeriod('2026-10-01'))).toBe(true)
    expect(spansMonths(null)).toBe(false)
  })

  it('compares periods by kind and days', () => {
    expect(samePeriod(monthPeriod('2026-10-05'), monthPeriod('2026-10-30'))).toBe(true)
    expect(samePeriod(monthPeriod('2026-10-05'), range('2026-10-01', '2026-10-31'))).toBe(false)
    expect(samePeriod(undefined, null)).toBe(false)
  })
})
