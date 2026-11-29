import { describe, expect, it } from 'vitest'

import { FIRST_MONTH, monthFromQuery, monthQuery, stepMonth } from './budget-month'

const NOW = '2026-11'

describe('monthFromQuery', () => {
  it('takes a past month and the running one', () => {
    expect(monthFromQuery('2026-10', NOW)).toBe('2026-10')
    expect(monthFromQuery('2025-01', NOW)).toBe('2025-01')
    expect(monthFromQuery(NOW, NOW)).toBe(NOW)
  })
  it('falls back to the running month for no, a malformed or a future month', () => {
    for (const raw of [undefined, null, '', '2026-13', '2026-1', 'october', '2026-12', '2031-01', 7]) {
      expect(monthFromQuery(raw, NOW)).toBe(NOW)
    }
  })
  it('reads the first of repeated values', () => {
    expect(monthFromQuery(['2026-09', '2026-08'], NOW)).toBe('2026-09')
  })
  it('refuses a month before the first allowed one', () => {
    expect(monthFromQuery('1969-12', NOW)).toBe(NOW)
    expect(monthFromQuery(FIRST_MONTH, NOW)).toBe(FIRST_MONTH)
  })
})

describe('monthQuery', () => {
  it('leaves the running month out of the address', () => {
    expect(monthQuery(NOW, NOW)).toEqual({})
    expect(monthQuery('2026-10', NOW)).toEqual({ month: '2026-10' })
  })
})

describe('stepMonth', () => {
  it('steps back across a year', () => {
    expect(stepMonth('2026-01', -1, NOW)).toBe('2025-12')
    expect(stepMonth(NOW, -1, NOW)).toBe('2026-10')
  })
  it('steps forward up to the running month and no further', () => {
    expect(stepMonth('2026-10', 1, NOW)).toBe(NOW)
    expect(stepMonth(NOW, 1, NOW)).toBeNull()
  })
  it('stops at the first month', () => {
    expect(stepMonth(FIRST_MONTH, -1, NOW)).toBeNull()
  })
})
