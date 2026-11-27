import { describe, expect, it } from 'vitest'

import { numberFormat } from '@/shared/lib/format'

import { plannedByDay, shortSum } from './spending-calendar.lib'

const mark = (value: string) => `${value}k`
const one = (value: number) => numberFormat({ maximumFractionDigits: 1 }).format(value)

describe('shortSum', () => {
  it('keeps the sign and small sums whole', () => {
    expect(shortSum(-800, mark)).toBe('−800')
    expect(shortSum(25, mark)).toBe('+25')
  })
  it('shortens thousands to one decimal', () => {
    expect(shortSum(-1240, mark)).toBe(`−${one(1.2)}k`)
    expect(shortSum(30000, mark)).toBe('+30k')
    expect(shortSum(-4680, mark)).toBe(`−${one(4.7)}k`)
  })
})

describe('plannedByDay', () => {
  const item = (date: string, amount: string | null) => ({ date, amount }) as UpcomingItem
  it('sums the signed amounts of each day ahead', () => {
    const sums = plannedByDay(
      [item('2026-11-20', '30000'), item('2026-11-22', '-900'), item('2026-11-22', '-100')],
      '2026-11-18',
    )
    expect(sums.get('2026-11-20')).toBe(30000)
    expect(sums.get('2026-11-22')).toBe(-1000)
  })
  it('skips today, the past and items without an amount', () => {
    const sums = plannedByDay(
      [item('2026-11-18', '-50'), item('2026-11-10', '-5'), item('2026-11-25', null)],
      '2026-11-18',
    )
    expect(sums.size).toBe(0)
  })
})
