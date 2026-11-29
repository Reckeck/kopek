import { describe, expect, it } from 'vitest'

import { forecastMonth, goalPace, regularFlow, regularItems } from './plan-view'

const item = (extra: Partial<MineItem>) =>
  ({ kind: 'repeat', active: true, notifies: false, amount: '-900', ...extra }) as MineItem

describe('regularItems', () => {
  it('keeps the switched-on repeats and schemes that move money', () => {
    const items = [
      item({ id: 'rent' }),
      item({ id: 'scheme', kind: 'scheme' }),
      item({ id: 'off', active: false }),
      item({ id: 'reminder', kind: 'reminder' }),
      item({ id: 'notify', kind: 'scheme', notifies: true }),
      item({ id: 'none', amount: null }),
    ]
    expect(regularItems(items).map((entry) => entry.id)).toEqual(['rent', 'scheme'])
  })
})

describe('forecastMonth', () => {
  it('reads the month and the year of the forecast', () => {
    expect(forecastMonth('2028-01-15')).toEqual({ year: 2028, month: 1 })
    expect(forecastMonth(null)).toBeNull()
  })
})

describe('goalPace', () => {
  const progress = (planned_now: string | null, extra: Partial<Goal> = {}, forecast: string | null = null) => ({
    planned_now,
    forecast,
    goal: { target_amount: '600000', starts_at: '2026-01-01', deadline: null, ...extra } as Goal,
  })
  const now = Date.parse('2026-07-02')

  it('is the planned share of the target, clamped', () => {
    expect(goalPace(progress('360000'), now)).toBe(60)
    expect(goalPace(progress('900000'), now)).toBe(100)
  })

  it('without a plan, is the time gone from the start to the deadline, else the forecast', () => {
    expect(goalPace(progress(null, { deadline: '2027-01-01' }), now)).toBeCloseTo(49.6, 0)
    expect(goalPace(progress(null, {}, '2027-01-01'), now)).toBeCloseTo(49.6, 0)
    expect(goalPace(progress(null), now)).toBeUndefined()
  })
})

describe('regularFlow', () => {
  it('greens income, signs a payment and leaves a transfer between own wallets plain', () => {
    expect(regularFlow(item({ amount: '150000', to_store: 'card' }))).toBe('income')
    expect(regularFlow(item({ amount: '-45000', from_store: 'card' }))).toBe('expense')
    expect(regularFlow(item({ amount: '15000', from_store: 'card', to_store: 'bybit' }))).toBeUndefined()
  })
})
