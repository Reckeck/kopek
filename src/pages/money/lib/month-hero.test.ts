import { describe, expect, it } from 'vitest'

import { monthHero } from './month-hero'

const free = (patch: Partial<FlowFree> = {}): FlowFree => ({
  pool: '1000',
  spent: '400',
  left: '600',
  per_day: '30',
  pace_delta: null,
  forecast: '900',
  ...patch,
})

describe('monthHero', () => {
  it('leads a running month with the per-day figure and the left sum under it', () => {
    expect(monthHero(free(), 'running')).toEqual({ kind: 'perDay', amount: 30, total: 600 })
  })

  it('shows the overspend of a running month instead of a per-day figure', () => {
    expect(monthHero(free({ left: '-50', per_day: null }), 'running')).toEqual({
      kind: 'over',
      amount: 50,
      total: null,
    })
  })

  it('shows what is left of a running month without a per-day figure', () => {
    expect(monthHero(free({ per_day: null }), 'running')).toEqual({ kind: 'left', amount: 600, total: null })
  })

  it('shows a closed month as left or overspent, never per day', () => {
    expect(monthHero(free(), 'closed')).toEqual({ kind: 'left', amount: 600, total: null })
    expect(monthHero(free({ left: '-20' }), 'closed')).toEqual({ kind: 'over', amount: 20, total: null })
  })

  it('shows only the pool of a future month', () => {
    expect(monthHero(free(), 'future')).toEqual({ kind: 'pool', amount: 1000, total: null })
  })

  it('shows only the spent sum without income', () => {
    for (const phase of ['running', 'closed', 'future'] as const)
      expect(monthHero(free({ pool: null, left: null, per_day: null }), phase)).toEqual({
        kind: 'spent',
        amount: 400,
        total: null,
      })
  })
})
