import { describe, expect, it } from 'vitest'

import {
  formatChartSpan,
  isWholeMonths,
  keysInSpan,
  rangeFromQuery,
  rangeQuery,
  spanDelta,
  spanFromQuery,
  spanIndexes,
  spanOf,
  spanOfKeys,
  spanOperations,
} from './chart-span'

const RANGES = ['month', 'quarter', 'year', 'all'] as const

describe('chart span', () => {
  it('reads both ends from the address, in order, and refuses anything but days', () => {
    expect(spanFromQuery({ from: '2026-06-04', to: '2026-03-12' })).toEqual({ from: '2026-03-12', to: '2026-06-04' })
    expect(spanFromQuery({ from: '2026-03-12' })).toBeNull()
    expect(spanFromQuery({ from: 'march', to: '2026-03-12' })).toBeNull()
    expect(spanOf('2026-02-30x', '2026-03-01')).toBeNull()
  })

  it('turns dragged day points into their days', () => {
    const days = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']
    expect(spanOfKeys(days, 3, 1)).toEqual({ from: '2026-11-02', to: '2026-11-04' })
  })

  it('turns dragged months into whole months, the running one up to today', () => {
    const months = ['2026-08', '2026-09', '2026-10', '2026-11']
    expect(spanOfKeys(months, 0, 2, '2026-11-27')).toEqual({ from: '2026-08-01', to: '2026-10-31' })
    expect(spanOfKeys(months, 1, 3, '2026-11-27')).toEqual({ from: '2026-09-01', to: '2026-11-27' })
  })

  it('finds the points a span covers, by day or by month', () => {
    const span = { from: '2026-09-15', to: '2026-10-03' }
    expect(spanIndexes(['2026-08', '2026-09', '2026-10', '2026-11'], span)).toEqual({ first: 1, last: 2 })
    expect(spanIndexes(['2026-09-14', '2026-09-15', '2026-10-03', '2026-10-04'], span)).toEqual({ first: 1, last: 2 })
    expect(spanIndexes(['2026-12'], span)).toBeNull()
    expect(spanIndexes(['2026-09'], null)).toBeNull()
    expect(keysInSpan(['2026-08', '2026-09', '2026-10'], (key) => key, span)).toEqual(['2026-09', '2026-10'])
  })

  it('measures the change against the point before the span', () => {
    expect(spanDelta([100, 120, 150, 90], 1, 2)).toEqual({ amount: 50, pct: 50 })
    expect(spanDelta([100, 120, 150], 0, 2)).toEqual({ amount: 50, pct: 50 })
    // A running total starts from nothing.
    expect(spanDelta([10, 30, 45], 0, 1, 0)).toEqual({ amount: 30, pct: null })
  })

  it('names whole months by their months and other spans by their days', () => {
    expect(isWholeMonths({ from: '2026-03-01', to: '2026-06-30' })).toBe(true)
    expect(isWholeMonths({ from: '2026-09-01', to: '2026-11-27' }, '2026-11-27')).toBe(true)
    expect(isWholeMonths({ from: '2026-03-12', to: '2026-06-30' })).toBe(false)
    expect(formatChartSpan({ from: '2026-03-01', to: '2026-06-30' }, 'ru')).toBe('мар – июн')
    expect(formatChartSpan({ from: '2026-11-01', to: '2026-11-30' }, 'ru')).toBe('ноябрь')
    expect(formatChartSpan({ from: '2026-03-12', to: '2026-06-04' }, 'ru')).toBe('12 мар – 4 июн')
  })

  it('keeps a period of its own in the range query and the presets as before', () => {
    expect(rangeFromQuery('quarter', RANGES, 'month')).toBe('quarter')
    expect(rangeFromQuery('2026-03-12..2026-06-04', RANGES, 'month')).toEqual({ from: '2026-03-12', to: '2026-06-04' })
    expect(rangeFromQuery('nonsense', RANGES, 'month')).toBe('month')
    expect(rangeQuery({ from: '2026-03-12', to: '2026-06-04' }, 'month')).toBe('2026-03-12..2026-06-04')
    expect(rangeQuery('month', 'month')).toBeUndefined()
  })

  it('links the Operations list over the span and the chart subject', () => {
    expect(spanOperations({ from: '2026-03-12', to: '2026-06-04' }, { category: 'food' })).toEqual({
      name: 'money-operations',
      query: { from: '2026-03-12', to: '2026-06-04', cat: 'food' },
    })
  })
})
