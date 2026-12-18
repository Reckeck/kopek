import { describe, expect, it } from 'vitest'

import {
  monthsOfReview,
  parsePeriod,
  periodQuery,
  periodRange,
  previousLabel,
  previousRange,
  readUntil,
  type Translate,
} from './review-period'

describe('parsePeriod', () => {
  it('reads the three kinds and falls back to the month', () => {
    expect(parsePeriod('quarter')).toBe('quarter')
    expect(parsePeriod('year')).toBe('year')
    expect(parsePeriod('month')).toBe('month')
    expect(parsePeriod(undefined)).toBe('month')
    expect(parsePeriod('week')).toBe('month')
    expect(parsePeriod(['year', 'month'])).toBe('year')
  })
})

describe('periodRange', () => {
  it('is the month itself, with its days', () => {
    expect(periodRange('2026-02', 'month')).toEqual({
      from: '2026-02',
      to: '2026-02',
      firstDay: '2026-02-01',
      lastDay: '2026-02-28',
    })
  })

  it('is the calendar quarter that holds the anchor', () => {
    expect(periodRange('2026-05', 'quarter')).toMatchObject({ from: '2026-04', to: '2026-06', lastDay: '2026-06-30' })
    expect(periodRange('2026-12', 'quarter')).toMatchObject({ from: '2026-10', to: '2026-12', lastDay: '2026-12-31' })
  })

  it('is the calendar year', () => {
    expect(periodRange('2026-08', 'year')).toMatchObject({ from: '2026-01', to: '2026-12', firstDay: '2026-01-01' })
  })
})

describe('previousRange', () => {
  it('steps back by one period', () => {
    expect(previousRange('2026-01', 'month')).toMatchObject({ from: '2025-12', to: '2025-12' })
    expect(previousRange('2026-02', 'quarter')).toMatchObject({ from: '2025-10', to: '2025-12' })
    expect(previousRange('2026-08', 'year')).toMatchObject({ from: '2025-01', to: '2025-12' })
  })
})

describe('monthsOfReview', () => {
  it('lists the 12 months ending in the anchor for the month chip', () => {
    const months = monthsOfReview('2026-03', 'month')
    expect(months).toHaveLength(12)
    expect(months[0]).toBe('2025-04')
    expect(months[11]).toBe('2026-03')
  })

  it('lists the months of the quarter and of the year', () => {
    expect(monthsOfReview('2026-05', 'quarter')).toEqual(['2026-04', '2026-05', '2026-06'])
    expect(monthsOfReview('2026-05', 'year')).toHaveLength(12)
    expect(monthsOfReview('2026-05', 'year')[0]).toBe('2026-01')
  })
})

describe('previousLabel', () => {
  const translate: Translate = (key, params) => `${key}|${JSON.stringify(params)}`

  it('names the previous month by its number key', () => {
    expect(previousLabel('2026-12', 'month', translate)).toBe('budgetReview.period.toMonth.11|{"year":"2026"}')
    expect(previousLabel('2026-01', 'month', translate)).toContain('toMonth.12|{"year":"2025"}')
  })

  it('names the previous quarter and year', () => {
    expect(previousLabel('2026-02', 'quarter', translate)).toBe(
      'budgetReview.period.toQuarter|{"quarter":4,"year":"2025"}',
    )
    expect(previousLabel('2026-08', 'year', translate)).toBe('budgetReview.period.toYear|{"year":"2025"}')
  })
})

describe('periodQuery', () => {
  it('leaves the month out of the address and names the others', () => {
    expect(periodQuery('month')).toEqual({})
    expect(periodQuery('quarter')).toEqual({ period: 'quarter' })
    expect(periodQuery('year')).toEqual({ period: 'year' })
  })
})

describe('readUntil', () => {
  it('is the last month of a closed period and the running month of an open one', () => {
    expect(readUntil(periodRange('2026-05', 'quarter'), '2026-12')).toBe('2026-06')
    expect(readUntil(periodRange('2026-11', 'year'), '2026-11')).toBe('2026-11')
    expect(readUntil(periodRange('2026-11', 'month'), '2026-11')).toBe('2026-11')
  })
})
