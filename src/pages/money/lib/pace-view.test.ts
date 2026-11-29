import { describe, expect, it } from 'vitest'

import { type PaceSourceDay, paceMarkers, paceScenarios, priciestDay, roundDown, toPaceDay } from './pace-view'

const day = (date: number, patch: Partial<PaceSourceDay> = {}): PaceSourceDay => ({
  date: `2026-11-${String(date).padStart(2, '0')}`,
  spent: 0,
  daily: 0,
  left: null,
  perDayLeft: null,
  forecast: false,
  leadCategory: null,
  ...patch,
})

describe('roundDown', () => {
  it('keeps two significant digits', () => {
    expect(roundDown(1520)).toBe(1500)
    expect(roundDown(22.4)).toBe(22)
    expect(roundDown(0)).toBe(0)
  })
})

describe('paceScenarios', () => {
  it('ends the even rate at zero, the recent rate short, the thrifty one with a rest', () => {
    const lived = Array.from({ length: 18 }, (_unused, index) =>
      day(index + 1, { daily: 2240, left: 22_800, perDayLeft: 1900 }),
    )
    const ahead = Array.from({ length: 12 }, (_unused, index) => day(19 + index, { forecast: true }))
    const [even, recent, thrifty] = paceScenarios([...lived, ...ahead]) ?? []
    expect(even).toMatchObject({ kind: 'even', perDay: 1900, end: 0 })
    expect(recent).toMatchObject({ kind: 'recent', perDay: 2240, days: 7, end: 22_800 - 2240 * 12 })
    expect(thrifty).toMatchObject({ kind: 'thrifty', perDay: 1500, end: 22_800 - 1500 * 12 })
  })

  it('has none without an allowance or on the last day', () => {
    expect(paceScenarios([day(1), day(2, { forecast: true })])).toBeNull()
    expect(paceScenarios([day(1, { left: 10, perDayLeft: null })])).toBeNull()
  })
})

describe('paceMarkers', () => {
  it('numbers the biggest mandatory payments of the lived days in date order', () => {
    const days = [
      day(1, { spent: 16_000, daily: 1000, leadCategory: 'home' }),
      day(5, { spent: 900, daily: 900 }),
      day(16, { spent: 8000, daily: 591, leadCategory: 'utilities' }),
      day(20, { spent: 50_000, daily: 0, forecast: true }),
    ]
    expect(paceMarkers(days)).toEqual([
      { index: 1, date: '2026-11-01', amount: 15_000, category: 'home' },
      { index: 2, date: '2026-11-16', amount: 7409, category: 'utilities' },
    ])
  })
})

describe('priciestDay', () => {
  it('is the lived day that spent most, none while nothing is spent', () => {
    expect(
      priciestDay([day(1, { spent: 15_000 }), day(2, { spent: 100 }), day(3, { spent: 90_000, forecast: true })]),
    ).toEqual({
      date: '2026-11-01',
      spent: 15_000,
    })
    expect(priciestDay([day(1)])).toBeNull()
  })
})

describe('toPaceDay', () => {
  it('reads the calendar day as numbers', () => {
    const calendarDay = {
      date: '2026-11-01',
      income: '0',
      spent: '120.5',
      daily: '20',
      tx_count: 1,
      status: 'under',
      left: '900',
      per_day_left: null,
      forecast: false,
      notices: [],
      lead_category: 'cafe',
      lead_kind: null,
      shared: [],
    } satisfies CalendarDay
    expect(toPaceDay(calendarDay)).toEqual({
      date: '2026-11-01',
      spent: 120.5,
      daily: 20,
      left: 900,
      perDayLeft: null,
      forecast: false,
      leadCategory: 'cafe',
    })
  })
})
