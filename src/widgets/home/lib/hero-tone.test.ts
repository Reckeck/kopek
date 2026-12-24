import { describe, expect, it } from 'vitest'

import { heroBurn, heroNoIncome, heroState } from './hero-tone'

interface Free {
  pool: string | null
  spent: string
  left: string | null
  perDay: string | null
  paceDelta: string | null
}

const flow = (free: Free, spent: (string | null)[] = [], running = true) =>
  ({
    currency: 'usd',
    month: '2026-12',
    running,
    days_elapsed: spent.filter((value) => value !== null).length,
    days_total: 31,
    free: { pool: free.pool, spent: free.spent, left: free.left, per_day: free.perDay, pace_delta: free.paceDelta },
    cumulative: spent.map((value, index) => ({ day: index + 1, spent: value })),
  }) as unknown as MonthFlow

describe('heroState', () => {
  it('is green when the pool lasts and the month is on pace: the figure is the Budget page per-day', () => {
    const state = heroState(
      flow({ pool: '3100', spent: '700', left: '2400', perDay: '100', paceDelta: '0' }),
      '2026-12',
    )
    expect(state).toEqual({ tone: 'pace', today: 100, left: 2400, shortfall: 0, currency: 'usd', until: '2026-12-31' })
  })

  it('is amber when the pool lasts but spending runs ahead of the pace', () => {
    const state = heroState(
      flow({ pool: '3100', spent: '2400', left: '700', perDay: '100', paceDelta: '-0.01' }),
      '2026-12',
    )
    expect(state).toMatchObject({ tone: 'tight', today: 100, left: 700, shortfall: 0 })
  })

  it('is red when the pool is overspent: nothing for today, the overspend by its size', () => {
    const state = heroState(
      flow({ pool: '3100', spent: '3545', left: '-445', perDay: '-63.57', paceDelta: '-1145' }),
      '2026-12',
    )
    expect(state).toMatchObject({ tone: 'short', today: 0, left: -445, shortfall: 445 })
  })

  it('gives the whole rest on the last day, when there is no day ahead to spread over', () => {
    const state = heroState(
      flow({ pool: '3100', spent: '3000', left: '100', perDay: null, paceDelta: '100' }),
      '2026-12',
    )
    expect(state).toMatchObject({ tone: 'pace', today: 100 })
  })

  it('has nothing to say without income, for another month or a month that is not running', () => {
    const free = { pool: '3100', spent: '700', left: '2400', perDay: '100', paceDelta: '0' }
    expect(heroState(undefined, '2026-12')).toBeNull()
    expect(heroState(flow({ ...free, pool: null, left: null }), '2026-12')).toBeNull()
    expect(heroState(flow(free), '2027-01')).toBeNull()
    expect(heroState(flow(free, [], false), '2026-12')).toBeNull()
  })
})

describe('heroBurn', () => {
  const spent = ['100', '300', '700', ...Array.from({ length: 28 }, () => null)]

  it('draws the pool less the spending, then lands on zero at the month end', () => {
    const burn = heroBurn(
      flow({ pool: '3500', spent: '700', left: '2800', perDay: '100', paceDelta: '0' }, spent),
      '2026-12',
    )
    expect(burn?.today).toBe('2026-12-03')
    expect(burn?.days).toHaveLength(31)
    expect(burn?.days.slice(0, 4)).toEqual([
      { date: '2026-12-01', left: 3400 },
      { date: '2026-12-02', left: 3200 },
      { date: '2026-12-03', left: 2800 },
      { date: '2026-12-04', left: 2700 },
    ])
    expect(burn?.days.at(-1)).toEqual({ date: '2026-12-31', left: 0 })
  })

  it('keeps an overspent pool flat below zero', () => {
    const burn = heroBurn(
      flow({ pool: '500', spent: '700', left: '-200', perDay: '-7.14', paceDelta: '-650' }, spent),
      '2026-12',
    )
    expect(burn?.days[2]).toEqual({ date: '2026-12-03', left: -200 })
    expect(burn?.days.at(-1)).toEqual({ date: '2026-12-31', left: -200 })
  })

  it('is absent before the first lived day', () => {
    const free = { pool: '500', spent: '0', left: '500', perDay: '16', paceDelta: '0' }
    expect(heroBurn(flow(free, [null, null]), '2026-12')).toBeNull()
  })
})

describe('heroNoIncome', () => {
  const empty = { pool: null, spent: '700', left: null, perDay: null, paceDelta: null }

  it('is true for the running month without income to plan from', () => {
    expect(heroNoIncome(flow(empty), '2026-12')).toBe(true)
  })

  it('is false when the month has a pool, is not running or is another month', () => {
    expect(heroNoIncome(flow({ ...empty, pool: '3100', left: '2400' }), '2026-12')).toBe(false)
    expect(heroNoIncome(flow(empty, [], false), '2026-12')).toBe(false)
    expect(heroNoIncome(flow(empty), '2026-11')).toBe(false)
    expect(heroNoIncome(undefined, '2026-12')).toBe(false)
  })
})
