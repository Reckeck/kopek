import { describe, expect, it } from 'vitest'

import { defaultAsOf, defaultFrom, hasNoSchedule, localInputToIso, refusalText, toLocalInput } from './backdate'

const t = (key: string, named?: Record<string, unknown>) => (named?.name ? `${key}|${String(named.name)}` : key)

describe('back-dated runs', () => {
  it('words the refusals the core names with a token, and leaves the rest to the toast', () => {
    expect(refusalText({ code: 'INVALID_INPUT', message: 'as_of_future: 2027-01-01 is after now' }, t)).toBe(
      'backdate.error.future|2027-01-01 is after now',
    )
    expect(refusalText({ code: 'INVALID_INPUT', message: 'as_of_before_account: Карта RUB' }, t)).toBe(
      'backdate.error.beforeAccount|Карта RUB',
    )
    expect(refusalText({ code: 'INSUFFICIENT_FUNDS', message: 'short' }, t)).toBeNull()
    expect(refusalText(null, t)).toBeNull()
  })

  it('tells a rule without a schedule by its refusal', () => {
    expect(
      hasNoSchedule({ code: 'INVALID_INPUT', message: 'as_of_no_schedule: only a repeat on a schedule catches up' }),
    ).toBe(true)
    expect(hasNoSchedule({ code: 'INVALID_INPUT', message: 'as_of_future: soon' })).toBe(false)
    expect(hasNoSchedule(null)).toBe(false)
  })

  it('reads the picker value in the device zone and writes it back the same', () => {
    const date = new Date(2026, 9, 1, 9, 30)
    expect(toLocalInput(date)).toBe('2026-10-01T09:30')
    expect(localInputToIso('2026-10-01T09:30')).toBe(date.toISOString())
    expect(localInputToIso('2026-10-01')).toBe(new Date(2026, 9, 1).toISOString())
    expect(localInputToIso('')).toBeNull()
    expect(localInputToIso('nope')).toBeNull()
  })

  it('opens on the 1st of last month and looks back to the 1st two months ago', () => {
    const now = new Date(2026, 10, 29, 15, 0)
    expect(defaultAsOf(now)).toBe('2026-10-01T09:00')
    expect(defaultFrom(now)).toBe('2026-09-01')
    expect(defaultAsOf(new Date(2026, 0, 10))).toBe('2025-12-01T09:00')
  })
})
