import { describe, expect, it } from 'vitest'

import { filterMonths, monthsFilter } from './filter-period'

const now = new Date(2026, 10, 18)

describe('filter period', () => {
  it('reads no period as all time and back', () => {
    const all = filterMonths({ from: null, to: null }, now)
    expect(monthsFilter(all, now)).toEqual({ from: null, to: null })
  })

  it('turns months into the first and last day', () => {
    expect(monthsFilter({ from: '2026-02', to: '2026-02' }, now)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(filterMonths({ from: '2026-11-03', to: '2026-11-20' }, now)).toEqual({ from: '2026-11', to: '2026-11' })
  })
})
