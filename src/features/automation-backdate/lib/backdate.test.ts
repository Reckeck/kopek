import { describe, expect, it } from 'vitest'

import { i18n } from '@/shared/config/i18n'

import {
  defaultAsOf,
  defaultFrom,
  defaultStart,
  hasNoSchedule,
  localInputToIso,
  refusalText,
  scheduleLine,
  toLocalInput,
} from './backdate'

const t = (key: string, named?: Record<string, unknown>) => (named?.name ? `${key}|${String(named.name)}` : key)

describe('back-dated runs', () => {
  it('words the refusals the core names with a token, and leaves the rest to the toast', () => {
    expect(refusalText({ code: 'INVALID_INPUT', message: 'as_of_future: 2027-01-01 is after now' }, t)).toBe(
      'backdate.error.future|2027-01-01 is after now',
    )
    expect(refusalText({ code: 'INVALID_INPUT', message: 'as_of_before_account: Карта RUB' }, t)).toBe(
      'backdate.error.beforeAccount|Карта RUB',
    )
    // Q109: a day already recorded is named the way the screen says dates.
    expect(refusalText({ code: 'INVALID_INPUT', message: 'as_of_already: 2026-11-05 already run' }, t)).toMatch(
      /^backdate\.error\.already\|(5 ноября|November 5)$/,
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

// Q86 (owner, 29.11): the dialog says the rule's schedule above the list, so a wrong month shows before anything is made.
describe('the schedule line', () => {
  const ru = (key: string, named?: Record<string, unknown>) => i18n.global.t(key, named ?? {})

  it('says a quarterly rule its day and months, in the words of the card', () => {
    expect(scheduleLine({ quarterly: { day: 5, month: 1 } }, 'none', ru)).toBe(
      'По расписанию правила: раз в квартал, 5-го: янв, апр, июл, окт',
    )
    expect(scheduleLine({ quarterly: { day: 5, month: 2 } }, 'none', ru)).toBe(
      'По расписанию правила: раз в квартал, 5-го: фев, май, авг, ноя',
    )
  })

  it('names the day of a monthly rule and its day-off shift', () => {
    expect(scheduleLine({ monthly: { day: 5 } }, 'back', ru)).toBe(
      'По расписанию правила: 5-го; в выходной — в пятницу перед ним',
    )
  })

  it('is not there for a rule without a schedule', () => {
    expect(scheduleLine(null, 'none', ru)).toBeNull()
  })
})

// Q88 (owner, 29.11): one «Задним числом…» instead of two actions; it starts where the missed days start.
describe('the start of «Задним числом…»', () => {
  const now = new Date(2026, 10, 29, 12)
  const day = (date: string) => ({ at: `${date}T06:00:00Z`, date }) as MissedOccurrence

  it('is the earliest missed day when there are missed ones', () => {
    expect(defaultStart([day('2026-11-05'), day('2026-10-06')], now)).toBe('2026-10-06')
  })

  it('is the 1st of last month when nothing is missed', () => {
    expect(defaultStart([], now)).toBe('2026-10-01')
    expect(defaultStart(undefined, now)).toBe('2026-10-01')
  })

  // Q123: a skipped day is offered only as the start the user picked; it never becomes the default start.
  it('leaves a skipped day out', () => {
    const skipped = { ...day('2026-09-20'), skipped: true }
    expect(defaultStart([skipped, day('2026-10-06')], now)).toBe('2026-10-06')
    expect(defaultStart([skipped], now)).toBe('2026-10-01')
  })
})
