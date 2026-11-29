import { describe, expect, it } from 'vitest'

import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { isFilterResult, resultPeriod } from './filter-result'

const NOW = new Date(2026, 10, 27)

describe('isFilterResult', () => {
  it('is not a result for the month and the wallet alone', () => {
    expect(isFilterResult(emptyTxFilter({ from: '2026-11-01', to: '2026-11-30' }))).toBe(false)
    expect(isFilterResult(emptyTxFilter({ scope: { store_ids: ['card'], include_children: true } }))).toBe(false)
  })

  it('is a result for a search or a dialog condition', () => {
    expect(isFilterResult(emptyTxFilter({ text: 'такси' }))).toBe(true)
    expect(isFilterResult(emptyTxFilter({ text: '   ' }))).toBe(false)
    expect(isFilterResult(emptyTxFilter({ category: 'taxi' }))).toBe(true)
    expect(isFilterResult(emptyTxFilter({ hide_internal: true }))).toBe(true)
  })
})

describe('resultPeriod', () => {
  it('names a month, a year so far, all time and a range', () => {
    expect(resultPeriod({ from: '2026-11-01', to: '2026-11-30' }, NOW)).toEqual({ kind: 'month', month: '2026-11' })
    expect(resultPeriod({ from: '2026-01-01', to: '2026-11-30' }, NOW)).toEqual({ kind: 'year', year: '2026' })
    expect(resultPeriod({ from: '2025-01-01', to: '2025-12-31' }, NOW)).toEqual({ kind: 'year', year: '2025' })
    expect(resultPeriod({ from: null, to: null }, NOW)).toEqual({ kind: 'all' })
    expect(resultPeriod({ from: '2026-09-01', to: '2026-11-30' }, NOW)).toEqual({ kind: 'range' })
  })
})
