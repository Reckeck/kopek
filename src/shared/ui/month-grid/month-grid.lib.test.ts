import { describe, expect, it } from 'vitest'

import { monthTone, spanOfMonths } from './month-grid.lib'

describe('month grid', () => {
  it('orders a range of months', () => {
    expect(spanOfMonths('2026-09', '2026-03')).toEqual({ from: '2026-03', to: '2026-09' })
  })
  it('fills the ends, tints the middle and outlines the running month', () => {
    const picked = { from: '2026-03', to: '2026-06' }
    expect(monthTone('2026-03', picked, '2026-11')).toContain('bg-primary ')
    expect(monthTone('2026-04', picked, '2026-11')).toContain('bg-primary/10')
    expect(monthTone('2026-11', picked, '2026-11')).toContain('ring-1')
    expect(monthTone('2026-01', picked, '2026-11')).toBe('')
  })
})
