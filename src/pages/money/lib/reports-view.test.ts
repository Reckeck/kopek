import { describe, expect, it } from 'vitest'

import { inflationOffered, monthTicks, reportKinds, reportTab } from './reports-view'

describe('reportTab', () => {
  it('knows the three reports and falls back to the flow', () => {
    expect(reportTab('categories')).toBe('categories')
    expect(reportTab(['inflation'])).toBe('inflation')
    expect(reportTab(undefined)).toBe('flow')
    expect(reportTab('year')).toBe('flow')
    expect(reportTab('compare')).toBe('flow')
  })

  it('leaves inflation only once it is known to have nothing to show', () => {
    expect(reportTab('inflation', null)).toBe('inflation')
    expect(reportTab('inflation', true)).toBe('inflation')
    expect(reportTab('inflation', false)).toBe('flow')
  })
})

describe('inflationOffered', () => {
  it('is on the advanced level always, below it with a product', () => {
    expect(inflationOffered(true, 0)).toBe(true)
    expect(inflationOffered(true, null)).toBe(true)
    expect(inflationOffered(false, 1)).toBe(true)
    expect(inflationOffered(false, 0)).toBe(false)
  })

  it('is unknown while the level or the directory is on its way', () => {
    expect(inflationOffered(false, null)).toBeNull()
    expect(inflationOffered(null, 0)).toBeNull()
    expect(inflationOffered(null, 2)).toBe(true)
  })
})

describe('reportKinds', () => {
  it('offers inflation when it shows something, and the open report always', () => {
    expect(reportKinds(true)).toEqual(['flow', 'categories', 'inflation'])
    expect(reportKinds(false)).toEqual(['flow', 'categories'])
    expect(reportKinds(null)).toEqual(['flow', 'categories'])
    expect(reportKinds(null, 'inflation')).toEqual(['flow', 'categories', 'inflation'])
  })
})

describe('monthTicks', () => {
  const months = (count: number) =>
    Array.from({ length: count }, (_unused, at) => `2026-${String(at + 1).padStart(2, '0')}`)

  it('marks every third month back from the last, and every month of a short line', () => {
    expect(monthTicks(months(12)).map((tick) => tick.index)).toEqual([2, 5, 8, 11])
    expect(monthTicks(months(3)).map((tick) => tick.index)).toEqual([0, 1, 2])
  })
})
