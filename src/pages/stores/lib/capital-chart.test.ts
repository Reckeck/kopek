import { describe, expect, it } from 'vitest'

import { capitalGeometry, capitalMonthAt, capitalMonths, niceStep } from './capital-chart'

const point = (month: string, net: number) =>
  ({
    month,
    net: String(net),
    financial: String(net),
    crypto: '0',
    non_financial: '0',
    receivables: '0',
    liabilities: '0',
    payables: '0',
  }) as NetworthPoint
const empty = (month: string) => ({ ...point(month, 0), financial: '0' }) as NetworthPoint
const months = (count: number, from = 2025) =>
  Array.from({ length: count }, (_, index) =>
    point(`${from + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`, 100 + index),
  )

describe('capitalMonths', () => {
  it('takes the last twelve months for a year and pairs each with a year earlier', () => {
    const result = capitalMonths(months(24), 'year')
    expect(result).toHaveLength(12)
    expect(result[0]).toEqual({ month: '2026-01', value: 112, yearAgo: 100 })
  })

  it('draws a month as the line from the last month-end to today', () => {
    expect(capitalMonths(months(24), 'month').map((month) => month.month)).toEqual(['2026-11', '2026-12'])
  })

  it('starts all time at the first month anything was owned and has no year-ago before the history', () => {
    const result = capitalMonths([empty('2024-12'), ...months(3)], 'all')
    expect(result.map((month) => month.month)).toEqual(['2025-01', '2025-02', '2025-03'])
    expect(result.every((month) => month.yearAgo === null)).toBe(true)
  })

  it('is empty for a vault that never owned anything', () => {
    expect(capitalMonths([empty('2025-01')], 'year')).toEqual([])
  })
})

describe('niceStep', () => {
  it('rounds a third of the span to 1, 2, 2.5 or 5 of its power', () => {
    expect(niceStep(1_036_000)).toBe(500_000)
    expect(niceStep(600)).toBe(200)
    expect(niceStep(0)).toBeGreaterThan(0)
  })
})

describe('capitalGeometry', () => {
  it('spans the plot, puts round ticks around both lines and labels months that fit', () => {
    const chart = capitalGeometry(capitalMonths(months(24), 'year'), 640, 250)
    expect(chart?.points).toHaveLength(12)
    expect(chart?.points[0]?.x).toBe(48)
    expect(chart?.points.at(-1)?.x).toBe(630)
    expect(chart?.yearAgo).not.toBe('')
    expect(chart?.ticks.length).toBeGreaterThanOrEqual(2)
    expect(chart?.labels.at(-1)?.index).toBe(11)
    const narrow = capitalGeometry(capitalMonths(months(24), 'year'), 320, 210)
    expect(narrow?.labels.length).toBeLessThan(12)
    expect(narrow?.labels.at(-1)?.index).toBe(11)
  })

  it('is null without months', () => {
    expect(capitalGeometry([], 640, 250)).toBeNull()
  })
})

describe('capitalMonthAt', () => {
  it('maps a pointer offset to the nearest month, clamped', () => {
    expect(capitalMonthAt(48, 12, 640)).toBe(0)
    expect(capitalMonthAt(630, 12, 640)).toBe(11)
    expect(capitalMonthAt(5000, 12, 640)).toBe(11)
    expect(capitalMonthAt(10, 1, 640)).toBe(0)
  })
})
