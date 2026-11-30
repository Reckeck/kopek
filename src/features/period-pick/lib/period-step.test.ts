import { describe, expect, it } from 'vitest'

import { isNormalPeriod, monthPeriod } from '@/entities/operation-period'

import { stepPeriod, switchKind } from './period-step'

describe('period stepping', () => {
  it('steps a half by half-months across the year end and keeps the normal form', () => {
    const half: OpPeriod = { kind: 'half', start: '2026-12-16', end: '2026-12-31' }
    expect(stepPeriod(half, 1)).toEqual({ kind: 'half', start: '2027-01-01', end: '2027-01-15' })
    expect(stepPeriod(half, -1)).toEqual({ kind: 'half', start: '2026-12-01', end: '2026-12-15' })
    expect(stepPeriod(half, -2)).toEqual({ kind: 'half', start: '2026-11-16', end: '2026-11-30' })
  })

  it('steps a month, a quarter and a year', () => {
    expect(stepPeriod(monthPeriod('2026-01-31'), -1)).toEqual({ kind: 'month', start: '2025-12-01', end: '2025-12-31' })
    expect(stepPeriod({ kind: 'quarter', start: '2026-10-01', end: '2026-12-31' }, 1)).toEqual({
      kind: 'quarter',
      start: '2027-01-01',
      end: '2027-03-31',
    })
    expect(stepPeriod({ kind: 'year', start: '2026-01-01', end: '2026-12-31' }, -1).start).toBe('2025-01-01')
  })

  it('a switch of kind gives a normal form around the same days', () => {
    const october = monthPeriod('2026-10-20')
    for (const kind of ['half', 'quarter', 'year', 'month'] as const)
      expect(isNormalPeriod(switchKind(october, kind))).toBe(true)
    expect(switchKind(october, 'half')).toEqual({ kind: 'half', start: '2026-10-01', end: '2026-10-15' })
    expect(switchKind(october, 'range')).toEqual({ kind: 'range', start: '2026-10-01', end: '2026-10-31' })
  })
})
