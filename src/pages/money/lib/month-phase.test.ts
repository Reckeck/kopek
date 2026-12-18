import { describe, expect, it } from 'vitest'

import { monthPhase } from './month-phase'

describe('monthPhase', () => {
  it('reads a month before the running one as closed', () => {
    expect(monthPhase('2026-11', '2026-12')).toBe('closed')
    expect(monthPhase('2025-12', '2026-01')).toBe('closed')
  })

  it('reads the running month as running', () => {
    expect(monthPhase('2026-12', '2026-12')).toBe('running')
  })

  it('reads a month after the running one as future', () => {
    expect(monthPhase('2027-01', '2026-12')).toBe('future')
  })
})
