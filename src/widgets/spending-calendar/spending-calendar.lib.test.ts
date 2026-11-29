import { describe, expect, it } from 'vitest'

import { numberFormat } from '@/shared/lib/format'

import { metricOf, plannedByDay, shortSum, spendingCells } from './spending-calendar.lib'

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

describe('spendingCells', () => {
  const day = (date: string, spent: string, income = '0', count = 1): CalendarDay => ({
    date,
    income,
    spent,
    daily: spent,
    tx_count: count,
    status: 'under',
    left: null,
    per_day_left: null,
    forecast: false,
    notices: [],
    lead_category: null,
    lead_kind: null,
    shared: [],
  })
  const month = (allowance: string | null): CalendarMonth => ({
    month: '2026-11',
    currency: 'RUB',
    allowance,
    budget: null,
    pool: null,
    days: [day('2026-11-01', '1500'), day('2026-11-02', '0', '3000', 2), day('2026-11-03', '0', '0', 0)],
    upcoming: [
      {
        kind: 'automation',
        source_id: 'a',
        at: '2026-11-03T09:00:00Z',
        date: '2026-11-03',
        title: 'x',
        store_id: null,
        amount: '-900',
        asset: null,
        shortfall: null,
        estimated: false,
      },
    ],
  })

  it('shows the metric, the heat against the allowance and the marks of a past day', () => {
    const cells = spendingCells(month('1000'), 'spent', '2026-11-02')
    expect(cells['2026-11-01']).toEqual({ value: -1500, heat: 3, over: true, income: false })
    expect(cells['2026-11-02']).toEqual({ value: null, heat: 0, over: false, income: true })
    expect(spendingCells(month('1000'), 'net', '2026-11-02')['2026-11-02'].value).toBe(3000)
    expect(spendingCells(month('1000'), 'count', '2026-11-02')['2026-11-02'].value).toBe(2)
  })

  it('shows what is planned on a day ahead', () => {
    expect(spendingCells(month(null), 'spent', '2026-11-02')['2026-11-03']).toEqual({
      value: -900,
      planned: true,
      marked: true,
    })
    expect(spendingCells(month(null), 'count', '2026-11-02')['2026-11-03'].value).toBeNull()
  })
})

describe('metricOf', () => {
  it('reads the address, «траты» by default', () => {
    expect(metricOf('net')).toBe('net')
    expect(metricOf(['count'])).toBe('count')
    expect(metricOf('soon')).toBe('spent')
  })
})
