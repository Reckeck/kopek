import { afterEach, describe, expect, it, vi } from 'vitest'

import { setAppZone } from './app-zone'
import { dateBoundsError, localDay } from './datetime'
import { localDate } from './planning'
import { currentMonth, dayKey, presetRange } from './period/period'

const originalZone = process.env.TZ
function inZone(zone: string) {
  process.env.TZ = zone
}
afterEach(() => {
  if (originalZone === undefined) delete process.env.TZ
  else process.env.TZ = originalZone
  vi.useRealTimers()
})

describe('localDay', () => {
  it('is the local calendar day, not the UTC one, just after local midnight east of Greenwich', () => {
    inZone('Europe/Moscow')
    // 01:30 on Nov 16 in UTC+3 is still Nov 15 in UTC.
    expect(localDay(new Date('2026-11-15T22:30:00Z'))).toBe('2026-11-16')
  })

  it('is the local day late in the evening west of Greenwich', () => {
    inZone('America/Los_Angeles')
    // 20:00 on Nov 15 in UTC-8 is already Nov 16 in UTC.
    expect(localDay(new Date('2026-11-16T04:00:00Z'))).toBe('2026-11-15')
  })

  it('follows the system clock by default', () => {
    inZone('Europe/Moscow')
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-15T22:30:00Z'))
    expect(localDay()).toBe('2026-11-16')
  })
})

describe('formatCalendarDay', () => {
  it.each(['America/Los_Angeles', 'Europe/Moscow', 'Pacific/Auckland'])(
    'keeps the day and shows the year in %s',
    async (zone) => {
      inZone(zone)
      // A fresh module: the date formatters are cached with the zone they were first built in.
      vi.resetModules()
      const { formatCalendarDay } = await import('./datetime')
      const text = formatCalendarDay('2026-01-01')
      expect(text).toContain('2026')
      expect(text).toMatch(/\b0?1\b/)
      expect(text).not.toMatch(/\b31\b/)
    },
  )

  it('shows a dash for an empty day', async () => {
    const { formatCalendarDay } = await import('./datetime')
    expect(formatCalendarDay('')).toBe('—')
  })
})

describe('dateBoundsError', () => {
  it('passes both edges and blank, refuses one past', () => {
    expect(dateBoundsError('1970-01-01')).toBeNull()
    expect(dateBoundsError('2100-12-31')).toBeNull()
    expect(dateBoundsError('')).toBeNull()
    expect(dateBoundsError('1969-12-31')).not.toBeNull()
    expect(dateBoundsError('2101-01-01')).not.toBeNull()
  })
})

describe('localDay in the app zone', () => {
  afterEach(() => setAppZone(null))

  const lateUtc = new Date('2026-12-02T23:30:00Z')

  it('is the next day at 23:30 UTC in Asia/Bangkok', () => {
    setAppZone('Asia/Bangkok')
    expect(localDay(lateUtc)).toBe('2026-12-03')
    expect(localDate(lateUtc)).toBe('2026-12-03')
    expect(dayKey(lateUtc)).toBe('2026-12-03')
    expect(currentMonth(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01')
    expect(presetRange('thisMonth', new Date('2026-12-31T23:30:00Z'))).toEqual({ from: '2027-01', to: '2027-01' })
  })

  it('uses the browser zone when no zone is set', () => {
    setAppZone(null)
    const local = new Date(2026, 11, 2, 23, 30)
    expect(localDay(local)).toBe('2026-12-02')
    expect(dayKey(local)).toBe('2026-12-02')
  })

  it('falls back to the browser zone for an unknown zone name', () => {
    setAppZone('Not/AZone')
    expect(localDay(new Date(2026, 11, 2, 23, 30))).toBe('2026-12-02')
  })
})
